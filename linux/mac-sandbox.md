# macOS Apple Silicon Sandbox 使用指南

## 1. 设计目标

在 Apple Silicon Mac 上使用 Microsandbox（`msb`）作为底层 MicroVM runtime，以一个轻量 Bash wrapper `sandbox` 提供可重复进入、持久化 Linux 环境和退出后修改挂载的能力。无需 Docker Desktop，不自行实现虚拟化，不使用 `msb exec` 进入日常交互终端。

默认：实例 `demo`、`ubuntu:22.04`、2 vCPU、2G Guest Memory。每个名称对应独立持久化实例；资源参数只用于首次创建，已有实例以已保存配置为准。

## 2. 安装

在原生 ARM64 macOS 终端执行：

```bash
uname -m   # 预期 arm64
brew install superradcompany/tap/microsandbox
msb --version
msb doctor
msb modify --help
```

也可以选择官方安装脚本（无需重复安装）：

```bash
curl -fsSL https://install.microsandbox.dev | sh
export PATH="$HOME/.local/bin:$PATH"
```

**版本要求：**本指南的动态挂载功能需要 `msb modify --help` 包含 `--volume` 和 `--volume-rm`。如缺失，请升级至包含对应能力的官方版本。以本地帮助输出为准；不能仅凭主分支文档假设稳定版具备全部功能。

