# macOS Apple Silicon Sandbox 使用指南

## 1. 设计目标

在 Apple Silicon Mac 上，以 Microsandbox（`msb`）作为底层 MicroVM runtime，用轻量 Bash wrapper `sandbox` 兼容自研 Sandbox 的核心 Project CLI。以 [自研 sandbox README](https://github.com/ai-12345678/sandbox/blob/main/README.md) 为命令契约，不新增自定义子命令。无需 Docker Desktop 或 sudo。

默认镜像 `ubuntu:22.04`、2 vCPU、2G Guest Memory。带 PROJECT 的调用持久化；不带 PROJECT 的调用是临时环境。PROJECT 是宿主目录，不是全局实例名。脚本用规范绝对路径的 SHA-256 前 24 位生成 msb 名称；同目录的相对路径、绝对路径及符号链接入口复用同一实例，不同目录下同名项目互不影响。项目移动或改名会改变实例标识。

本方案是 Microsandbox 兼容层，并非自研 sandbox 的原生 macOS 二进制。底层隔离机制、磁盘布局、运行状态输出与资源配置不完全相同。

## 2. 安装

在原生 ARM64 macOS 终端执行：

```bash
uname -m
brew install superradcompany/tap/microsandbox
brew install jq
msb --version
msb doctor
msb modify --help
```

也可以使用官方安装脚本（无需重复安装）：

```bash
curl -fsSL https://install.microsandbox.dev | sh
export PATH="$HOME/.local/bin:$PATH"
```

**版本要求：** `msb modify --help` 应包含 `--volume`、`--volume-rm`；`msb inspect NAME --format json` 应返回状态和挂载配置。脚本通过 jq 检查当前配置，无法解析时拒绝修改挂载。以本机 CLI 为准，不应假定稳定版本具备主分支的全部能力。请使用本机 Microsandbox runtime，不要切换到远程后端。

下载配套脚本 [mac-sandbox.sh](https://raw.githubusercontent.com/ai-12345678/ai-12345678.github.io/main/linux/mac-sandbox.sh)：

```bash
curl -fL --retry 3 -o sandbox https://raw.githubusercontent.com/ai-12345678/ai-12345678.github.io/main/linux/mac-sandbox.sh
bash -n ./sandbox
mkdir -p "$HOME/.local/bin"
install -m 0755 ./sandbox "$HOME/.local/bin/sandbox"
export PATH="$HOME/.local/bin:$PATH"
sandbox --help
```

如需长期使用，将 PATH 配置加入 `~/.zshrc`。使用 `command -v sandbox` 确认调用的是预期脚本。

## 3. 核心兼容命令

```text
sandbox [PROJECT] [-it] [-v HOST:GUEST[:ro|rw]] [-- COMMAND [args...]]
sandbox mount PROJECT HOST:GUEST[:ro|rw]
sandbox mount -replace PROJECT HOST:GUEST[:ro|rw]
sandbox mount -remove PROJECT GUEST
sandbox status PROJECT
sandbox --help
```

| 命令 | 作用 |
|---|---|
| `sandbox` | 临时环境，退出后由 msb 回收 |
| `sandbox ./demo` | 创建或复用持久化 Project 并进入 Bash |
| `sandbox ./demo -it -- /bin/sh` | 指定交互 Shell |
| `sandbox ./demo -- uname -m` | 执行单条命令，透传参数及退出码 |
| `sandbox ./demo -v HOST:GUEST[:ro\|rw]` | 启动时登记挂载 |
| `sandbox mount ./demo HOST:GUEST[:ro\|rw]` | 追加挂载，不静默覆盖已有映射 |
| `sandbox mount -replace ./demo HOST:GUEST[:ro\|rw]` | 替换已有挂载 |
| `sandbox mount -remove ./demo GUEST` | 移除挂载配置 |
| `sandbox status ./demo` | 查看项目状态及配置 |

PROJECT 选项可放在目录前后；`--` 后的内容原样传给 Guest。首次创建项目时，自动创建 `PROJECT/files` 并读写共享到 Guest 的 `/home/work`；Guest 的持久化系统盘由 msb 管理，不在自研 Linux sandbox 的 `PROJECT/.sandbox/rootfs` 中。

### 最佳实践：首次创建、挂载数据目录、重新进入

```bash
# 1. 首次创建或进入持久化 Sandbox
sandbox ./demo
# 在 Guest 中执行 exit，返回 Mac 终端

# 2. 查看项目状态（退出所有会话后修改挂载）
sandbox status ./demo

# 3. 在 Mac 上准备并挂载数据目录
mkdir -p "$HOME/sandbox-data"
sandbox mount ./demo "$HOME/sandbox-data:/data:rw"

# 4. 再次进入同一个 Sandbox
sandbox ./demo

# 5. Guest 中验证
ls -lah /data
```

第 3 步的底层等价命令为（在 Mac 宿主机执行）：

```bash
digest=$(printf '%s' "$(cd ./demo && pwd -P)" | shasum -a 256)
name="sandbox-${digest:0:24}"
msb modify "$name" --volume "$HOME/sandbox-data:/data:rw"
```

直接调用 msb 会绕过 wrapper 的挂载冲突检查；仅执行两种写法之一。若要使用 msb 自身的实例管理功能，可使用 `msb inspect "$name"`、`msb stop "$name"`、`msb start "$name"`，这些是底层原生命令，不是 wrapper 新增的子命令。

如果是旧版脚本创建的名为 `demo` 的 msb 实例，其底层挂载命令仍为：

```bash
msb modify demo --volume "$HOME/sandbox-data:/data:rw"
```

旧版实例不会自动迁移或删除；新版 `sandbox ./demo` 使用目录哈希作为名称，会建立不同的实例。需要继续使用旧环境时，仍可直接操作 `msb run --name demo ubuntu:22.04 -- bash`。

## 4. 挂载管理

```bash
# 启动时追加挂载
sandbox ./demo -v "$HOME/sandbox-data:/data:ro"

# 追加独立目标（先退出所有会话）
sandbox mount ./demo "$HOME/sandbox-data:/data:ro"

# 调整已有目标
sandbox mount -replace ./demo "$HOME/sandbox-data:/data:rw"

# 移除已有目标
sandbox mount -remove ./demo /data
```

以上是不同阶段的示例；同一映射重复登记没有副作用。普通 mount 遇到已有目标但源或权限不同会拒绝，必须使用 `-replace`。对应底层为 `msb modify NAME --volume HOST:GUEST:MODE` 与 `msb modify NAME --volume-rm GUEST`。

外部挂载默认 `ro`，与自研 macOS CLI 的默认值一致；需要修改宿主文件时显式指定 `rw`。Microsandbox 支持的文件及读写挂载能力不等于自研原生 macOS 后端的能力，实际以安装版本为准。源路径须为已存在的绝对路径，目标须为规范绝对路径。为避免遮挡系统目录和默认工作区，wrapper 拒绝保留路径及其子路径（包括 `/proc`、`/sys`、`/dev`、`/tmp`、`/home/work`、`/workspace`、`/exchange`）和互相重叠的挂载目标。

本 wrapper 不实现运行中热挂载或自动重启；新增、替换、移除均应在实例停止后操作，下次启动生效。重复登记相同映射不需要改变运行状态。`rw` 会修改宿主真实文件，不是 COW；移除挂载不会删除宿主数据。不要挂载整个 Home、SSH 密钥目录等敏感资源。

## 5. 兼容边界

| 接口 | 支持情况 |
|---|---|
| PROJECT 路径、默认 Bash、`-- COMMAND`、`-it` | 支持核心调用 |
| `-v`、`mount`、`mount -replace`、`mount -remove` | 支持停止状态下持久化配置 |
| `status PROJECT` | 使用 msb inspect，输出格式不完全一致 |
| `-r`、`-priv`、`-dry-run`、`-w`、`-timeout`、`-port-offset`、Linux namespace/cgroup 参数 | 暂不封装；明确拒绝，不静默忽略 |
| `debug`、`completion`、`cleanup`、镜像导出、PROJECT/run 自动生成 | 暂不实现 |

不再提供旧 wrapper 的 `sandbox run`、`sandbox ls`、`sandbox inspect`、`sandbox stop`、`sandbox unmount`；也不新增 `sandbox start`。底层特有功能直接使用 `msb`。如果 Project 名恰好与子命令同名，使用 `./名称`。

## 6. 验证

```bash
sandbox ./demo
# Guest:
echo persisted > /root/sandbox-test.txt
exit

# Host:
mkdir -p "$HOME/sandbox-data"
echo host > "$HOME/sandbox-data/host-test.txt"
sandbox mount ./demo "$HOME/sandbox-data:/data:rw"
sandbox ./demo -- cat /root/sandbox-test.txt /data/host-test.txt
sandbox ./demo -- /bin/sh -c 'echo guest > /data/guest-test.txt'
cat "$HOME/sandbox-data/guest-test.txt"
sandbox status ./demo
```

应分别看到 persisted、host、guest。验证替换和移除：

```bash
sandbox mount -replace ./demo "$HOME/sandbox-data:/data:ro"
sandbox ./demo -- cat /data/host-test.txt
sandbox mount -remove ./demo /data
```

Bash wrapper 兼容 macOS 自带 Bash 3.2；挂载检查依赖 jq 和 msb JSON 输出。尚未在真实 Apple Silicon Mac 的 MicroVM 中验收；以上步骤用于实际验证实例复用、持久化、挂载及命令执行。

参考：[Microsandbox 安装说明](https://github.com/superradcompany/microsandbox)、[CLI 命令](https://github.com/superradcompany/microsandbox/blob/main/docs/cli/sandbox-commands.mdx)、[发行版本](https://github.com/superradcompany/microsandbox/releases)。
