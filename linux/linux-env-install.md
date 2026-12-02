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
