# macOS Apple Silicon Sandbox 使用指南

在 Apple Silicon Mac 上，用 Homebrew 安装 `sandbox` 后，运行 `sandbox ./demo` 就能进入一个持久化的 Ubuntu 环境。项目文件可以在 Mac 和沙盒之间双向读写，两端也可以通过 `localhost` 访问对方的服务。

## 首次安装

适用于已安装 [Homebrew](https://brew.sh/zh-cn/) 的 Apple Silicon Mac（M 系列）。Intel Mac 暂不支持。请在 Mac 终端以普通用户运行，无需 `sudo`。

```bash
brew tap superradcompany/tap
brew tap ai-12345678/tap
brew trust --formula superradcompany/tap/microsandbox
brew trust --formula ai-12345678/tap/sandbox
brew install ai-12345678/tap/sandbox
```

前两条命令添加软件源，接着只信任指定的两个软件包。最后一条命令从[公开的 Homebrew Tap](https://github.com/ai-12345678/homebrew-tap#sandbox) 安装 `sandbox`，并自动安装官方 Microsandbox 运行时（`msb`）。无需登录 GitHub、手动解压或另行安装端口代理。

## 验证安装

```bash
sandbox --help
msb --version
brew test ai-12345678/tap/sandbox
```

前两条命令应分别显示 Sandbox 帮助和 Microsandbox 版本。`brew test` 检查签名、帮助命令和 Zsh 补全。要验证虚拟机能否启动，请继续创建项目。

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

## 升级与旧版迁移

### 已通过 Homebrew 安装

```bash
brew update
brew upgrade ai-12345678/tap/sandbox
brew list --versions ai-12345678/tap/sandbox
```

升级后，如果项目仍在运行，先保存工作，再按上一节的方法停止并重新启动项目，以加载新版端口代理。已有项目会保留原来的系统盘和主机名。

### 曾手动安装到 ~/.local/bin

先按本文开头的步骤通过 Homebrew 安装，再检查当前终端优先使用哪个程序。

```bash
type -a sandbox
"$(brew --prefix ai-12345678/tap/sandbox)/bin/sandbox" --help
```

如果第一项仍是旧的 `~/.local/bin/sandbox`，可在当前终端临时优先使用 Homebrew 版本。

```bash
export PATH="$(brew --prefix)/bin:$PATH"
command -v sandbox
```

确认路径指向 Homebrew 后，使用 Zsh 的用户可将上面的 `export` 行放到 `~/.zshrc` 中设置 `~/.local/bin` 的语句之后。重新打开终端，再运行 `command -v sandbox` 确认。
