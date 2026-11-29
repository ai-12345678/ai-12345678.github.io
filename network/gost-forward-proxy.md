# GOST 正向代理使用指南：curl、Git、Claude Code 与 Codex CLI

本文使用 GOST v3。按代理是否启用认证，选择 [无密码用法](#proxy-no-password) 或 [有用户名和密码的用法](#proxy-password)。两套示例都使用本机的 `18891` 端口，切换时先停止原来的 GOST 进程。

| 使用方式 | 客户端填写的代理 URL |
| --- | --- |
| HTTP 代理，无密码 | `http://127.0.0.1:18891` |
| HTTP 代理，有密码 | `http://proxyuser:p%40ss%3Aword@127.0.0.1:18891` |
| 可选 SOCKS5 入口 | `socks5h://127.0.0.1:1080` |

访问 `https://` 目标时，`HTTPS_PROXY` 的值仍然可以用 `http://`。变量名对应目标协议，URL 的 `http://` 对应客户端与 GOST 之间的协议。客户端通过 HTTP `CONNECT` 建立隧道，再与目标站点进行 TLS 握手。

## 安装 GOST

macOS 可以用 Homebrew 安装。

```bash
brew install gost
gost -V
```

也可以从 [GOST Releases](https://github.com/go-gost/gost/releases) 下载对应的 v3 二进制包。Apple Silicon 选 `darwin_arm64`，Intel Mac 选 `darwin_amd64`，Linux 按架构选 `linux_amd64` 或 `linux_arm64`。按发布页的 `checksums.txt` 校验压缩包，解压后把 `gost` 放到 `PATH` 中。

<a id="proxy-no-password"></a>

## GOST 代理未启用密码

### 启动 GOST、export 代理并测试

在终端 1 启动 GOST。代理只监听本机的回环地址，由运行 GOST 的机器向目标站点建立连接。

```bash
gost -L http://127.0.0.1:18891
```

在终端 2 导出代理地址。curl 对 HTTP 目标读取小写的 `http_proxy`，同时保留大小写两套变量供其他工具使用。

```bash
export http_proxy='http://127.0.0.1:18891'
export https_proxy="$http_proxy" HTTP_PROXY="$http_proxy" HTTPS_PROXY="$http_proxy"

curl -q -sS --noproxy '' --connect-timeout 5 --max-time 20 \
  -o /dev/null -w 'CONNECT %{http_connect}, HTTP %{http_code}\n' https://example.com/
git ls-remote https://github.com/go-gost/gost.git HEAD
```

curl 预期输出 `CONNECT 200, HTTP 200`。Git 成功时会输出远端的提交哈希和 `HEAD`。

### curl 和 Git 单次使用代理

也可以在命令里给出代理地址。Git 的示例使用 HTTPS 仓库。

```bash
curl -q -fsS --noproxy '' --proxy http://127.0.0.1:18891 https://example.com/
git -c http.proxy=http://127.0.0.1:18891 \
  ls-remote https://github.com/go-gost/gost.git HEAD
```

<a id="credentials"></a>
<a id="proxy-password"></a>

## GOST 代理有用户名和密码

### 启动 GOST、export 代理并测试

在终端 1 启动 GOST，在 `-L` 的 URL 中指定用户名和密码。这里使用示例用户名 `proxyuser` 和示例密码 `p@ss:word`。在 URL 中，密码里的 `@` 和 `:` 分别编码为 `%40` 和 `%3A`。

```bash
gost -L 'http://proxyuser:p%40ss%3Aword@127.0.0.1:18891'
```

在终端 2 导出带相同凭据的代理地址，再运行 curl 或 Git。

```bash
export http_proxy='http://proxyuser:p%40ss%3Aword@127.0.0.1:18891'
export https_proxy="$http_proxy" HTTP_PROXY="$http_proxy" HTTPS_PROXY="$http_proxy"

curl -q -sS --noproxy '' --connect-timeout 5 --max-time 20 \
  -o /dev/null -w 'CONNECT %{http_connect}, HTTP %{http_code}\n' https://example.com/
git ls-remote https://github.com/go-gost/gost.git HEAD
```

连通时预期输出 `CONNECT 200, HTTP 200`，Git 会输出远端的提交哈希和 `HEAD`。代理用户名或密码缺失、输错时，GOST 返回 `CONNECT 407`。

### curl 和 Git 单次使用代理

将 `proxyuser` 替换为实际代理用户名，按终端提示输入代理密码。Git 的 `credential.helper=` 让这条测试命令直接请求凭据。

```bash
curl -q -sS --noproxy '' --proxy http://127.0.0.1:18891 \
  --proxy-user 'proxyuser' --connect-timeout 5 --max-time 20 \
  -o /dev/null -w 'CONNECT %{http_connect}, HTTP %{http_code}\n' https://example.com/
git -c credential.helper= -c http.proxy='http://proxyuser@127.0.0.1:18891' \
  -c http.proxyAuthMethod=basic ls-remote https://github.com/go-gost/gost.git HEAD
```

### 用 YAML 保存服务端凭据

长期运行时，可以把真实凭据保存在权限为 `600` 的 `gost-http-auth.yml`。YAML 中填写原始密码，GOST 从配置文件读取。参见 [GOST 服务端认证配置](https://v3.gost.run/en/concepts/auth/#single-authentication)。

```yaml
services:
  - name: authenticated-http
    addr: 127.0.0.1:18891
    handler:
      type: http
      auth:
        username: 'proxyuser'
        password: 'p@ss:word'
    listener:
      type: tcp
```

```bash
chmod 600 gost-http-auth.yml
gost -C gost-http-auth.yml
```

### 从终端读入真实凭据

下面的 Bash 或 Zsh 示例用 `python3` 对用户名和密码分别做 URL 编码。导出后，同一终端里的 curl、Git 和 Claude Code 都可以使用该代理。

```bash
printf 'Proxy user: '
IFS= read -r GOST_PROXY_USER
printf 'Proxy password: '
IFS= read -rs GOST_PROXY_PASSWORD
printf '\n'
GOST_PROXY=$(printf '%s\n' "$GOST_PROXY_USER" "$GOST_PROXY_PASSWORD" | python3 -c '
from urllib.parse import quote
user = quote(input(), safe="")
password = quote(input(), safe="")
print(f"http://{user}:{password}@127.0.0.1:18891")
')
unset GOST_PROXY_USER GOST_PROXY_PASSWORD
export http_proxy="$GOST_PROXY" https_proxy="$GOST_PROXY"
export HTTP_PROXY="$GOST_PROXY" HTTPS_PROXY="$GOST_PROXY"
unset GOST_PROXY

claude -p '只回复 OK'
```

Codex CLI 可以先尝试同一组变量。若 curl 的 `CONNECT` 返回 `200`，Codex 的 HTTP 请求仍失败，可让本机 GOST 代为认证。部分 Codex 版本有带 Basic 认证的代理兼容问题。保存以下内容为 `gost-auth-relay.yml`，将用户名和密码填入 `auth`，并将 `127.0.0.1:18892` 换成带认证的 HTTP 上游地址。若用 SSH 转发上游，可将本机转发端口设为 `18892`，给下面的本地入口留出 `18891`。参考 [Codex 兼容问题](https://github.com/openai/codex/issues/59889)和 [GOST 认证配置](https://v3.gost.run/en/concepts/auth/)。

```yaml
services:
  - name: local-http
    addr: 127.0.0.1:18891
    handler:
      type: http
      chain: authenticated-upstream
    listener:
      type: tcp
chains:
  - name: authenticated-upstream
    hops:
      - name: upstream-hop
        nodes:
          - name: upstream-http
            addr: 127.0.0.1:18892
            connector:
              type: http
              auth:
                username: 'proxyuser'
                password: 'p@ss:word'
            dialer:
              type: tcp
```

将配置文件权限设为 `600`，用 `gost -C gost-auth-relay.yml` 启动。然后按 [无密码用法](#proxy-no-password) 的终端 2 示例导出 `http://127.0.0.1:18891`。Codex 连接本机入口，由 GOST 向上游发送代理认证信息。

## SOCKS5 上游与 SSH 转发

可以在同一个进程中同时启动 HTTP 和 SOCKS5 入口。HTTP 入口使用无密码的配置，占用同一个 `18891` 端口。

```bash
gost -L http://127.0.0.1:18891 -L socks5://127.0.0.1:1080
```

如果已有可用的 SOCKS5 上游，例如本机 `127.0.0.1:1081`，可以把下面的命令作为 HTTP 入口的启动方式。Claude Code 连本地 HTTP 入口，由 GOST 转发到 SOCKS5 上游。把 `1081` 换成上游的实际端口。

```bash
gost -L http://127.0.0.1:18891 -F socks5://127.0.0.1:1081
```

`127.0.0.1` 总是指当前命令运行的那台机器。若 GOST 在远端服务器上监听 `127.0.0.1:18891`，可在电脑上另开一个终端，通过 SSH 把远端端口转到本地。把 `user@server.example` 换成实际 SSH 账号和主机，并确保电脑的 `18891` 端口空闲。SSH 登录使用私钥时，加上 `-i ~/.ssh/your_key`。

```bash
ssh -NT -o ExitOnForwardFailure=yes \
  -L 127.0.0.1:18891:127.0.0.1:18891 user@server.example
```

如果开启了 SOCKS5 入口，curl 可用 `socks5h://` 让代理端解析目标域名。用 `socks5://` 时，域名由 curl 所在机器解析。

```bash
curl -q -fsS --noproxy '' --proxy socks5h://127.0.0.1:1080 \
  --connect-timeout 5 --max-time 20 https://example.com/ -o /dev/null
```

## 终端代理变量与 Git 配置

`export` 作用于当前终端及随后启动的子进程。可用 `NO_PROXY` 和 `no_proxy` 指定需要直连的地址。要保留已有的直连域名，把它们追加到下面的列表。

```bash
export no_proxy='localhost,127.0.0.1,::1'
export NO_PROXY="$no_proxy"
```

以上 curl 示例用 `--noproxy ''` 覆盖当前的直连名单，便于测试代理本身。Git 若已配置 `http.proxy` 或某个远端的 `remote.<name>.proxy`，该配置可覆盖代理环境变量。这里用 `git -c` 为单条命令指定代理。如需确认现有配置，用 `git config --show-origin --get http.proxy`。以上 Git 示例适用于 HTTPS 仓库。详见 [Git 的代理配置](https://git-scm.com/docs/git-config#Documentation/git-config.txt-httpproxy)。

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

<a id="api-key"></a>

## 模型服务有 API Key

代理用户名和密码用于建立网络连接，Anthropic 或 OpenAI 的 API Key 用于访问各自的模型服务。先配置好代理，再在同一个终端运行对应命令。以下示例通过终端读入密钥，避免将密钥写入命令历史。

**Claude Code** 使用 Anthropic Console 发放的 `ANTHROPIC_API_KEY`。交互模式可能提示确认使用该 Key。参见 [Claude Code 认证说明](https://code.claude.com/docs/en/authentication)。

```bash
(
  printf 'Anthropic API Key: '
  IFS= read -rs ANTHROPIC_API_KEY
  printf '\n'
  export ANTHROPIC_API_KEY
  claude -p '只回复 OK'
)
```

**Codex CLI** 使用 OpenAI API Key 时，通过标准输入交给 `codex login --with-api-key`。这会将本机 Codex 的认证方式切换为 API Key，可用 `codex login status` 检查。若已从密钥管理器导出 `OPENAI_API_KEY`，也可用 `printenv OPENAI_API_KEY | codex login --with-api-key`。

```bash
(
  printf 'OpenAI API Key: '
  IFS= read -rs GOST_OPENAI_KEY
  printf '\n'
  printf '%s\n' "$GOST_OPENAI_KEY" | codex login --with-api-key &&
    codex login status &&
    codex exec --skip-git-repo-check '只回复 OK'
)
```

排查时先看代理的 CONNECT 状态。`407` 表示代理认证失败，`CONNECT 200` 后由模型 API 返回 `401` 时，应检查模型服务的 API Key 或认证方式。

## npm

从已设置代理的终端执行下面的命令，两种代理配置均可使用。

```bash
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
