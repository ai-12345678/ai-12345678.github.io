# GOST 正向代理使用指南：curl、Claude Code 与 Codex CLI

本文使用 GOST v3。在 macOS 或 Linux 上启动一个 HTTP 代理后，curl 可以显式指定代理，Claude Code 和 Codex CLI 可以从启动环境读取代理地址。已经搭好 GOST 的话，可以直接跳到「配置终端代理环境变量」。

| GOST 监听地址 | 客户端填写的代理 URL | 用途 |
| --- | --- | --- |
| `127.0.0.1:18891` | `http://127.0.0.1:18891` | curl、Claude Code、Codex CLI 共用的 HTTP 代理 |
| `127.0.0.1:1080` | `socks5h://127.0.0.1:1080` | 可选 SOCKS5 入口，例如供 curl 使用 |

访问 `https://` 目标时，`HTTPS_PROXY` 的值仍然可以是 `http://127.0.0.1:18891`。变量名对应目标协议，URL 的 `http://` 对应客户端与 GOST 之间的协议。客户端通过 HTTP `CONNECT` 建立隧道，再与目标站点进行 TLS 握手。

## 安装并启动 GOST

macOS 可以用 Homebrew 安装。

```bash
brew install gost
gost -V
```

也可以从 [GOST Releases](https://github.com/go-gost/gost/releases) 下载对应的 v3 二进制包。Apple Silicon 选 `darwin_arm64`，Intel Mac 选 `darwin_amd64`，Linux 按架构选 `linux_amd64` 或 `linux_arm64`。按发布页的 `checksums.txt` 校验压缩包，解压后把 `gost` 放到 `PATH` 中。

在第一个终端启动 HTTP 代理并保持进程运行。默认由运行 GOST 的机器向目标站点建立出站连接。

```bash
gost -L http://127.0.0.1:18891
```

也可以在同一个进程中同时启动 HTTP 和 SOCKS5 入口。切换时先停止前一条命令，释放 `18891`。

```bash
gost -L http://127.0.0.1:18891 -L socks5://127.0.0.1:1080
```

如果已有可用的 SOCKS5 上游，例如本机 `127.0.0.1:1081`，可以把下面的命令作为 HTTP 入口的启动方式。Claude Code 连本地 HTTP 入口，由 GOST 转发到 SOCKS5 上游。把 `1081` 换成上游的实际端口。

```bash
gost -L http://127.0.0.1:18891 -F socks5://127.0.0.1:1081
```

`127.0.0.1` 总是指当前命令运行的那台机器。若 GOST 在远端服务器上监听 `127.0.0.1:18891`，可在电脑上另开一个终端，通过 SSH 把远端端口转到本地。把 `user@server.example` 换成实际 SSH 账号和主机，并确保电脑的 `18891` 端口空闲。

```bash
ssh -NT -o ExitOnForwardFailure=yes \
  -L 127.0.0.1:18891:127.0.0.1:18891 user@server.example
```

## 用 curl 验证代理

另开一个终端，显式指定 HTTP 代理。`--noproxy ''` 会为本次测试覆盖已有的 `NO_PROXY`，确保请求进入代理。

```bash
curl -q -sS -v --noproxy '' --proxy http://127.0.0.1:18891 \
  --connect-timeout 5 --max-time 20 -o /dev/null \
  -w '\nCONNECT %{http_connect}, HTTP %{http_code}\n' https://example.com/
```

正常时日志会显示 `CONNECT example.com:443`，末尾预期为 `CONNECT 200, HTTP 200`。如果开启了 SOCKS5 入口，用 `socks5h://` 让代理端解析目标域名，用 `socks5://` 则由 curl 所在机器解析。

```bash
curl -q -fsS --noproxy '' --proxy socks5h://127.0.0.1:1080 \
  --connect-timeout 5 --max-time 20 https://example.com/ -o /dev/null
```

## 配置终端代理环境变量

确认 HTTP 入口可用后，在运行工具的终端设置。统一写入大小写两套变量，避免旧配置被个别客户端优先读取。curl 对普通 HTTP 目标只读取小写 `http_proxy`。

```bash
GOST_PROXY='http://127.0.0.1:18891'
GOST_NO_PROXY='localhost,127.0.0.1,::1'
export http_proxy="$GOST_PROXY" https_proxy="$GOST_PROXY"
export HTTP_PROXY="$GOST_PROXY" HTTPS_PROXY="$GOST_PROXY"
export no_proxy="$GOST_NO_PROXY" NO_PROXY="$GOST_NO_PROXY"

curl -sS --max-time 20 -o /dev/null \
  -w 'CONNECT %{http_connect}, HTTP %{http_code}\n' https://example.com/
```

保留原有直连域名时，把它们用逗号追加到 `GOST_NO_PROXY`。这一组设置作用于当前终端及随后启动的子进程。若只想临时使用，可以在子 Shell 中设置并启动工具，退出后外层终端会保留原有环境。

## Claude Code

设置代理变量后重启 CLI。Claude Code 支持 HTTP 和 HTTPS 正向代理。已有 SOCKS5 上游时，使用前面的 GOST HTTP 转发方式。

```bash
claude
# 在交互界面输入 /status，查看 Proxy 一栏
```

也可以在已经完成登录的情况下执行一条最小请求，观察 GOST 是否记录了对应的连接。

```bash
claude -p '只回复 OK'
```

需要让本机的 Claude Code 后台会话也读取代理时，可以将以下内容合并到 `~/.claude/settings.json` 的 `env` 中。使用官方服务时，模型请求和账号登录可能访问不同域名，完整列表见 [Claude Code 网络配置](https://code.claude.com/docs/en/network-config#network-access-requirements)。

```json
{
  "env": {
    "HTTP_PROXY": "http://127.0.0.1:18891",
    "HTTPS_PROXY": "http://127.0.0.1:18891",
    "NO_PROXY": "localhost,127.0.0.1,::1"
  }
}
```

## Codex CLI

在设置代理变量的同一个终端运行以下命令。首次使用可先运行 `codex login`。已登录时，可以用 `codex exec` 实测一条模型请求。

```bash
codex
# 或者执行一条非交互请求
codex exec --skip-git-repo-check '只回复 OK'
```

Codex CLI 的环境变量代理路径会为 HTTPS 请求读取 `HTTPS_PROXY`，当前上游实现也会用它为 `wss://` 请求选择代理。如果日志里反复出现 WebSocket 重连，核对实际目标域名、GOST 的连接记录、上游的 CONNECT 支持及长连接空闲超时。CLI 进程的模型请求和它启动的沙箱命令分别受各自的网络配置约束，应分别验证。OAuth 在浏览器中打开时，浏览器使用自己的网络设置。

使用自建模型网关时，将供应商的 `base_url` 保持为模型 API 地址，由 `HTTPS_PROXY` 或 `HTTP_PROXY` 指定代理。如果网关要求从当前机器直连，将其域名加入 `NO_PROXY`。相关细节见 [Codex 出站代理实现](https://github.com/openai/codex/blob/main/codex-rs/http-client/src/outbound_proxy.rs)和 [Codex CLI 命令参考](https://developers.openai.com/codex/cli/reference)。

## Git 与 npm

可将代理限定在单次命令。下面的 Git 用法适用于 HTTPS 仓库，npm 用法会读取命令前指定的代理环境变量。

```bash
git -c http.proxy=http://127.0.0.1:18891 \
  ls-remote https://github.com/go-gost/gost.git HEAD

https_proxy=http://127.0.0.1:18891 HTTPS_PROXY=http://127.0.0.1:18891 \
  npm ping --registry=https://registry.npmjs.org/
```

## 排查连接问题

| 现象 | 检查方法 |
| --- | --- |
| `Connection refused` | 检查 GOST 进程、监听地址和端口。macOS 可用 `lsof -nP -iTCP:18891 -sTCP:LISTEN`，Linux 可用 `ss -ltn 'sport = :18891'`。容器或远程 Shell 中的 `127.0.0.1` 指各自的环境。 |
| `CONNECT 407` | 代理要求认证。确认是哪一跳要求认证，检查本地 GOST 或其上游中的代理凭据。 |
| `CONNECT 200`，随后出现证书错误 | 隧道已经建立。检查系统时间和证书信任链。使用经授权的企业 TLS 检查时，按对应客户端的文档配置企业 CA。 |
| `CONNECT 200`，目标返回 `401` 或 `403` | 请求已到达 HTTPS 服务。检查目标服务的登录、API Key、账户权限或访问策略。若 `403` 出现在 CONNECT 阶段，则先检查代理侧的访问规则。 |
| curl 成功，Claude Code 或 Codex CLI 连不上 | 确认从设置代理的终端重启了 CLI，核对大小写变量、`NO_PROXY` 和实际目标域名。再发一条最小模型请求，对照 GOST 日志。 |

如需让 Android 板子接入同一个电脑端代理，参见 [ADB 反向端口转发](../linux/adb-gost-proxy.html)。

## 参考资料

- [GOST v3 快速开始](https://v3.gost.run/en/getting-started/quick-start/) · [命令行参数与上游转发链](https://v3.gost.run/en/reference/configuration/cmd/)
- [curl 代理环境变量](https://everything.curl.dev/usingcurl/proxies/env.html) · [curl 命令行参考](https://curl.se/docs/manpage.html)
- [Claude Code 代理、证书和后台会话配置](https://code.claude.com/docs/en/network-config)
