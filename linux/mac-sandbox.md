# macOS Apple Silicon Sandbox 使用指南

在 Apple Silicon Mac 上，用 Homebrew 安装 `sandbox` 后，运行 `sandbox ./demo` 就能进入一个持久化的 Ubuntu 环境。项目文件可以在 Mac 和沙盒之间双向读写，两端也可以通过 `localhost` 访问对方的服务。

## 通过 Homebrew 安装

当前版本仅支持 Apple Silicon（M 系列），不支持 Intel Mac。安装包来自[公开的 Homebrew Tap](https://github.com/ai-12345678/homebrew-tap#sandbox)，无需登录 GitHub 或申请源码仓库权限。Homebrew 会自动安装官方 Microsandbox 运行时（`msb`）。

在 Mac 终端中以普通用户执行以下命令。两条 `brew trust` 分别授权安装指定的运行时和命令行工具。

```bash
brew tap superradcompany/tap
brew tap ai-12345678/tap
brew trust --formula superradcompany/tap/microsandbox
brew trust --formula ai-12345678/tap/sandbox
brew install ai-12345678/tap/sandbox
sandbox --help
brew test ai-12345678/tap/sandbox
```

`brew test` 会验证代码签名、帮助命令和 Zsh 补全。首次启动虚拟机时，再按下一节检查 Linux 环境。

如果以前手动安装过 `sandbox`，运行 `type -a sandbox` 检查优先使用的版本。若第一项是旧的 `~/.local/bin/sandbox`，可先用 `"$(brew --prefix ai-12345678/tap/sandbox)/bin/sandbox" --help` 验证新版，再调整 `PATH` 顺序。

## 创建项目并再次进入

以下命令在 Mac 上执行。首次启动会按需拉取 `ubuntu:22.04` 并创建持久化实例，默认分配 2 个 vCPU 和 2 GiB 内存。

```bash
sandbox ./demo
```

进入后运行 `pwd`，应显示 `/home/work`。输入 `exit` 回到 Mac，再用以下命令查看状态或重新进入项目。

```bash
sandbox status ./demo          # 查看实例状态
sandbox ./demo -- uname -m     # 查看 Linux 架构，预期为 aarch64
sandbox ./demo -- uname -n     # 查看 Linux 主机名
sandbox ./demo                 # 重新进入同一实例
```

同一个项目目录会复用系统盘，已安装的软件和文件会保留。另开一个 Mac 终端，在同一路径执行 `sandbox ./demo`，也能进入同一环境。

从 `2026.12.11` 预览版起，新项目的 Linux 主机名按创建日期和序号生成，例如 `sandbox-20261211-001`。每个 Mac 用户按北京时间每天从 `001` 开始编号。升级前创建的项目保留原主机名。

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

## 更新 Homebrew 版本

```bash
brew update
brew upgrade ai-12345678/tap/sandbox
```

如果项目正在运行，先保存工作，再按上一节的方法停止并重新启动项目，以加载新版端口代理。

## 手动下载安装包（可选）

已经通过 Homebrew 安装的用户可以跳过本节。要手动安装预览版 `2026.12.11`（构建 `b09f533`），请将 [ARM64 安装包](https://raw.githubusercontent.com/ai-12345678/homebrew-tap/be7c4fa85ed04cd4de6c852f141e652700c828e1/dist/sandbox/2026.12.11/sandbox-darwin-arm64.tar.gz) 和 [SHA256SUMS](https://raw.githubusercontent.com/ai-12345678/homebrew-tap/be7c4fa85ed04cd4de6c852f141e652700c828e1/dist/sandbox/2026.12.11/SHA256SUMS) 保存到 `~/Downloads`。压缩包内的 `sandbox` 已内嵌端口代理，仍需在 Mac 上安装 `msb`。

```bash
brew tap superradcompany/tap
brew trust --formula superradcompany/tap/microsandbox
brew install superradcompany/tap/microsandbox

(
  cd "$HOME/Downloads" &&
  shasum -a 256 -c SHA256SUMS &&
  mkdir -p "$HOME/.local/bin" &&
  tar -xzf sandbox-darwin-arm64.tar.gz -C "$HOME/.local/bin" sandbox
) && "$HOME/.local/bin/sandbox" --help
```

校验成功后，将 `export PATH="$HOME/.local/bin:$PATH"` 加入 `~/.zshrc`，打开新终端后用 `command -v sandbox` 确认路径。
