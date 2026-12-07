# Linux 环境安装

## Python 3

设备上已有的 `python3` 版本满足项目要求时，可以直接使用。Debian 或 Ubuntu 的仓库版本合适时，可通过系统包管理器安装。

```sh
sudo apt update && sudo apt install python3 python3-venv
```

需要固定版本、离线安装或给已有的嵌入式 Linux 固件补装 Python 时，可以用 [Astral Python Build Standalone](https://github.com/astral-sh/python-build-standalone)。`uv` 的托管 Python 也来自这个项目。预编译包解压后即可调用，包含标准库和 `pip`，可以放进用户自己的应用目录。

### 在目标机检查架构和 libc

```sh
uname -m
command -v python3 && python3 --version
getconf GNU_LIBC_VERSION 2>/dev/null || ldd --version 2>&1 | head -n 3
df -h "$HOME"
```

`x86_64` 对应 amd64，`aarch64` 对应 arm64。以目标机的输出为准，即使下载电脑使用其他架构或操作系统。

### 选择预编译包

以下链接固定到 CPython **3.12.16**、Astral 构建 **20261201**。`install_only_stripped` 包已移除调试符号，适合部署运行。

| 目标机架构 | libc | `target` | 下载 |
| --- | --- | --- | --- |
| `x86_64` | glibc | `x86_64-unknown-linux-gnu` | [amd64 GNU](https://github.com/astral-sh/python-build-standalone/releases/download/20261201/cpython-3.12.16%2B20261201-x86_64-unknown-linux-gnu-install_only_stripped.tar.gz) |
| `aarch64` | glibc | `aarch64-unknown-linux-gnu` | [arm64 GNU](https://github.com/astral-sh/python-build-standalone/releases/download/20261201/cpython-3.12.16%2B20261201-aarch64-unknown-linux-gnu-install_only_stripped.tar.gz) |
| `x86_64` | musl | `x86_64-unknown-linux-musl` | [amd64 musl](https://github.com/astral-sh/python-build-standalone/releases/download/20261201/cpython-3.12.16%2B20261201-x86_64-unknown-linux-musl-install_only_stripped.tar.gz) |
| `aarch64` | musl | `aarch64-unknown-linux-musl` | [arm64 musl](https://github.com/astral-sh/python-build-standalone/releases/download/20261201/cpython-3.12.16%2B20261201-aarch64-unknown-linux-musl-install_only_stripped.tar.gz) |

两个 GNU 包都已核对 ELF，所需的最高 `GLIBC_*` 符号版本为 `GLIBC_2.17`。amd64 GNU 包已在 x86_64 Linux 上实测 `python3`、`pip` 和 `venv`。arm64 GNU 包使用 `/lib/ld-linux-aarch64.so.1`，还需要板端提供 `libgcc_s.so.1`，实际启动以板端验证为准。

### 下载与校验

下面以 `aarch64`、glibc 的设备为例。把 `target` 改成上表中与设备匹配的值。在可联网的电脑上下载时也使用这个值。

```sh
version='3.12.16'
release='20261201'
target='aarch64-unknown-linux-gnu'
archive="cpython-${version}+${release}-${target}-install_only_stripped.tar.gz"
base_url="https://github.com/astral-sh/python-build-standalone/releases/download/$release"

curl -fL --retry 3 -o "$archive" \
  "$base_url/cpython-${version}%2B${release}-${target}-install_only_stripped.tar.gz" &&
  curl -fL --retry 3 -o SHA256SUMS "$base_url/SHA256SUMS" &&
  awk -v file_name="$archive" \
    '$2 == file_name { print; found = 1 } END { exit !found }' \
    SHA256SUMS > "$archive.sha256" &&
  sha256sum -c "$archive.sha256"
```

macOS 上最后一条命令可用 `shasum -a 256 -c "$archive.sha256"`。校验通过后，可用 `scp "$archive" user@DEVICE_IP:` 将压缩包传到板端家目录。目标机可联网时，也可以直接在目标机下载。

### 解压并验证

在目标机上执行。`target` 要和下载时一致，`archive` 要指向实际的压缩包路径。

```sh
target='aarch64-unknown-linux-gnu'
archive="$HOME/cpython-3.12.16+20261201-${target}-install_only_stripped.tar.gz"
install_dir="$HOME/.local/opt/cpython-3.12.16"
python_bin="$install_dir/python/bin/python3"

mkdir -p "$install_dir" &&
  tar -xzf "$archive" -C "$install_dir" &&
  "$python_bin" -I -c 'import sys, ssl, sqlite3, zlib, ctypes; print(sys.version); print(ssl.OPENSSL_VERSION)' &&
  "$python_bin" -m pip --version
```

板端家目录不可写或重启后会清空时，将 `archive` 和 `install_dir` 改到可写、可执行的持久数据分区。同时保留压缩包和解压目录时，arm64 GNU 示例约占 116 MiB，amd64 GNU 示例约占 143 MiB。

命令行想直接使用 `python3`，可以在当前 shell 执行 `export PATH="$install_dir/python/bin:$PATH"`。项目依赖可以装到独立环境里，服务配置可用 `.venv/bin/python` 的绝对路径。

```sh
"$python_bin" -m venv .venv &&
  .venv/bin/python -m pip --version
```

### 板端兼容性检查

| 现象 | 检查方法 |
| --- | --- |
| `Exec format error` | 比对目标机与安装包的 CPU 架构。 |
| 文件存在，执行却报 `not found` | 用 `readelf -lW` 查看解释器要求的动态加载器路径，再检查板端该文件是否存在。 |
| `GLIBC_* not found` | 检查板端 glibc 版本是否满足当前安装包的要求。 |
| `libgcc_s.so.1` 缺失 | 查找与设备 rootfs 匹配的 GCC 运行库。 |

可以重新构建固件时，在板厂的 Buildroot 配置启用 `BR2_PACKAGE_PYTHON3=y`。已有固件的运行库与预编译包不兼容时，可用板厂 SDK 和匹配的 sysroot 交叉编译。CPython 3.12 的构建机需要同版本的 Python，通过 `--with-build-python` 指定。

### 参考资料

- [Astral 发布包与 SHA256SUMS](https://github.com/astral-sh/python-build-standalone/releases/tag/20261201)
- [CPython 3.12 交叉编译配置](https://docs.python.org/3.12/using/configure.html#cross-compiling-options)
- [Buildroot 用户手册](https://buildroot.org/downloads/manual/manual.html)
- [Python、PyTorch 与 CUDA 运行环境排障](python-pytorch-cuda-runtime-troubleshooting.html)
- [旧 Linux 动态加载器兼容方案](postman-cli-old-linux-compatibility.html)

## Node.js

### amd64 旧版 glibc 免安装包

先在目标服务器确认 CPU 架构和 glibc 版本。

```sh
uname -m
getconf GNU_LIBC_VERSION
```

`x86_64` 对应 amd64。如果服务器显示 `glibc 2.21`，可用 `nodejs/unofficial-builds` 的 **Node.js 26.14.0 LTS `linux-x64-glibc-217`** 包。这个包的 ELF 最高引用 `GLIBC_2.17`，解压后可以从用户目录运行，包含 `node` 和 `npm`。已在使用 CentOS 7 glibc 2.17 的隔离环境验证两个命令，测试使用宿主机内核。 [下载 Node.js 26.14.0 amd64 兼容包](https://unofficial-builds.nodejs.org/download/release/v26.14.0/node-v26.14.0-linux-x64-glibc-217.tar.xz)

### 下载与 SHA‑256 校验

在能联网的电脑上运行。校验文件 `SHASUMS256.txt` 和压缩包来自同一个发布目录。

```sh
version='v26.14.0'
archive="node-$version-linux-x64-glibc-217.tar.xz"
base_url="https://unofficial-builds.nodejs.org/download/release/$version"

curl -fL --retry 3 -o "$archive" "$base_url/$archive" &&
  curl -fL --retry 3 -o SHASUMS256.txt "$base_url/SHASUMS256.txt" &&
  awk -v file_name="$archive" \
    '$2 == file_name { print; found = 1 } END { exit !found }' \
    SHASUMS256.txt > "$archive.sha256" &&
  sha256sum -c "$archive.sha256"
```

macOS 上可用 `shasum -a 256 -c "$archive.sha256"` 校验。服务器离线时，把校验通过的压缩包传过去，例如 `scp "$archive" user@SERVER_IP:`。

### 解压并运行

在服务器上进入压缩包所在目录。以下命令把 Node.js 解压到当前用户的 `~/.local/opt/`，无需 `sudo`。

```sh
archive='node-v26.14.0-linux-x64-glibc-217.tar.xz'
install_root="$HOME/.local/opt"
node_dir="$install_root/${archive%.tar.xz}"

mkdir -p "$install_root" &&
  tar -xJf "$archive" -C "$install_root" &&
  export PATH="$node_dir/bin:$PATH" &&
  node --version &&
  npm --version &&
  node -p 'process.report.getReport().header.glibcVersionRuntime'
```

`export PATH` 对当前 shell 生效，`npm` 也会从这里找到配套的 `node`。给服务配置启动命令时，可以使用上述目录中 `bin/node` 的绝对路径。 [Node.js 兼容构建项目](https://github.com/nodejs/unofficial-builds) · [该版本的 SHA‑256 清单](https://unofficial-builds.nodejs.org/download/release/v26.14.0/SHASUMS256.txt)

## Docker 镜像代理构建与离线构建

根据构建机的网络条件选做法。

| 网络条件 | 基础镜像 | Dockerfile 中的依赖 |
| --- | --- | --- |
| 无法直连公网，能访问 HTTP 代理 | 用 Skopeo 临时走代理下载，再用 `docker load` 导入 | 给 `RUN apt-get`、`RUN yum` / `RUN dnf` 等步骤传构建代理 |
| 完全断网，连代理也不可达 | 在另一台机器准备镜像归档，传入后导入 | 提前构建包含依赖的镜像，或随源码带入完整依赖 |

### 用 Skopeo 临时走代理下载基础镜像

在能访问代理的机器上安装 Skopeo。macOS 可用 `brew install skopeo`，Linux 可从发行版软件源安装。下面假设代理运行在**执行 Skopeo 的机器**的 `127.0.0.1:7890`，构建目标是 Linux amd64。构建目标为 ARM64 时，将 `amd64` 改为 `arm64`，并同步修改后续构建平台。

```sh
proxy_url=http://127.0.0.1:7890

HTTP_PROXY="$proxy_url" HTTPS_PROXY="$proxy_url" \
  skopeo --override-os linux --override-arch amd64 copy \
    docker://docker.io/library/ubuntu:22.04 \
    docker-archive:ubuntu-22.04-amd64.tar:ubuntu:22.04
```

Skopeo 直接访问镜像仓库，代理变量只对这次命令生效。把 tar 传到**实际构建使用的 Docker**，再导入并确认架构。

```sh
docker load -i ubuntu-22.04-amd64.tar
docker image inspect ubuntu:22.04 --format '{{.Os}}/{{.Architecture}}'
```

预期输出 `linux/amd64`。用默认 `docker` 驱动构建时，保持 Dockerfile 中的 `FROM ubuntu:22.04` 与导入标签、目标平台一致，省略强制重新拉取的 `--pull`。用 `docker buildx ls` 查看驱动。如果使用独立或远程 BuildKit，它需要能访问这些基础镜像，例如通过构建机可达的内网仓库。在 Mac 的 Docker 镜像库里导入，并不能把镜像传到远程构建器。

### 构建机能访问代理时，在构建阶段安装依赖

下面用 Ubuntu 22.04 安装 `ca-certificates` 和 `curl`，生成以后可复用的依赖镜像。把示例保存为 `Dockerfile.deps`。

```dockerfile
FROM ubuntu:22.04
RUN apt-get update \
    && apt-get install -y --no-install-recommends ca-certificates curl \
    && rm -rf /var/lib/apt/lists/*
```

下例假设代理运行在 Mac 上，构建使用同一台 Mac 上的 Docker Desktop。构建容器通过 `host.docker.internal` 访问 Mac。Linux 或远程构建器要换成**构建容器实际能访问的代理地址**。

```sh
build_proxy=http://host.docker.internal:7890
docker build --platform linux/amd64 --progress=plain \
  --build-arg http_proxy="$build_proxy" \
  --build-arg https_proxy="$build_proxy" \
  -f Dockerfile.deps -t ubuntu-app-deps:22.04 .
```

代理提供普通 HTTP 端口时，即使软件源是 HTTPS，两个值也都使用 `http://`。这些是 Docker 预定义的构建参数，省去在 Dockerfile 中声明 `ARG` 或把代理写入 `ENV` 的步骤。如果日志卡在 `RUN apt-get update`，检查构建容器到代理的连通性。如果卡在 `load metadata for …`，检查基础镜像是否已导入对应构建器、标签和平台是否匹配。需要从仓库拉取时，代理配在 Docker Desktop 或 Linux `dockerd` 上。

### 在完全断网的机器上构建

在准备机上用上一节命令先构建依赖镜像并导出。把归档和项目源码一起转移到离线机器。

```sh
docker save -o ubuntu-app-deps-22.04-amd64.tar ubuntu-app-deps:22.04
```

在离线机器导入后，用这份依赖镜像作为项目 Dockerfile 的基础镜像。以下以构建目录下已有的 `app.sh` 为例。

```dockerfile
FROM ubuntu-app-deps:22.04
COPY app.sh /usr/local/bin/app.sh
RUN chmod +x /usr/local/bin/app.sh
CMD ["/bin/sh", "/usr/local/bin/app.sh"]
```

```sh
docker load -i ubuntu-app-deps-22.04-amd64.tar
docker build --platform linux/amd64 --network=none --no-cache \
  -t my-app:offline .
```

`--network=none` 禁止 `RUN` 联网，`--no-cache` 确保实际执行这些步骤。构建器解析镜像的网络访问另算。多阶段构建时，要提前准备每个外部 `FROM` 和 `COPY --from` 引用的镜像。外部 `# syntax=` 前端和远程 `ADD` 也可能触发下载。这两个最小示例使用内置 Dockerfile 前端和本地构建上下文。实际项目的 Go 模块、Python wheel 或 npm 依赖，按目标平台提前放入依赖镜像或构建上下文。

参考：[Docker 构建代理](https://docs.docker.com/engine/cli/proxy/) · [Docker 后台代理](https://docs.docker.com/engine/daemon/proxy/) · [Skopeo copy](https://github.com/podman-container-tools/skopeo/blob/main/docs/skopeo-copy.1.md) · [Docker buildx build](https://docs.docker.com/reference/cli/docker/buildx/build/)