下载配套脚本 [mac-sandbox.sh](https://raw.githubusercontent.com/ai-12345678/ai-12345678.github.io/main/linux/mac-sandbox.sh)，保存为 `sandbox` 后安装：

```bash
curl -fL --retry 3 -o sandbox https://raw.githubusercontent.com/ai-12345678/ai-12345678.github.io/main/linux/mac-sandbox.sh
bash -n ./sandbox
mkdir -p "$HOME/.local/bin"
install -m 0755 ./sandbox "$HOME/.local/bin/sandbox"
export PATH="$HOME/.local/bin:$PATH"
sandbox --help
```

如需长期使用，将下面一行加入 `~/.zshrc`（如已配置，无须重复添加）：

```bash
export PATH="$HOME/.local/bin:$PATH"
```

使用 `command -v sandbox` 确认实际调用的是新脚本，而非同名程序。

## 3. 日常使用

```bash
sandbox                 # 默认 demo
sandbox demo            # 等价
sandbox run demo        # 等价
sandbox dev             # 另一个独立实例
```

底层始终使用：

```bash
msb run --name demo -c 2 -m 2G ubuntu:22.04 -- bash
```

首次调用时，msb 会按自身镜像缓存及拉取策略获取 OCI 镜像，并创建持久化实例；再次调用复用同名实例。正常退出 shell（`exit`）后，前台启动的实例停止，已写入持久化文件系统的数据保留；如果实例原本已在后台运行，不应假定退出终端会停止它。通过 `sandbox ls` 查看状态。

### 最佳实践：首次创建、挂载数据目录、按需后台运行

在 Mac 终端中执行以下步骤。首次进入 Bash 后先执行 `exit` 回到宿主机，再修改挂载。

```bash
# 1. 首次创建或进入持久化 Sandbox
msb run --name demo -c 2 -m 2G ubuntu:22.04 -- bash
# 在 Guest 中执行 exit，返回 Mac 终端

# 2. 确认实例已停止（如果仍在运行，先执行 msb stop demo）
msb ls

# 3. 在 Mac 上准备并挂载数据目录
mkdir -p "$HOME/sandbox-data"
msb modify demo --volume "$HOME/sandbox-data:/data:rw"

# 4. 后台启动（仅在需要持续运行时执行）
msb start demo

# 5. 进入同一个 Sandbox
msb run --name demo -c 2 -m 2G ubuntu:22.04 -- bash
```

如果只需要交互式 Linux 环境，第 4 步可以省略，直接执行第 5 步即可；正常退出 Bash 后，由前台命令启动的实例会停止并保留持久化数据。如果已经通过 `msb start demo` 后台启动，退出交互终端不会主动停止该实例；不再使用时执行 `msb stop demo`。

以后追加或调整挂载时，先退出相关会话、停止实例，再执行 `sandbox mount`，最后按需重新启动。不要在执行 `msb start demo` 后直接假定挂载可以热更新。

## 4. 追加、调整和移除挂载

首先至少运行一次 `sandbox demo`，然后退出其终端。在 macOS 宿主机执行：

```bash
mkdir -p "$HOME/sandbox-data"
sandbox mount demo "$HOME/sandbox-data" /data rw
sandbox demo
ls -lah /data
```

等价底层命令：

```bash
msb modify demo --volume "$HOME/sandbox-data:/data:rw"
msb run --name demo -c 2 -m 2G ubuntu:22.04 -- bash
```

追加其他挂载（例如项目目录或单个文件，实际支持以安装版本为准）：

```bash
sandbox mount demo "$PWD" /workspace rw
sandbox mount demo "$HOME/sandbox-data/config.json" /etc/demo.json ro
```

修改已有目标的权限或源、移除挂载：

```bash
sandbox mount demo "$HOME/sandbox-data" /data ro
sandbox unmount demo /data
```

底层移除命令为 `msb modify demo --volume-rm /data`。挂载变更在停止状态下保存，下一次启动生效；脚本不会主动终止正在运行的工作负载。如 msb 提示实例仍运行，先退出其他会话并执行 `sandbox stop demo`，再修改。不要用重复 `msb run -v ...` 修改已有同名实例的配置。

`rw` 允许 Guest 修改宿主机目录里的真实文件；`ro` 用于只读访问。请勿挂载整个 Home、SSH 密钥目录、宿主机根目录等不必要的敏感资源。挂载目标原有文件可能被遮挡。卸载不是删除宿主机数据。

## 5. 管理命令

| 命令 | 作用 |
|---|---|
| `sandbox` / `sandbox demo` | 创建或复用默认实例并进入 Bash |
| `sandbox run dev` | 创建或复用 dev |
| `sandbox mount demo SOURCE DEST [ro\|rw]` | 修改挂载（默认 rw） |
| `sandbox unmount demo DEST` | 删除挂载配置 |
| `sandbox ls` | 查看全部实例 |
| `sandbox inspect demo` | 查看实例详情 |
| `sandbox stop demo` | 停止实例 |
| `msb modify demo -c 4 -m 4G` | 修改资源（受版本、最大值及重启规则约束） |
| `msb rm demo` | 删除实例及其关联状态，谨慎使用 |

## 6. 验证持久化与挂载

1. `sandbox demo` 后执行 `echo persisted > /root/sandbox-test.txt`，然后 `exit`。
2. 在宿主机创建 `mkdir -p "$HOME/sandbox-data"`，写入 `echo host > "$HOME/sandbox-data/host-test.txt"`。
3. 执行 `sandbox mount demo "$HOME/sandbox-data" /data rw`，再执行 `sandbox demo`。
4. 在 Guest 执行 `cat /root/sandbox-test.txt /data/host-test.txt`，应分别看到 `persisted` 与 `host`；执行 `echo guest > /data/guest-test.txt`。
5. 退出后，在宿主机执行 `cat "$HOME/sandbox-data/guest-test.txt"`，应看到 `guest`。
6. 执行 `sandbox ls`，检查状态。

## 7. 实现边界

- 使用 macOS 自带 Bash 3.2 兼容语法，不要求额外 Python、Go 或 GNU realpath。
- 不自己复制、删除、解包镜像，不改变 msb 的缓存、隔离和资源管理策略。
- 对名字、路径、挂载模式和 CLI 功能做基本检查；不自动创建宿主机挂载目录，也不自动替换已有实例。
- 脚本的参数传递通过模拟 msb 测试；尚未在真实 Apple Silicon Mac 或 MicroVM 中运行。第 6 节为实际验收步骤。

参考：[Microsandbox 安装说明](https://github.com/superradcompany/microsandbox)、[CLI 命令](https://github.com/superradcompany/microsandbox/blob/main/docs/cli/sandbox-commands.mdx)、[发行版本](https://github.com/superradcompany/microsandbox/releases)。
