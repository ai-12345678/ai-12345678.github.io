# macOS Apple Silicon Sandbox 使用指南

在 Apple Silicon Mac 上，用 Homebrew 安装 `sandbox` 后，运行 `sandbox ./demo` 就能进入一个持久化的 Ubuntu 环境。项目文件可以在 Mac 和沙盒之间双向读写，两端也可以通过 `localhost` 访问对方的服务。

## 已安装的用户升级到 2026.12.20

```bash
brew update
brew upgrade ai-12345678/tap/sandbox
brew list --versions ai-12345678/tap/sandbox
brew test ai-12345678/tap/sandbox
```

本次更新修复了多个 Agent 通过 MCP 同时编辑同一文件时，两个请求都报告成功、实际只留下最后一次改动的问题。升级后请重启已连接的 Agent 客户端，让各个 MCP 进程都加载新版。需要更新项目内的端口代理时，先保存工作，再执行 `sandbox stop ./demo` 和 `sandbox ./demo`，无需删除项目。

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

进入后运行 `pwd`，应显示 `/home/work`。输入 `exit` 回到 Mac，项目仍在后台运行。用下面的命令查看状态或重新进入项目。

```bash
sandbox list                   # 查看已登记项目的状态和绝对路径
sandbox status ./demo          # 查看实例状态
sandbox ./demo -- uname -m     # 查看 Linux 架构，预期为 aarch64
sandbox ./demo -- uname -n     # 查看 Linux 主机名
sandbox ./demo                 # 重新进入同一实例
```

同一个项目目录会复用系统盘，已安装的软件和文件会保留。另开一个 Mac 终端，在同一路径执行 `sandbox ./demo`，也能进入同一环境。

老项目若未显示在列表中，用新版 `sandbox ./项目目录` 打开一次即可登记。新项目默认使用日期加序号命名，例如 `sandbox-20261220-001`。查找已有项目时，优先使用项目路径。

要换基础镜像，请指定一个新目录，例如 `sandbox ./demo-24 -r ubuntu:24.04`。也可以把本地的 Linux ARM64 镜像归档或 rootfs tar 传给 `-r`。系统盘默认 16 GiB，安装较大的 SDK 时可以用 `sandbox ./demo -root-disk 32G` 扩容。

## 在同一项目使用多个 Agent

将代码放在 `./demo/files/`。在 Mac 的项目根目录 `./demo` 启动 Codex、Claude Code 或 Antigravity CLI，并按客户端提示确认项目级 MCP 配置。使用直写工作区时，客户端可以各自启动 `sandbox mcp .`，共用同一套编译器和依赖。

如果两个连接读取了同一个旧版本，先提交的 `edit_file` 会成功，另一个会收到 `file changed since read`。这时让 Agent 重新读取文件，再按最新内容修改。写入同一项目的文件时，MCP 会依次执行最后的检查和替换。其他项目可以同时写入。

`write_file` 用于覆盖整个文件。由 `exec`、宿主编辑器或其他程序直接写入的内容不受 MCP 写锁保护。多人修改时，建议用 Git 检查差异。

## 与 Mac 共享文件

| 用途 | Mac 上的位置 | 沙盒内的位置与权限 |
|---|---|---|
| 编辑代码、取回构建产物 | `./demo/files` | `/home/work`，双向读写 |
| 共享已有文件或目录 | 通过 `sandbox mount` 或 `-v` 指定的绝对路径 | 自选目标，例如 `/data`。默认可读写，可指定 `:ro` 只读 |

在 Mac 终端验证双向读写：

```bash
printf 'from Mac\n' > ./demo/files/input.txt
sandbox ./demo -- cat /home/work/input.txt
sandbox ./demo -- sh -c 'printf "from sandbox\n" > /home/work/output.txt'
cat ./demo/files/output.txt
```

额外共享文件或目录时，把宿主路径、沙盒目标和权限写在**同一个参数**中。以下示例先停止项目，然后把资料目录设为只读，把构建输出设为可写。停止会结束该项目正在运行的任务，请先保存工作。

```bash
mkdir -p "$HOME/sandbox-data" "$HOME/sandbox-out"
sandbox stop ./demo
sandbox mount ./demo "$HOME/sandbox-data:/data:ro"
sandbox ./demo -v "$HOME/sandbox-out:/out:rw" -- sh -c 'ls /data && echo ok >/out/check.txt'
cat "$HOME/sandbox-out/check.txt"
```

