# macOS Apple Silicon Sandbox 使用指南

在 Mac 上进入准备存放项目的目录，运行 `sandbox ./demo` 即可进入 Linux 沙盒。Mac 和 Linux 使用同一个 `sandbox` 命令。Apple Silicon 安装包会自动调用本机的 Microsandbox（`msb`），并在 Mac 和沙盒之间转发端口。日常启动、执行命令和挂载目录都用 `sandbox`，在 Mac 上以普通用户运行。

## 安装

在 Apple Silicon Mac 上安装官方运行时。已有 `msb` 的用户可直接检查其版本和 `exec` 选项，当前构建需要支持 `--local` 和 `--stream`。

```bash
brew install superradcompany/tap/microsandbox
msb --version
msb exec --help
```

用有主仓库读取权限的 GitHub 账号登录，下载下面的 Apple Silicon 安装包，保存到 `~/Downloads`。本文对应 PR #28 的预览构建 `04fa5d2`，归档内含 `sandbox` 和内嵌的端口代理。[下载 sandbox-darwin-arm64.tar.gz](https://github.com/ai-12345678/sandbox/blob/9e1a0290b289c6bd7b4170fd543f64cb67b883df/preview/sandbox-darwin-arm64.tar.gz?raw=true) · [查看版本说明](https://github.com/ai-12345678/sandbox/pull/28)

```bash
archive="$HOME/Downloads/sandbox-darwin-arm64.tar.gz"
mkdir -p "$HOME/.local/bin"
printf '%s  %s\n' '2ac9a088e5353e17840d9c7f1fe56e82d497c078e6c95e767ade5f221c025fd1' "$archive" |
  shasum -a 256 -c - &&
  tar -xzf "$archive" -C "$HOME/.local/bin" sandbox

export PATH="$HOME/.local/bin:$PATH"
command -v sandbox
sandbox --help
```

`command -v sandbox` 应指向刚安装的 `~/.local/bin/sandbox`。如需每个新终端都能找到它，将上面的 `export PATH` 行加入 `~/.zshrc`。

## 创建项目并再次进入

以下命令在 Mac 上执行。首次启动会按需拉取 `ubuntu:22.04` 并创建持久化实例，默认分配 2 个 vCPU 和 2 GiB 内存。

```bash
sandbox ./demo
```

进入后，`pwd` 应显示 `/home/work`。输入 `exit` 回到 Mac，继续使用同一个项目：

```bash
sandbox status ./demo          # 查看实例状态
sandbox ./demo -- uname -m     # 在沙盒中执行单条命令
sandbox ./demo                 # 重新进入同一实例
```

实例按 Mac 项目目录的规范绝对路径复用。退出终端后，已安装的软件和系统盘中的文件会保留；再开一个终端执行相同命令也能进入同一环境。

## 与 Mac 共享文件

| 用途 | Mac 上的位置 | 沙盒内的位置与权限 |
|---|---|---|
| 编辑代码、取回构建产物 | `./demo/files` | `/home/work`，双向读写 |
| 读取已有数据目录 | 通过 `sandbox mount` 指定的绝对目录 | 自选目标，例如 `/data`，只读 |

在 Mac 终端验证双向读写：

```bash
printf 'from Mac\n' > ./demo/files/input.txt
sandbox ./demo -- cat /home/work/input.txt
sandbox ./demo -- sh -c 'printf "from sandbox\n" > /home/work/output.txt'
cat ./demo/files/output.txt
```

要额外共享已有目录，将宿主目录、沙盒目标和权限写在**同一个参数**中。这个 Mac 构建支持额外目录只读挂载，需要回写的文件放在默认工作区。

```bash
mkdir -p "$HOME/sandbox-data"
sandbox mount ./demo "$HOME/sandbox-data:/data:ro"
sandbox ./demo -- ls -la /data
```

若 `msb` 提示修改挂载前需要停止实例，先保存该项目中运行的任务，按文末命令停止项目，再执行上面的 `sandbox mount` 和 `sandbox ./demo`。

## 通过 localhost 双向访问

Mac 和沙盒各自扫描 TCP 监听和无连接 UDP 端口，默认间隔约 350 毫秒。服务启动后，对端使用同一端口号访问。下例使用两个空闲的 TCP 端口；沙盒里的示例需要 `curl` 和 `python3`，缺少时可在沙盒中执行 `apt-get update && apt-get install -y curl python3`。

**从沙盒访问 Mac。** 在 Mac 终端 A 启动服务，保持运行：

```bash
python3 -m http.server 18999 --bind 127.0.0.1
```

在 Mac 终端 B 切换到包含 `demo` 的目录，使用 `sandbox` 让请求从沙盒内发出：

```bash
sandbox ./demo -- curl -q --noproxy '*' -4 -sSI http://127.0.0.1:18999/
```

**从 Mac 访问沙盒。** 在终端 B 启动沙盒内的服务，保持运行；再在 Mac 终端 C 请求它：

```bash
# 终端 B
sandbox ./demo -- python3 -m http.server 19000 --bind 127.0.0.1

# 终端 C
curl -q --noproxy '*' -4 -sSI http://127.0.0.1:19000/
```

两次请求都应返回 `200 OK` 和含 `SimpleHTTP` 的 `Server` 响应头。若要让局域网设备访问沙盒服务，让服务监听 `0.0.0.0`，其他设备连接 `Mac 的局域网 IP:端口`，并确保 macOS 防火墙允许入站连接。

**同端口返回了其他服务的响应。** IPv4 的 `127.0.0.1` 与 IPv6 的 `[::1]` 可以由不同进程监听。代理会保留已有监听。若 Mac 服务只监听 IPv6 回环或通配地址，且相应 IPv4 回环端口可用，沙盒也可以通过 `127.0.0.1` 访问它。例如 IPv6 返回 Python 页面、IPv4 返回网关的 JSON 时，可以在 Mac 上用 `lsof -nP -iTCP:18999 -sTCP:LISTEN`、在沙盒中用 `ss -ltnp 'sport = :18999'` 对照实际监听，或换用两端均空闲的端口。

## 停止项目

`exit` 只结束当前 shell。需要释放实例资源或更新运行中的端口代理时，在 Mac 的 Bash 或 Zsh 中对该项目执行以下命令。停止会结束实例中正在运行的任务，项目系统盘会保留。

```bash
digest=$(printf '%s' "$(cd ./demo && pwd -P)" | shasum -a 256)
msb stop --local "sandbox-${digest:0:24}"
sandbox status ./demo
```

下次仍用 `sandbox ./demo` 启动。
