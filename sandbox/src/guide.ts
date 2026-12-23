import packages from "./packages.json"
export const systems=["macOS","Linux","Linux"]
export const chips=["Apple Silicon","AMD64","ARM64"]
export const labels=["macOS ARM64","Linux AMD64","Linux ARM64"]
export const descriptors=["Apple M 系列芯片","Intel / AMD · x86_64","ARM · aarch64"]
export const npmURL="https://ai-12345678.github.io/sandbox/downloads/sandbox-0.1.0.tgz"
export const npmSteps=[
 ["全局安装","已安装 Node.js 和 npm 后，复制完整链接安装。若已有同名命令，先用 command -v sandbox 确认来源。","npm install -g "+npmURL+"\nsandbox --help"],
 ["用 npx 临时试运行","无需全局安装。请保留网址，直接输入 npx sandbox 会运行其他项目。不要用 sudo 执行 npx。","npx "+npmURL+" --help"],
 ["macOS · Apple Silicon","如已安装 Microsandbox（msb），可跳过第一行。全局安装后以普通用户运行。","brew install superradcompany/tap/microsandbox\nsandbox ./demo"],
 ["Linux · AMD64 / ARM64","全局安装后，确认命令来自可信目录。新项目需指定基础镜像，建议先用普通模式。",'sudo "$(command -v sandbox)" ./demo -r ubuntu:22.04'],
 ["卸载命令行工具","不会删除已有项目。","npm uninstall -g @ai-12345678/sandbox"]
]
export const brew=[
"brew tap superradcompany/tap",
"brew tap ai-12345678/tap",
"brew trust --formula superradcompany/tap/microsandbox",
"brew trust --formula ai-12345678/tap/sandbox",
"brew install ai-12345678/tap/sandbox"
].join("\n")
export function sum(i:number){const p=packages[i];return "printf '%s  %s\\n' "+p.sha+" "+p.file+" | "+(i===0?"shasum -a 256":"sha256sum")+" -c -"}
export const privWarning="仅用于 Linux 上的可信项目。通过 sudo 启动后，程序可控制宿主进程和设备。请先确认镜像、代码及依赖可信。"
export const privStart="sudo ./sandbox -priv ./demo -r ubuntu:22.04"
export const privResume="sudo ./sandbox -priv ./demo"
export function quick(i:number,privileged=false){
 const byBrew=i===3,mac=i===0||byBrew,p=packages[i]
 const cli=byBrew?"sandbox":mac?"./sandbox":"sudo ./sandbox"
 return [
 {title:byBrew?"使用 Homebrew 安装":"校验并解压",text:byBrew?"适用于 Apple Silicon。先确认信任这两个 Tap，安装时会一并安装 Microsandbox。":"在下载目录执行校验，确认输出 OK 后再解压到空目录。"+(mac?"已安装 msb 时可以跳过安装依赖的命令。":"安装包仅含命令行程序，首次启动需指定镜像或本地 rootfs。"),code:byBrew?brew:sum(i)+" &&\n  tar -xzf "+p.file+(mac?"\nbrew install superradcompany/tap/microsandbox":"")},
 ...(!mac&&privileged?[
 {title:"首次启动特权会话",text:privWarning+" 首次创建项目时，用 -r 指定镜像。",code:privStart},
 {title:"再次以特权模式进入",text:"在沙箱中用 exit 退出。下次进入时复用系统盘，仍需显式传入 -priv。普通 status 不跟踪独立特权会话。",code:privResume}
 ]:[
 {title:"创建第一个项目",text:mac?"以普通用户运行。首次启动由 Microsandbox 按需拉取 Ubuntu，进入 /home/work。":"Linux 使用原生隔离，需要可写的 cgroup 和 namespace 支持。此命令为新项目拉取 Ubuntu 镜像。",code:cli+" ./demo"+(mac?"":" -r ubuntu:22.04")},
 {title:"退出并重新进入",text:"在沙箱中输入 exit 返回宿主终端。项目会继续在后台运行。在宿主执行下面两条命令，查看状态并重新进入。",code:cli+" status ./demo\n"+cli+" ./demo"}
 ])
 ]
}
export const topics=[
 {id:"start",title:"安装与快速开始",intro:"已安装 Node.js 可用 npm 或 npx。Apple Silicon 也可用 Homebrew，手动安装请选择对应的系统与架构。",blocks:[]},
 {id:"project",title:"项目与命令执行",intro:"项目目录保存配置、工作区和运行状态。示例从宿主终端执行，使用已加入 PATH 的 sandbox。",blocks:[
 ["进入项目","下方以已建好的 demo 为例。直接进入会打开交互式 Bash，双横线后可传单条命令。","sandbox ./demo\nsandbox ./demo -- /bin/ls -la /home/work"],
 ["管理后台项目","exit 只退出当前终端。stop 会结束项目内任务并释放相关资源，请先保存工作。","sandbox list\nsandbox status ./demo\nsandbox stop ./demo"],
 ["文件交换","宿主的 ./demo/files 对应沙箱内的 /home/work。默认直接写入，编辑前请确认当前操作的是哪份文件。","sandbox ./demo -- pwd"],
 ["命令补全","使用 Zsh 时先启用补全系统。Bash 用户可改用下方最后一条命令。","autoload -Uz compinit && compinit\nsource <(sandbox completion zsh)\n\n# Bash\nsource <(sandbox completion bash)"]
 ]},
 {id:"priv",title:"Linux 特权模式 -priv",intro:privWarning,blocks:[
 ["首次启动","适用于 Linux AMD64 和 ARM64。以下命令在解压目录执行，已安装到 PATH 时可把 ./sandbox 换成 sandbox。新项目用 -r 指定镜像。",privStart],
 ["再次进入已有项目","在终端输入 exit 返回宿主。已有项目直接复用原系统盘。-priv 只影响本次调用，每次使用都要明确指定。使用映射 UID 的项目需另建目录。",privResume],
 ["执行单条命令","也可以把 -priv 写在项目路径后、双横线前。以下示例在具备 NVIDIA 驱动和工具的主机上查看 GPU 进程。","sudo ./sandbox ./demo -priv -- nvidia-smi"],
 ["本次临时挂载","在宿主执行。额外挂载通过 -v 传入，不写入项目启动配置。示例把一个已有目录以只读方式挂到 /mnt/data。","mkdir -p \"$HOME/sandbox-data\"\nsudo ./sandbox -priv ./demo -v \"$HOME/sandbox-data:/mnt/data:ro\" -- ls -la /mnt/data"],
 ["CPU、内存与子进程","特权会话单独创建挂载命名空间，共享调用者的进程、网络和 cgroup 视图。会话及其子进程仍受宿主或上级 cgroup 的配额约束。可在宿主和项目内分别查看 cgroup 路径。","cat /proc/self/cgroup\nsudo ./sandbox -priv ./demo -- cat /proc/self/cgroup"],
 ["退出与普通模式","status 不跟踪独立特权进程，stop 也不会替你结束它们。先退出特权终端并结束相关任务，之后省略 -priv 即可按普通模式使用项目。","sudo ./sandbox ./demo"],
 ["与其他功能搭配","限制网络或有待审核的 COW 副本时不能使用 -priv。Linux 远程 MCP 可由服务端在启动时指定 -priv，本地 stdio MCP 和普通远程服务保持原权限。客户端无法通过工具调用开启特权。",""]
 ]},
 {id:"images",title:"镜像拉取与代理",intro:"Sandbox 内置镜像拉取功能，可以把指定架构的镜像保存为 tar。默认方式无需启动 Docker。",blocks:[
 ["按目标机器选择架构","下例在当前电脑上为 Linux x86_64 下载 Ubuntu。ARM64 目标机请把 linux/amd64 换成 linux/arm64。","sandbox pull ubuntu:22.04 --platform linux/amd64 -o ubuntu.tar"],
 ["从本地镜像创建项目","将镜像复制到架构匹配的 Linux 主机。-r 也支持 rootfs 目录和归档。已有项目复用原系统盘，切换镜像请新建目录。","sudo sandbox ./offline -r ./ubuntu.tar -- /bin/sh"],
 ["HTTP 代理与系统 PAC","请把示例端口改成实际的 HTTP 代理端口。Mac 未设置显式代理时会读取系统代理和 PAC。PAC 脚本地址不能直接用作 https_proxy。","https_proxy=http://127.0.0.1:7890 sandbox pull ubuntu:24.04 -o ubuntu24.tar\n\n# macOS 查看系统代理\nscutil --proxy"],
 ["导出 rootfs","把下载的镜像归档转换为根文件系统。","sandbox convert-docker-image-roots ./ubuntu.tar -o rootfs.tar"]
 ]},
 {id:"mount",title:"挂载文件与目录",intro:"宿主路径和沙箱目标都使用绝对路径。默认 rw 会直接写入宿主文件，只需读取时请指定 ro。",blocks:[
 ["只读挂载","先创建一个宿主目录，再将其挂载到已创建的项目。","mkdir -p \"$HOME/sandbox-data\"\nsandbox mount ./demo \"$HOME/sandbox-data:/mnt/data:ro\""],
 ["替换与移除","先保存并停止项目。下面展示把挂载改为可写和移除挂载的两种操作，按需选择。","sandbox stop ./demo\n# 替换\nsandbox mount -replace ./demo \"$HOME/sandbox-data:/mnt/data:rw\"\n# 或移除\nsandbox mount -remove ./demo /mnt/data"],
 ["macOS 注意事项","单文件挂载只共享指定文件。若已有项目提示 msb modify 不支持更新挂载，请先停止项目，升级至支持该功能的 Microsandbox（0.8.5 起）。","brew upgrade superradcompany/tap/microsandbox"]
 ]},
 {id:"network",title:"网络与端口",intro:"-net 可选择 none、all，或组合 public、private、host。项目会保留设置，变更前请保存任务并停止项目。",blocks:[
 ["离线执行","下面使用已有项目。none 仅保留环回网络，恢复网络时可将 none 改为 all。","sandbox stop ./demo\nsandbox ./demo -net none -- /bin/ls"],
 ["Mac 与 Linux 的差异","Mac 允许 host 后可自动转发同号端口。Linux 默认使用宿主网络。Linux 的选择性网络策略需要 cgroup v2 和内核 BPF 支持，不能与 -priv 或非零端口偏移组合。",""],
 ["Linux 端口偏移","在默认网络策略下，1w 代表偏移 10000。沙箱的 TCP 8080 映射至宿主 127.0.0.1:18080。偏移模式不提供完整 NAT。","sudo sandbox stop ./demo\nsudo sandbox ./demo -port-offset 1w"]
 ]},
 {id:"mcp",title:"接入 Agent 与 MCP",intro:"让客户端在宿主运行，源码和编译环境留在项目里。支持 Codex、Claude Code 和 Antigravity CLI。",blocks:[
 ["初始化项目","创建或打开可信项目，将源码放到项目的 files/ 目录。下面以 macOS 为例。Linux 使用本站单文件包新建项目时把 -r ubuntu:22.04 放在 -- 前。","sandbox ./demo -- /bin/true\ncd ./demo"],
 ["从项目根目录启动客户端","在宿主项目目录打开客户端。按提示检查并批准项目级 MCP 配置。以下三个命令任选一个。","codex\n# 或\nclaude\n# 或\nagy"],
 ["手动配置 stdio","客户端需要手填时，命令填写 sandbox，参数为 mcp 和项目绝对路径。以下是服务入口，正常连接由客户端管理。","sandbox mcp \"$PWD\""],
 ["检查连接","Claude Code 可在项目目录检查连接状态。升级 Sandbox 后，重新启动客户端以加载新进程。","claude mcp get sandbox"]
 ]},
 {id:"devices",title:"Mac 设备热插拔",intro:"Apple Silicon Mac 的设备桥支持 ADB 和 USB 串口。仅对可信项目启用，项目内的进程都能使用已授权的设备。",blocks:[
 ["开启设备桥","可以先启动项目再插设备。多个串口时，使用 --device=/dev/cu.usbserial-123 指定宿主上的真实设备路径。","sandbox ./demo --device"],
 ["检查设备","在沙箱内运行。Android 需开启 USB 调试并授权。ESP32 需准备好 ESP-IDF，烧录前先退出占用串口控制权的监视器。","adb devices -l\n# ESP32 串口\necho \"$ESPPORT\"\nidf.py flash monitor"],
 ["撤销授权","设备拔插后重新执行原命令。退出终端不会自动撤销设备访问，在宿主使用下方命令关闭设备桥。","sandbox ./demo --device=off"]
 ]},
 {id:"resources",title:"磁盘、GPU 与资源",intro:"macOS 使用微型虚拟机系统盘，Linux 原生项目直接使用宿主文件系统。",blocks:[
 ["macOS 系统盘扩容","先检查 / 和 /home/work 各自的使用量。保存任务后停止项目，按需设置更大的系统盘容量。-root-disk 不设置工作区容量。","sandbox ./demo -- df -h / /home/work\nsandbox stop ./demo\nsandbox ./demo -root-disk 32G -- df -h / /home/work"],
 ["Linux GPU","宿主需装好 NVIDIA 驱动、UVM 和 NVIDIA Container Toolkit，应用还需要兼容的 CUDA 用户态依赖。Mac 虚拟机不提供这条 NVIDIA GPU 路径。","sudo sandbox ./demo -- nvidia-smi -L"],
 ["Linux 资源限制","普通会话受 cgroup 约束。先查看进程所属的 cgroup，再按宿主的 v1 或 v2 层级查看 CPU、内存和 PID 上限。-priv 会改变隔离边界，仅适用于可信工作负载。","sudo sandbox ./demo -- cat /proc/self/cgroup"]
 ]},
 {id:"migrate",title:"项目迁移与升级",intro:"先保存并退出正在运行的任务。复制整个项目，包括隐藏的 .sandbox/ 目录。",blocks:[
 ["复制项目","先单独退出所有 -priv 会话。以下为 Linux 示例，macOS 去掉 sudo。等待 stop 成功后复制，目标目录应尚不存在。","sudo sandbox stop ./demo\nsudo cp -a ./demo ./demo2\nsudo sandbox ./demo2"],
 ["跨机器迁移","目标机需使用相同系统和 CPU 架构。保留文件权限、UID/GID 与 ACL，核对外部挂载目录。不要把宿主授权文件 ~/.sandbox/host.key 一起复制。",""],
 ["升级 Homebrew 版","停止旧版本任务后升级。手动安装的用户请从下载中心获取新包，校验并替换旧程序。","brew update && brew upgrade ai-12345678/tap/sandbox\nbrew list --versions sandbox"]
 ]}
]
export const faqs=[
 ["如何确认要下载哪个架构？","在目标电脑运行 uname -s 和 uname -m。Darwin + arm64 选 macOS ARM64，Linux + x86_64 选 Linux AMD64，Linux + aarch64 或 arm64 选 Linux ARM64。Mac 可在“关于本机”确认是否为 Apple 芯片。本站未提供 Intel Mac 版。"],
 ["Homebrew 和手动下载是同一构建吗？","Homebrew 配方版本为 2026.12.20（4510663），会安装 Microsandbox 依赖。本站手动安装包的构建号分别为 "+packages.map((p,i)=>labels[i]+" "+p.rev).join("、")+"。构建号用于区分产物，不代表正式版本号。"],
 ["Linux 首次运行为什么找不到 Ubuntu Base？","本站压缩包只包含 sandbox。首次创建项目请执行 sudo ./sandbox ./demo -r ubuntu:22.04，或使用 -r 指定匹配本机架构的本地镜像归档。"],
 ["必须先安装 Docker 吗？","Linux 可直接拉取镜像。Apple Silicon Mac 上的项目依赖 Microsandbox。只有明确使用 sandbox pull --docker 时才需要 Docker CLI 和可用的 Docker Engine。"],
 ["如何确认安装包完整？","点击下载卡片里的 SHA-256，复制当前压缩包的校验值或校验命令。在文件所在目录执行命令并确认显示 OK。校验失败请停止安装并重新下载。"],
 ["退出终端后如何重新进入？","普通模式下，输入 exit 仅退出当前终端。再次运行 sandbox ./demo 即可进入原项目。要结束后台任务请先保存工作，再运行 sandbox stop ./demo。Linux 请按安装方式补上 sudo 和程序路径。"],
 ["Mac 无法启动或磁盘空间不足怎么办？","先用 msb --version 确认依赖可用。使用 sandbox ./demo -- df -h / /tmp /home/work 区分系统盘和工作区，按文档的磁盘章节扩容。"],
 ["下载后出现 Permission denied 怎么办？","解压后执行 ls -l ./sandbox 检查执行权限。确认校验通过后，可使用 chmod +x ./sandbox 恢复权限。若当前目录禁止执行，请换到可执行目录。"]
]
export const clients=[
 ["Codex CLI","codex",".codex/config.toml","在项目根目录启动 Codex，信任项目后输入 /mcp，查看 sandbox 及可用工具。"],
 ["Claude Code","claude",".mcp.json","首次启动时审核并批准项目的 sandbox 服务。用 /mcp 或在宿主运行 claude mcp get sandbox 查看连接。"],
 ["Antigravity CLI","agy",".agents/mcp_config.json","进入会话后输入 /mcp。agy mcp list 可能只列出全局服务，请以项目会话为准。"]
]
export function local(client:number,linux:boolean){
 const [name,command,path,note]=clients[client]
 return [
 ["准备项目","首次在宿主安装并登录 "+name+"。使用 PATH 中的 sandbox 初始化项目。把源码放入 ./demo/files/，编译器和 SDK 装在沙箱里。已有项目可以省略 -r 参数。",(linux?"sudo ":"")+"sandbox ./demo -r ubuntu:22.04 -- /bin/true"],
 ["在宿主启动 "+name,"Sandbox 会为项目生成 "+path+"。从包含 .sandbox/ 和 files/ 的项目根目录启动客户端，客户端本身使用普通用户运行。","cd ./demo\n"+command],
 ["确认连接",note+" 项目配置自动调用 sandbox mcp .，通过标准输入输出通信，无需密钥。把下面的测试要求发给客户端。","只使用 sandbox MCP 的 exec 执行 pwd 和 uname -s，显示输出。连接失败就停止，不要用宿主终端代替。"],
 ["检查执行位置","默认结果应包含 /home/work 和 Linux。Claude Code 与 agy 的项目规则不会禁用所有宿主工具，请同时检查工具调用记录。", ""],
 ["手动接入其他客户端","仅在没有自动配置时使用。在项目根目录执行 pwd 获取绝对路径，用它替换示例中的 /path/to/demo。客户端需要能在 PATH 中找到 sandbox。",'{"mcpServers":{"sandbox":{"command":"sandbox","args":["mcp","/path/to/demo"]}}}']
 ]
}
export const remote=[
 ["在远程主机启动","以下命令在 Linux 服务器执行，Mac 去掉 sudo。新建项目前请准备好可用目录。已有直写项目跳过第一行。服务只绑定一个项目，请将端口限制为可信客户端可访问。","sudo sandbox /data/demo -r ubuntu:24.04 -- /bin/true\nsudo sandbox /data/demo -mcp-port 8787"],
 ["在本机连接 Codex","保持服务运行。从可信的服务端终端复制从左括号到右括号的整段命令，在本地 Bash 或 Zsh 中执行。它会用 --pinnedpubkey 校验公钥，下载 /server.crt，再通过 CODEX_CA_CERTIFICATE 和 SANDBOX_MCP_API_KEY 为本次 Codex 加载 sandbox-cloud。不要删除指纹校验，也不要把密钥贴到网站、聊天或仓库中。",""],
 ["验证远程执行","在 Codex 中输入 /mcp，检查 sandbox-cloud。若同时启用了本地 sandbox，请在任务中指定远端服务。","只用 sandbox-cloud 的 exec 执行 pwd 和 uname -s。列出 /home/work 的文件，连接失败就停止。"],
 ["指定监听与访问地址","多网卡主机使用 -mcp-host 选择监听 IP。存在地址映射时，用 -mcp-url 指定真实可达的外部 URL。下方地址仅作示例，请替换主机与端口，并确认转发关系。","sudo sandbox /data/demo -mcp-port 8787 -mcp-host 10.0.0.5 -mcp-url https://dev.example.com:9443/mcp"],
 ["Claude Code 与其他 HTTP 客户端","在客户端信任服务端证书的前提下，使用 Streamable HTTP、以 /mcp 结尾的地址和 Bearer 请求头。下面是 Claude Code 配置片段，合并到已有设置中。先在本地环境设置本次密钥，替换示例域名。",JSON.stringify({mcpServers:{"sandbox-cloud":{type:"http",url:"https://dev.example.com:9443/mcp",headers:{Authorization:"Bearer ${SANDBOX_MCP_API_KEY}"}}}},null,2)],
 ["结束和重连","退出本地客户端不会关闭服务器。服务端按 Ctrl+C 会结束这次 MCP 服务和对应任务，项目后台仍保留。默认自签名证书和密钥随服务重启更新，请用新打印的命令重连。使用自备证书时不会提供 /server.crt。",""]
]
export const help=[
 ["MCP 能否使用 -priv？","仅 Linux 远程 MCP 支持。服务端启动时加 -priv，命令和子进程沿用宿主服务的资源配额。仅限可信客户端，持有密钥即可用宿主机 root 权限执行命令。请把示例 IP 换成服务器内网地址并限制访问来源。重启服务时省略 -priv 即可恢复普通模式。","sudo sandbox ./demo -mcp-port 8787 -priv -mcp-host 10.0.0.5"],
 ["可用工具","list_files 与 search 用于浏览和搜索。read_file、view_image 用于读取。write_file 会替换整个文件，edit_file 按唯一匹配编辑。exec 在沙箱内执行命令，默认目录为 /home/work。",""],
 ["环境变量没有保留","每次 exec 都是新的非交互 Shell。把加载 SDK 和构建放在同一次调用里。示例适用于已安装对应 ESP-IDF 的环境。","bash -lc 'source /opt/esp/idf/export.sh && idf.py build'"],
 ["Linux 上无法连接","在启动客户端的同一终端更新 sudo 授权，再以普通用户重新启动客户端。项目必须已初始化。","sudo -v"],
 ["迁移后找不到项目","用新路径正常打开一次以刷新项目配置，再从新项目根目录重启客户端。Linux 在第一条命令前加 sudo。","sandbox ./new-project -- /bin/true\ncd ./new-project"],
 ["证书或密钥失效","先确认 /mcp 的主机名、端口、证书与本次服务一致。默认模式下服务重启后需要重新复制连接命令。空闲一小时后会话失效，重新连接即可。",""],
 ["并发编辑冲突","遇到 file changed since read 时，先重新读取文件再编辑。默认直写模式会立即同步到项目 files/。如有待审核的 COW 改动，请先检查差异，处理后再连接。",""]
]
