# Sandbox CLI

适用于 macOS Apple Silicon、Linux AMD64 和 Linux ARM64。内含三个系统架构对应的命令行程序，安装时无需运行脚本。官网直装包未发布到 npm registry。

本包内含 Linux AMD64 和 ARM64 构建 `06e98e7` 及 macOS ARM64 构建 `ebee7f3`。新版 Linux 的 [终端与 Agent 环境](https://ai-12345678.github.io/sandbox/#docs/shell) 使用 UTF-8。远程服务运行在新版 Linux 时，在客户端选择 [agy 的独立会话命令](https://ai-12345678.github.io/sandbox/#mcp/cloud/agy) 即可直连。

- 运行 `sandbox --help` 查看帮助。不要使用同名的 `npx sandbox`。
- macOS 需要 Microsandbox，可用 `brew install superradcompany/tap/microsandbox` 安装，随后运行 `sandbox ./demo`。
- Linux 项目需要宿主机权限及 cgroup、namespace 支持。请使用可信的安装目录，确认来源后运行 `sudo "$(command -v sandbox)" ./demo -r ubuntu:22.04`。不要使用 sudo 执行 npx。
- 使用 `npm uninstall -g @ai-12345678/sandbox` 卸载命令行工具。此操作不会删除项目。

[安装与使用文档](https://ai-12345678.github.io/sandbox/#docs/start/npm) · [MCP 接入](https://ai-12345678.github.io/sandbox/#mcp)
