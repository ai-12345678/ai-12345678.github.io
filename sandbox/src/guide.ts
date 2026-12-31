import packages from "./packages.json"
export const systems=["macOS","Linux","Linux"]
export const chips=["Apple Silicon","AMD64","ARM64"]
export const labels=["macOS ARM64","Linux AMD64","Linux ARM64"]
export const descriptors=["Apple M 系列芯片","Intel / AMD · x86_64","ARM · aarch64"]
export const registryVersion="0.1.0"
export const npmVersion="0.1.1"
export const npmURL="https://ai-12345678.github.io/sandbox/downloads/sandbox-"+npmVersion+".tgz"
export const npmSteps=[
 ["从 npm 全局安装","安装 Node.js 和 npm 后，使用完整包名安装。npm 当前版本为 "+registryVersion+"。若已有同名命令，先用 command -v sandbox 确认来源。","npm install -g @ai-12345678/sandbox\nsandbox --help"],
 ["用 npx 临时运行","无需全局安装。请保留 @ai-12345678/ 前缀，npx sandbox 会运行其他项目。请勿使用 sudo 运行 npx。","npx -y @ai-12345678/sandbox --help"],
 ["从官网直装 "+npmVersion,"如需 Linux AMD64 / ARM64 "+packages[1].rev+"，可直接安装官网包。macOS ARM64 版本为 "+packages[0].rev+"。两种全局安装方式共用 sandbox 命令，任选一种即可。","npm install -g "+npmURL+"\nsandbox --help"],
 ["用 npx 临时运行官网包","通过完整下载链接运行官网版本 "+npmVersion+"。","npx -y "+npmURL+" --help"],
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
function privCommands(cli:string){
 const resume="sudo "+cli+" -priv ./demo"
 return {start:resume+" -r ubuntu:22.04",resume}
}
export const {start:privStart,resume:privResume}=privCommands("./sandbox")
const installedPriv=privCommands("sandbox")
export function quick(i:number,privileged=false){
 const byBrew=i===3,mac=i===0||byBrew,p=packages[i]
 const cli=byBrew?"sandbox":mac?"./sandbox":"sudo ./sandbox"
 return [
 {title:byBrew?"使用 Homebrew 安装":"校验并解压",text:byBrew?"适用于 Apple Silicon。先确认信任这两个 Tap，安装时会一并安装 Microsandbox。":"在下载目录执行校验，确认输出 OK 后再解压到空目录。"+(mac?"已安装 msb 时可以跳过安装依赖的命令。":"安装包仅含命令行程序，首次启动需指定镜像或本地 rootfs。"),code:byBrew?brew:sum(i)+" &&\n  tar -xzf "+p.file+(mac?"\nbrew install superradcompany/tap/microsandbox":"")},
 ...(!mac&&privileged?[
 {title:"首次启动特权会话",text:privWarning+" 首次创建项目时，用 -r 指定镜像。",code:privStart},
 {title:"再次以特权模式进入",text:"在沙箱中用 exit 退出。下次进入时复用系统盘，仍需显式传入 -priv。普通 status 不跟踪独立特权会话。",code:privResume}
 ]:[
 {title:byBrew?"macOS · 创建第一个项目":"创建第一个项目",text:mac?"以普通用户运行。首次启动由 Microsandbox 按需拉取 Ubuntu，进入 /home/work。":"Linux 使用原生隔离，需要可写的 cgroup 和 namespace 支持。此命令为新项目拉取 Ubuntu 镜像。",code:cli+" ./demo"+(mac?"":" -r ubuntu:22.04")},
 ...(byBrew?[{title:"Linux · 首次以特权模式启动",text:"仅在已将 sandbox 安装到 PATH 的 Linux 主机上执行。-priv 让程序获得宿主机 root 权限，仅用于可信镜像和代码。新项目用 -r 指定镜像。",code:installedPriv.start}]:[]),
 {title:byBrew?"macOS · 退出并重新进入":"退出并重新进入",text:"在沙箱中输入 exit 返回宿主终端。项目会继续在后台运行。在宿主执行下面两条命令，查看状态并重新进入。",code:cli+" status ./demo\n"+cli+" ./demo"},
 ...(byBrew?[{title:"Linux · 再次以特权模式进入",text:"在沙箱中输入 exit 返回宿主终端。再次进入会复用系统盘。-priv 只对本次调用生效，仅在可信项目上使用。status 不跟踪独立的特权会话。",code:installedPriv.resume}]:[])
 ])
 ]
}
const cudaTar="nvidia_cuda_12.9.2-cudnn-devel-ubuntu24.04.tar"
const cudaPull="sandbox pull nvidia/cuda:12.9.2-cudnn-devel-ubuntu24.04 -o "+cudaTar
export const topics=[
 {id:"start",title:"安装与快速开始",intro:"已安装 Node.js 可用 npm 或 npx。Apple Silicon 也可用 Homebrew，手动安装请选择对应的系统与架构。",blocks:[]},
 {id:"project",title:"项目与命令执行",intro:"项目目录保存配置、工作区和运行状态。示例从宿主终端执行，使用已加入 PATH 的 sandbox。",blocks:[
 ["进入项目","下方以已建好的 demo 为例。直接进入会打开交互式 Bash，双横线后可传单条命令。","sandbox ./demo\nsandbox ./demo -- /bin/ls -la /home/work"],
 ["管理后台项目","exit 只退出当前终端。stop 会结束项目内任务并释放相关资源，请先保存工作。","sandbox list\nsandbox status ./demo\nsandbox stop ./demo"],
 ["文件交换","宿主的 ./demo/files 对应沙箱内的 /home/work。默认直接写入，编辑前请确认当前操作的是哪份文件。","sandbox ./demo -- pwd"],
 ["命令补全","使用 Zsh 时先启用补全系统。Bash 用户可改用下方最后一条命令。","autoload -Uz compinit && compinit\nsource <(sandbox completion zsh)\n\n# Bash\nsource <(sandbox completion bash)"]
 ]},
 {id:"shell",title:"终端与 Agent 环境",intro:"适用于本站 Linux "+packages[1].rev+"（AMD64 / ARM64）。换用新版后重新进入已有项目即可，系统盘、源码和自定义配置都会保留。已打开的终端继续使用原环境。",blocks:[
 ["检查交互式 Bash","在 Linux 宿主机运行 sudo sandbox ./demo 进入已有项目，再在沙箱里运行下面两行。默认应看到 interactive 和 C.UTF-8。终端继承有效的 TERM，窗口大小随宿主终端变化。","printf '%s %s %s\\n' \"$SANDBOX_PROFILE\" \"$LANG\" \"$TERM\"\nstty size"],
 ["命令行和 MCP 用哪个环境？","输入 exit 回到宿主机后执行下面的命令。非交互命令和 MCP 的 exec 使用 Agent 环境，默认输出 agent、C.UTF-8 和 dumb。它们不会自动加载交互式 Bash 的别名或写入历史。","sudo sandbox ./demo -- sh -c 'printf \"%s %s %s\\n\" \"$SANDBOX_PROFILE\" \"$LANG\" \"$TERM\"'"],
 ["中文文件名和 Git","两种环境都设置 LANG 和 LC_ALL 为 C.UTF-8，TMPDIR 为 /tmp。Git 使用进程级的 core.quotepath=false 显示中文路径，不会改写 ~/.gitconfig。若镜像自带的精简版 ls 仍显示问号，可在沙箱中用 printf 查看原文件名。","printf '%s\\n' ./*"],
 ["补全、颜色与自定义配置","默认交互式 Bash 提供 ll、la、l 和目录补全。有 bash-completion 时会自动加载。内置设置之后依次读取 ~/.bashrc 和 ~/.config/sandbox/interactive.bash。以下示例在沙箱内追加一个别名，下次进入生效。启动前设置非空的 NO_COLOR 或使用 TERM=dumb 可关闭内置配色。","mkdir -p ~/.config/sandbox\necho \"alias ll='ls -lhA'\" >> ~/.config/sandbox/interactive.bash"],
 ["保留命令历史","默认 Bash 在每次出现提示符时追加记录。Linux 上的 ~/.bash_history 通常对应宿主项目的 files/.bash_history。迁移时复制整个项目并保留隐藏文件。分享项目前检查是否含有密钥。自定义 HISTFILE 和禁用历史的设置仍然有效。","printf '%s\\n' \"$HISTFILE\""],
 ["在 Agent 任务中使用 SDK","每次 exec 都会启动新的 Shell。请在同一个调用中加载环境脚本并编译。下面的示例用于已安装 ESP-IDF 的沙箱，在 MCP 的 exec 中执行。","bash -lc 'source /opt/esp/idf/export.sh && idf.py build'"]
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
 ["拉取 CUDA 开发镜像","下例将 CUDA 12.9.2 开发镜像保存为 tar 文件。镜像基于 Ubuntu 24.04，包含 cuDNN。要指定目标架构，可在命令末尾加上 --platform linux/amd64 或 --platform linux/arm64。",cudaPull],
 ["从本地镜像创建项目","将镜像复制到架构匹配的 Linux 主机。-r 也支持 rootfs 目录和归档。已有项目复用原系统盘，切换镜像请新建目录。","sudo sandbox ./offline -r ./"+cudaTar+" -- /bin/sh"],
 ["HTTP 代理与系统 PAC","请把示例端口改成实际的 HTTP 代理端口。Mac 未设置显式代理时会读取系统代理和 PAC。PAC 脚本地址不能直接用作 https_proxy。","https_proxy=http://127.0.0.1:7890 "+cudaPull+"\n\n# macOS 查看系统代理\nscutil --proxy"],
 ["导出 rootfs","把下载的镜像归档转换为根文件系统。","sandbox convert-docker-image-roots ./"+cudaTar+" -o rootfs.tar"]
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
 ["升级已有 Linux 项目","请按系统架构下载并校验新版程序，替换原来的 sandbox。新开终端进入原项目即可，无需重新指定镜像。重启本地 Agent 客户端以加载项目配置。远程服务请在任务结束后重启 -mcp-port，使用新输出的命令重连。","command -v sandbox\nsudo sandbox ./demo -- printenv SANDBOX_PROFILE"],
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
 ["Antigravity CLI（agy）","agy",".agents/mcp_config.json","按提示审核工作区和服务，输入 /mcp 确认 sandbox 已连接。agy mcp list 可能只列出全局服务，请以项目会话为准。"]
]
const agySetup=["在本机准备 Antigravity CLI","请使用 agy 1.6 或更高版本。本例使用 1.6.4。首次使用时，另行运行 agy login 登录。","agy --version"]
export function local(client:number,linux:boolean){
 const [name,command,path,note]=clients[client]
 return [
 ...(command==="agy"?[agySetup]:[]),
 ["准备项目",(command==="agy"?"":"首次在宿主安装并登录 "+name+"。")+"首次运行以下命令初始化项目，再将源码放入 ./demo/files/，把编译器和 SDK 装在沙箱里。已有项目去掉 -r ubuntu:22.04，打开一次即可刷新配置。",(linux?"sudo ":"")+"sandbox ./demo -r ubuntu:22.04 -- /bin/true"],
 ["在宿主启动 "+name,"Sandbox 会为项目生成 "+path+(command==="agy"?" 和 .agents/rules/sandbox.md，指引 agy 用沙箱工具读写文件、运行 Git 和编译代码":"")+"。从包含 .sandbox/ 和 files/ 的项目根目录以普通用户启动客户端。","cd ./demo\n"+command],
 ["确认连接",note+" 项目配置自动调用 sandbox mcp .，通过标准输入输出通信，无需密钥。把下面的测试要求发给客户端。","只使用 sandbox MCP 的 exec 执行 pwd 和 uname -s，显示输出。连接失败就停止，不要用宿主终端代替。"],
 ["检查执行位置","默认结果应包含 /home/work 和 Linux。Claude Code 与 agy 的项目规则不会禁用所有宿主工具，请同时检查工具调用记录。", ""],
 ...(command==="agy"?[]:[["手动接入其他客户端","仅在没有自动配置时使用。在项目根目录执行 pwd 获取绝对路径，用它替换示例中的 /path/to/demo。客户端需要能在 PATH 中找到 sandbox。",'{"mcpServers":{"sandbox":{"command":"sandbox","args":["mcp","/path/to/demo"]}}}']])
 ]
}
const startRemote=["在远程主机启动","以下命令在 Linux 服务器运行。macOS 请使用下载中心的独立包并去掉 sudo，Homebrew 2026.12.20 尚不支持 -mcp-port。将 /data/demo 换成项目路径。已有直写项目只运行第二行。保持服务运行，并限制为仅可信客户端可访问。","sudo sandbox /data/demo -r ubuntu:24.04 -- /bin/true\nsudo sandbox /data/demo -mcp-port 8787"]
const remoteAddress=["指定监听与访问地址","多网卡主机使用 -mcp-host 选择监听 IP。存在地址映射时，用 -mcp-url 指定真实可达的外部 URL。下方地址仅作示例，请替换主机与端口，并确认转发关系。","sudo sandbox /data/demo -mcp-port 8787 -mcp-host 10.0.0.5 -mcp-url https://dev.example.com:9443/mcp"]
const endRemote=["结束和重连","退出本地客户端不会关闭服务器。服务端按 Ctrl+C 会结束这次 MCP 服务和对应任务，项目后台仍保留。默认自签名证书和密钥随服务重启更新，请用新打印的命令重连。使用自备证书时不会提供 /server.crt。",""]
const verifyRemote="只用 sandbox-cloud 的 exec 执行 pwd 和 uname -s，再用 list_files 列出 /home/work。连接失败就停止，不要在本机执行。"
const remoteCodex=[
 ["在本机连接 Codex","保持服务运行。从可信的服务端终端复制从左括号到右括号的整段命令，在本地 Bash 或 Zsh 中执行。它会用 --pinnedpubkey 校验公钥，下载 /server.crt，再通过 CODEX_CA_CERTIFICATE 和 SANDBOX_MCP_API_KEY 为本次 Codex 加载 sandbox-cloud。不要删除指纹校验，也不要把密钥贴到网站、聊天或仓库中。",""],
 ["验证远程执行","在 Codex 中输入 /mcp，检查 sandbox-cloud。若同时启用了本地 sandbox，请在任务中指定远端服务。",verifyRemote]
]
const remoteClaude=[
 ["Claude Code 与其他 HTTP 客户端","在客户端信任服务端证书的前提下，使用 Streamable HTTP、以 /mcp 结尾的地址和 Bearer 请求头。下面是 Claude Code 配置片段，合并到已有设置中。先在本地环境设置本次密钥，替换示例域名。",JSON.stringify({mcpServers:{"sandbox-cloud":{type:"http",url:"https://dev.example.com:9443/mcp",headers:{Authorization:"Bearer ${SANDBOX_MCP_API_KEY}"}}}},null,2)],
 ["验证远程执行","在 Claude Code 中输入 /mcp，确认 sandbox-cloud 已连接，再发送下面的任务。",verifyRemote]
]
export const agyLegacy=[
 "只看到 Codex 命令？展开兼容方法",
 "当服务端是本站 macOS 构建 "+packages[0].rev+" 或只输出 Codex 命令的旧版 Linux 时，无需运行 Codex。把下方整段复制到本机 Bash 或 Zsh，回车后按提示逐项输入服务端本次输出的三个值。先填以 /mcp 结尾的 HTTPS 地址，再填 --pinnedpubkey 后的完整 sha256// 指纹，最后填 SANDBOX_MCP_API_KEY 的值。都去掉引号。仅当服务端明确使用本机已信任的自备证书时，指纹一项填 trust。请勿把密钥粘贴到网页、聊天或仓库。",
 `(
  set -e
  umask 077
  printf 'MCP URL (https://.../mcp) > '
  IFS= read -r url
  printf '公钥指纹 (sha256//...) 或 trust > '
  IFS= read -r pin
  printf 'API Key（不回显）> '
  IFS= read -rs token
  printf '\\n'
  url_re='^https://([a-zA-Z0-9._-]+|\\[[a-fA-F0-9:]+\\])(:[0-9]+)?/mcp$'
  pin_re='^sha256//[a-zA-Z0-9+/]{43}=$'
  key_re='^[a-zA-Z0-9_-]{43}$'
  [[ $url =~ $url_re && $token =~ $key_re ]] || {
    echo '请核对地址和密钥，去掉引号。' >&2
    exit 1
  }
  d=$(mktemp -d "\${TMPDIR:-/tmp}/sandbox-agy.XXXXXXXX") || exit $?
  [[ $d = /* ]] || d="$PWD/$d"
  trap 'rm -f "$d/.agents/mcp_config.json" "$d/server.crt"; rmdir "$d/.agents" "$d" 2>/dev/null || :' EXIT
  trap 'exit 129' HUP
  trap 'exit 130' INT
  trap 'exit 143' TERM
  if [[ $pin != trust ]]; then
    [[ $pin =~ $pin_re ]] || { echo '请核对公钥指纹。' >&2; exit 1; }
    curl -q -fkSs --pinnedpubkey "$pin" "\${url%/mcp}/server.crt" \\
      -o "$d/server.crt" || exit $?
    export AGY_CA_CERT="$d/server.crt"
  fi
  mkdir "$d/.agents" || exit $?
  cat > "$d/.agents/mcp_config.json" <<SANDBOX_MCP || exit $?
{
  "mcpServers": {
    "sandbox-cloud": {
      "serverUrl": "$url",
      "headers": { "Authorization": "Bearer $token" },
      "timeoutSeconds": 3660
    }
  }
}
SANDBOX_MCP
  unset token
  cd -- "$d" || exit $?
  agy --no-server || exit $?
)`
]
const remoteAgy=[
 ["在本机执行 agy 连接命令","Linux 服务端 "+packages[1].rev+" 会先打印 Codex，再打印 Antigravity CLI。只把第二段完整复制到本机 Bash 或 Zsh，保留首尾括号、JSON、结束行 SANDBOX_MCP 和 agy --no-server。本机可以是 Mac 或 Linux。两段含同一密钥，请保护终端和命令历史。",""],
 agyLegacy,
 ["确认连到了云端项目","在 agy 中按提示审核工作区和服务，输入 /mcp 确认 sandbox-cloud 已连接，再发送下面的任务。默认应看到 /home/work 和 Linux。用 sandbox-cloud 写入 /home/work 会直接修改示例服务器的 /data/demo/files/。agy 自带的本地工具仍可访问本机，请检查每次调用的服务名。",verifyRemote],
 ["本次连接用了哪些配置？","agy --no-server 启动独立会话。命令在本地临时工作区的 .agents/mcp_config.json 中写入 serverUrl、Bearer 请求头和超时。默认通过 curl --pinnedpubkey 校验公钥，再用 AGY_CA_CERT 加载临时证书。原项目的 sandbox 和全局 MCP 配置保持不变。",""],
 ["退出 agy 后密钥还有效吗？","正常退出会清理本地临时配置和证书。只要服务端的 -mcp-port 进程还在运行，同一密钥仍可用于重连。若密钥泄露或本地被强制终止，请先停止该服务，再检查并清理本次遗留的 sandbox-agy.* 临时目录。",""]
]
export function remote(client:number){
 const command=clients[client][1]
 const instructions=command==="agy"?remoteAgy:command==="claude"?remoteClaude:remoteCodex
 return [...(command==="agy"?[agySetup]:[]),startRemote,...instructions,remoteAddress,endRemote]
}
export const help=[
 ["agy 找不到 sandbox 或 sandbox-cloud","本地请从包含 .agents/mcp_config.json 的项目根目录启动 agy。远程请使用本次完整命令，单独运行 agy --no-server 不会加载临时配置。用会话内的 /mcp 检查连接。若提示不支持 --no-server，请检查 agy --version 并升级到 1.6 或更高版本。",""],
 ["远程 agy 提示 401 或证书错误","确认地址、密钥、公钥指纹来自同一次服务启动。服务重启后请重新复制命令，保留 --pinnedpubkey 校验。使用自备证书时，请检查本机是否信任签发机构。",""],
 ["MCP 能否使用 -priv？","仅 Linux 远程 MCP 支持。服务端启动时加 -priv，命令和子进程沿用宿主服务的资源配额。仅限可信客户端，持有密钥即可用宿主机 root 权限执行命令。请把示例 IP 换成服务器内网地址并限制访问来源。重启服务时省略 -priv 即可恢复普通模式。","sudo sandbox ./demo -mcp-port 8787 -priv -mcp-host 10.0.0.5"],
 ["可用工具","list_files 与 search 用于浏览和搜索。read_file、view_image 用于读取。write_file 会替换整个文件，edit_file 按唯一匹配编辑。exec 在沙箱内执行命令，默认目录为 /home/work。",""],
 ["环境变量没有保留","每次 exec 都是新的非交互 Shell。把加载 SDK 和构建放在同一次调用里。示例适用于已安装对应 ESP-IDF 的环境。","bash -lc 'source /opt/esp/idf/export.sh && idf.py build'"],
 ["Linux 本地 MCP 无法连接","在启动客户端的同一终端更新 sudo 授权，再以普通用户重新启动客户端。项目必须已初始化。","sudo -v"],
 ["迁移后找不到项目","用新路径正常打开一次以刷新项目配置，再从新项目根目录重启客户端。Linux 在第一条命令前加 sudo。","sandbox ./new-project -- /bin/true\ncd ./new-project"],
 ["证书或密钥失效","先确认 /mcp 的主机名、端口、证书与本次服务一致。默认模式下服务重启后需要重新复制连接命令。空闲一小时后会话失效，重新连接即可。",""],
 ["并发编辑冲突","遇到 file changed since read 时，先重新读取文件再编辑。默认直写模式会立即同步到项目 files/。如有待审核的 COW 改动，请先检查差异，处理后再连接。",""]
]