`:rw` 会直接写回 Mac，撤销工作区改动也无法回滚这部分写入。若旧版 `msb` 不支持修改已有挂载，先执行 `brew upgrade superradcompany/tap/microsandbox`。

## 连接 ESP32 或 Android 设备

开发板接在 Mac 上，沙盒里找不到 `/dev/ttyUSB0` 时，可以按 [Sandbox 串口代理与 ESP32-S3 烧录](sandbox-serial-bridge.html) 的步骤读取芯片地址，核对自动复位和串口控制权。

在 Mac 执行 `sandbox ./demo --device`，可以先进入项目再插入设备。需要项目允许访问宿主网络。Mac 无需另装 adb 或串口转发程序。Android 设备需开启 USB 调试并确认授权，沙盒内需要安装 adb。ESP32 开发需要在沙盒内配置 ESP-IDF。

在沙盒中用 `adb devices -l` 查看 Android 设备，用 `echo "$ESPPORT"` 查看串口。多个进程可同时接收串口数据，烧录前应先退出占用控制权的串口监视器。Mac 上有多个串口时，可用 `--device=/dev/cu.usbserial-123` 指定实际路径。

只在可信项目中启用设备桥。退出终端后授权仍对项目内的进程生效。在 Mac 上用 `sandbox ./demo --device=off` 撤销授权，或停止项目。

## 通过 localhost 双向访问

Mac 和沙盒各自扫描 TCP 监听和无连接 UDP 端口，默认间隔约 350 毫秒。服务启动后，对端使用同一端口号访问。下例使用两个空闲的 TCP 端口。沙盒里的示例需要 `curl` 和 `python3`，缺少时可在沙盒中执行 `apt-get update && apt-get install -y curl python3`。

**从沙盒访问 Mac。** 在 Mac 终端 A 启动服务，保持运行：

```bash
python3 -m http.server 18999 --bind 127.0.0.1
```

在 Mac 终端 B 切换到包含 `demo` 的目录，使用 `sandbox` 让请求从沙盒内发出：

```bash
sandbox ./demo -- curl -q --noproxy '*' -4 -sSI http://127.0.0.1:18999/
```

**从 Mac 访问沙盒。** 在终端 B 启动沙盒内的服务，保持运行。再在 Mac 终端 C 请求它：

```bash
# 终端 B
sandbox ./demo -- python3 -m http.server 19000 --bind 127.0.0.1

# 终端 C
curl -q --noproxy '*' -4 -sSI http://127.0.0.1:19000/
```

两次请求都应返回 `200 OK` 和含 `SimpleHTTP` 的 `Server` 响应头。若要让局域网设备访问沙盒服务，让服务监听 `0.0.0.0`，其他设备连接 `Mac 的局域网 IP:端口`，并确保 macOS 防火墙允许入站连接。

**同端口返回了其他服务的响应。** IPv4 的 `127.0.0.1` 与 IPv6 的 `[::1]` 可以由不同进程监听。代理会保留已有监听。若 Mac 服务只监听 IPv6 回环或通配地址，且相应 IPv4 回环端口可用，沙盒也可以通过 `127.0.0.1` 访问它。例如 IPv6 返回 Python 页面、IPv4 返回网关的 JSON 时，可以在 Mac 上用 `lsof -nP -iTCP:18999 -sTCP:LISTEN`、在沙盒中用 `ss -ltnp 'sport = :18999'` 对照实际监听，或换用两端均空闲的端口。

## 停止、重新进入和删除

`exit` 只结束当前终端。要停止项目内的所有任务并释放实例资源，请在 Mac 执行以下命令。系统盘、项目配置和工作区都会保留。

```bash
sandbox stop ./demo
sandbox status ./demo
```

下次运行 `sandbox ./demo` 即可启动并进入原项目。迁移时先等待 `stop` 成功，再复制整个项目目录，包括隐藏的 `.sandbox/`。在同架构的 Mac 上从新路径打开副本。只复制 `files/` 无法带走已安装的软件。

**删除项目前先备份系统盘中的重要文件。** `sandbox remove ./demo` 会自动停止项目并永久删除实例、系统盘和生成的管理配置。项目里的 `files/` 和外部挂载源会保留。升级 Homebrew 包无需执行此命令。

## 曾手动安装到 ~/.local/bin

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
