"use client"
import {useEffect,useRef,useState} from "react"
import {Download,BookOpen,ChevronDown,Copy,Check,Search,Menu,X,Terminal,GitCommitHorizontal,FileCheck2,ChevronRight,Fingerprint,Command,Plug,Monitor,Cloud,LifeBuoy,Package,FileText,ExternalLink} from "lucide-react"
import packs from "./packages.json"
import {npmURL,registryVersion,npmVersion,npmSteps,chips,systems,descriptors,labels,quick,sum,topics,faqs,clients,local,remote,agyLegacy,help} from "./guide"
import {Platform} from "./platform"
const nav=[["download","下载中心"],["docs","使用文档"],["mcp","MCP 接入"],["faq","常见问题"]]
const tap="https://github.com/ai-12345678/homebrew-tap#sandbox"
const locationOf=(i:number)=>"./downloads/"+packs[i].file
function Tabs({items,active,set}:{items:string[],active:number,set:(n:number)=>void}){
 return <div className="tabs">{items.map((x,i)=><button key={x} aria-pressed={active===i} className={active===i?"on":""} onClick={()=>set(i)}>{x}</button>)}</div>
}
function CopyBtn({value,label=""}:{value:string,label?:string}){
 const [ok,set]=useState(false)
 return <button className="copy" type="button" aria-label={label||"复制命令"} title={ok?"已复制":"复制"} onClick={async()=>{try{await navigator.clipboard.writeText(value);set(true);setTimeout(()=>set(false),1700)}catch{window.prompt("请手动复制",value)}}}>{ok?<Check size={17} color="#5adeba"/>:<Copy size={16}/>}{ok&&label?"已复制":label}</button>
}
function Code({value}:{value:string}){return <div className="code"><pre><code>{value}</code></pre><CopyBtn value={value}/></div>}
function Steps({blocks,fold}:{blocks:string[][],fold?:string[]}){
 return <div className="steps">{blocks.map(block=>{
 const [h,p,c]=block
 const body=<><p>{p}</p>{c&&<Code value={c}/>}</>
 return block===fold?<details key={h} className="alternative"><summary>{h}<ChevronDown size={18}/></summary>{body}</details>:<section className="step" key={h}><h3>{h}</h3>{body}</section>
 })}</div>
}
function Offline(){
 function download(){
 const block=([title,text,cmd]:string[])=>"### "+title+"\n\n"+text+"\n\n"+(cmd?"~~~\n"+cmd+"\n~~~\n\n":"")
 const body="# Sandbox 使用手册\n\n"+packs.map((p,i)=>labels[i]+" · "+p.file+" · SHA-256 "+p.sha).join("\n\n")+"\n\n## npm 与 npx\n\n"+npmSteps.map(block).join("")+[3,0,1,2].map(i=>"## "+(labels[i]||"Homebrew")+" 安装\n\n"+quick(i).map(b=>block([b.title,b.text,b.code])).join("")).join("")+"\n以下项目操作以已加入 PATH 的 sandbox 为例，Linux 项目命令按需加 sudo。\n\n"+topics.slice(1).filter(t=>t.id!=="mcp").map(t=>"## "+t.title+"\n\n"+t.intro+"\n\n"+t.blocks.map(block).join("")).join("")+clients.map((c,i)=>"## MCP · "+c[0]+"（macOS 示例，Linux 在初始化命令前加 sudo）\n\n"+local(i,false).map(block).join("")).join("")+clients.map((c,i)=>"## 远程 MCP · "+c[0]+"\n\n"+remote(i).map(block).join("")).join("")+"## MCP 排查\n\n"+help.map(block).join("")+"## 常见问题\n\n"+faqs.map(block).join("")
 const a=document.createElement("a");a.href=URL.createObjectURL(new Blob([body],{type:"text/markdown;charset=utf-8"}));a.download="Sandbox-Guide.md";a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)
 }
 return <button className="sub" onClick={download}><FileText size={16}/>下载离线文档</button>
}
function Install({initial=3}:{initial?:number}){
 const [pkg,setPkg]=useState(initial)
 const [mode,setMode]=useState(0)
 const linux=pkg===1||pkg===2
 const tabs=<Tabs items={["Homebrew","npm / npx",...labels]} active={pkg>=3?pkg-3:pkg+2} set={n=>{setPkg(n<2?n+3:n-2);setMode(0)}}/>
 if(pkg===4)return <>{tabs}<div className="packageLine"><Package size={17}/><a href="https://www.npmjs.com/package/@ai-12345678/sandbox" target="_blank" rel="noreferrer">npm · {registryVersion}<ExternalLink size={13}/></a>官网直装 · {npmVersion}<a href={npmURL} download><Download size={14}/>下载 .tgz</a><a href={npmURL+".sha256"} download>SHA-256</a></div>
 <Steps blocks={npmSteps}/><a className="sub" href="#docs/priv">Linux 特权模式 -priv<ChevronRight size={16}/></a></>
 return <>{tabs}
 <div className="packageLine">{pkg===3?<><Package size={17}/>Apple Silicon · Tap 2026.12.20<a href={tap} target="_blank" rel="noreferrer">查看配方<ExternalLink size={13}/></a></>:<><Package size={17}/>{packs[pkg].file}<a href={locationOf(pkg)} download><Download size={14}/>下载</a></>}</div>
 {linux&&<div className="installmode"><Tabs items={["普通模式","特权模式 -priv"]} active={mode} set={setMode}/><a href="#docs/priv" className="sub">查看 -priv 示例<ChevronRight size={15}/></a></div>}
 <Steps blocks={quick(pkg,linux&&mode===1).map(b=>[b.title,b.text,b.code])}/>
 <h3>后续使用</h3><p>压缩包解压后可直接运行 ./sandbox。要使用文档中的 sandbox 命令，请将已校验的程序安装到 PATH 里的可信目录。Homebrew 用户跳过此步。</p>
 {pkg!==3&&<Code value={pkg===0?'mkdir -p "$HOME/.local/bin"\ninstall -m 755 ./sandbox "$HOME/.local/bin/sandbox"\nexport PATH="$HOME/.local/bin:$PATH"':'sudo install -m 755 ./sandbox /usr/local/bin/sandbox'}/>}</>
}
export default function Page(){
 const [hash,setHash]=useState("download"),[menu,setMenu]=useState(""),[modal,setModal]=useState(""),[q,setQ]=useState("")
 const [npmMode,setNpmMode]=useState(0)
 const [os,setOS]=useState(0)
 const dialog=useRef<HTMLDialogElement>(null)
 const [section,key,extra]=hash.split("/")
 const page=nav.some(([k])=>k===section)?section:"download"
 const topic=topics.find(t=>t.id===key)||topics[0]
 function close(){setModal("");setMenu("")}
 function search(){setQ("");setModal("search");setMenu("")}
 useEffect(()=>{
 function sync(){setHash(window.location.hash.slice(1)||"download");close();window.scrollTo(0,0)}
 function keyboard(e:KeyboardEvent){if(e.key==="Escape")close();if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==="k"){e.preventDefault();search()}}
 function outside(e:MouseEvent){if(!(e.target as Element).closest(".relative"))setMenu("")}
 sync();window.addEventListener("hashchange",sync);document.addEventListener("keydown",keyboard);document.addEventListener("click",outside)
 return ()=>{window.removeEventListener("hashchange",sync);document.removeEventListener("keydown",keyboard);document.removeEventListener("click",outside)}
 },[])
 useEffect(()=>{if(modal){dialog.current?.showModal();dialog.current?.querySelector("input")?.focus()}else dialog.current?.close()},[modal])
 const mcpLinks=[["local","本地接入"],["cloud","远程 HTTPS"],["trouble","工具与排查"]]
 const mcp=key==="cloud"?1:key==="trouble"?2:0
 const client=Math.max(0,clients.findIndex(c=>c[1]===extra))
 const agy=clients[client][1]==="agy"
 const clientPath=client?"/"+clients[client][1]:""
 function setClient(i:number){window.location.hash="mcp/"+mcpLinks[mcp][0]+"/"+clients[i][1]}
 const results=[
 ["npm / npx 安装","docs/start/npm",JSON.stringify(npmSteps)],
 ...topics.filter(t=>t.id!=="mcp").map(t=>[t.title,"docs/"+t.id,t.intro+JSON.stringify(t.blocks)]),
 ...clients.flatMap(([name,cmd],i)=>[
  ["MCP · "+name+" 本地接入","mcp/local/"+cmd,JSON.stringify(local(i,true))],
  ["MCP · "+name+" 远程 HTTPS","mcp/cloud/"+cmd,JSON.stringify(remote(i))]
 ]),
 ["MCP · 工具与排查","mcp/trouble",JSON.stringify(help)],
 ...faqs.map(([n,a],i)=>[n,"faq/"+i,a])]
 function pop(){
 const i=Number(modal),p=packs[i]
 return <dialog ref={dialog} onCancel={close} onClick={e=>{if(e.target===e.currentTarget)close()}}><div className="popup">
 <div className="row"><h2>{modal==="search"?"搜索文档":modal==="arch"?"选择系统架构":"SHA-256 校验"}</h2><button className="icon" onClick={close} aria-label="关闭"><X size={20}/></button></div>
 {modal==="search"?<><input placeholder="搜索命令、MCP、挂载、代理…" value={q} onChange={e=>setQ(e.target.value)}/><div className="hits">{results.filter(r=>r.join(" ").toLowerCase().includes(q.trim().toLowerCase())).map(([n,url])=><a key={url} href={"#"+url} onClick={close}>{n}<ChevronRight size={16}/></a>)}<p>没有更多结果</p></div></>:modal==="arch"?<><p>在准备运行 Sandbox 的电脑上执行以下命令。</p><Code value="uname -s && uname -m"/><p>{faqs[0][1]}</p></>:p?<><p>{p.file}</p><Code value={p.sha}/><p>在压缩包所在目录运行以下命令，结果为 OK 后再解压。</p><Code value={sum(i)}/><a className="sub" href="./downloads/SHA256SUMS.txt" download><Download size={16}/>下载全部校验值</a></>:null}
 </div></dialog>
 }
 function links(){return nav.map(([id,name])=><a key={id} className={page===id?"active":""} href={"#"+id} onClick={close}>{name}</a>)}
 function home(){return <>
 <section className="hero"><div className="drawing" aria-hidden="true"/><div className="intro">
 <h1>Sandbox<span>_</span></h1>
 <p>为 AI Agent 和开发工具打造的轻量级 Linux 沙箱。<br/>一条命令创建独立环境，在 macOS 和 Linux 上运行。</p>
 <div className="actions"><div className="relative"><button className="btn primary" onClick={()=>setMenu(menu==="download"?"":"download")}><Download size={19}/>下载 Sandbox<ChevronDown size={17}/></button>
 {menu==="download"&&<div className="dropdown">{packs.map((p,i)=><a key={i} href={locationOf(i)} download onClick={close}><Platform p={p.os}/>{labels[i]}<Download size={16}/></a>)}<a href="#docs/start/npm"><Package size={18}/>npm / npx<ChevronRight size={16}/></a></div>}</div>
 <a className="btn" href="#docs/start"><BookOpen size={18}/>快速开始</a></div>
 </div></section>
 <div className="row"><h2>选择下载平台</h2><button className="sub" onClick={()=>setModal("arch")}><Terminal size={16}/>如何查看架构？</button></div>
 <div className="cards">{packs.map((p,i)=><section key={p.file} className="card">
 <div className="cardtop"><Platform p={p.os}/><div><h3>{systems[i]} <span>{i===0?"ARM64":chips[i]}</span></h3><div className="caption">{descriptors[i]}</div></div>
 <a className="download" aria-label={"下载 "+labels[i]} href={locationOf(i)} download title={p.file}><Download size={21}/></a></div>
 <div className="cardbottom"><GitCommitHorizontal size={16}/><code>{p.rev}</code><i/>{p.mb} MB<button onClick={()=>setModal(String(i))}>SHA-256<Fingerprint size={15}/></button></div>
 </section>)}</div>
 <div className="release-links"><strong>Linux {packs[1].rev}</strong><a href="#docs/shell">UTF-8、终端与 Agent 环境<ChevronRight size={15}/></a><a href="#mcp/cloud/agy">agy 云端接入<ChevronRight size={15}/></a></div>
 <div className="brew"><div className="row"><h2>通过 npm 安装</h2><a className="sub" href="#docs/start/npm">安装与卸载<ChevronRight size={16}/></a></div>
 <p>npm 当前版本为 {registryVersion}。如需上方的 Linux 构建，请使用<a className="sub" href="#docs/start/npm">官网直装包 {npmVersion}</a>。Mac 需另装 Microsandbox。</p>
 <Tabs items={["npm 全局安装","npx 临时运行"]} active={npmMode} set={setNpmMode}/>
 <Code value={npmSteps[npmMode][2].split("\n")[0]}/></div>
 <div className="brew"><div className="row"><h2>通过 Homebrew 安装</h2><a className="sub" href="#docs/start">完整安装步骤<ChevronRight size={16}/></a></div>
 <p>适用于 Apple Silicon Mac，自动安装 Microsandbox 依赖。Tap 版本为 2026.12.20。</p><Code value="brew install ai-12345678/tap/sandbox"/></div>
 <div className="guides">{[["使用文档","从启动项目到镜像拉取、挂载与迁移","docs"],["MCP 接入","连接 Codex、Claude Code 和 agy","mcp"],["常见问题","检查架构、依赖和运行环境","faq"]].map(([t,b,n],i)=>{const I=[BookOpen,Plug,LifeBuoy][i];return <a key={n} href={"#"+n}><I size={21}/><b>{t}</b><p>{b}</p></a>})}</div>
 </>}
 function docs(){return <div className="doclayout"><aside><h3>使用文档</h3>{topics.map(t=><a key={t.id} href={t.id==="mcp"?"#mcp":"#docs/"+t.id} className={t.id===topic.id?"current":""}>{t.title}</a>)}<Offline/></aside>
 <article><h1>{topic.title}</h1><p>{topic.intro}</p>
 {topic.id==="start"?<Install key={extra} initial={extra==="npm"?4:["0","1","2"].includes(extra)?Number(extra):3}/>:<>{topic.id!=="priv"&&topic.id!=="shell"&&<div className="tip">示例使用 PATH 中的 sandbox。Linux 项目操作需加 sudo，镜像下载与补全可用普通用户运行。{["project","resources"].includes(topic.id)&&<a href="#docs/priv">查看 Linux 特权模式示例<ChevronRight size={15}/></a>}</div>}<Steps blocks={topic.blocks}/></>}
 <div className="end"><a className="sub" href="#download"><Download size={16}/>下载中心</a><a className="sub" href="#mcp"><Plug size={16}/>MCP 接入</a></div></article></div>}
 function mcpPage(){return <article className="single"><h1>MCP 接入</h1><p>让 Agent 在宿主机运行，通过 MCP 在沙箱内读写文件、安装依赖、编译和测试。</p>
 <div className="modes">{mcpLinks.map(([id,n],i)=>{const I=[Monitor,Cloud,LifeBuoy][i];return <a key={id} href={"#mcp/"+id+(i===2?"":clientPath)} className={mcp===i?"chosen":""}><I size={19}/>{n}</a>})}</div>
 {mcp!==2&&<><div className="options"><Tabs items={clients.map(([name,cmd])=>cmd==="agy"?"agy":name)} active={client} set={setClient}/>{mcp===0&&<Tabs items={["macOS","Linux"]} active={os} set={setOS}/>}</div>
 {mcp===0?<div className="tip">本地用 stdio 连接项目的 sandbox 服务。请将 sandbox 加入 PATH，Linux 在同一终端初始化并启动客户端。<a href="#mcp/cloud/agy">用 agy 连接云端项目<ChevronRight size={15}/></a></div>:
 <div className="tip">{agy?"Antigravity CLI（agy）通过 HTTPS 直连 sandbox-cloud。本机只需 agy 和 curl，无需安装 Sandbox 或执行 agy mcp add。":"在服务器上运行 Sandbox，在本机启动客户端。请只从可信终端获取本次连接命令和密钥。"}</div>}
 {agy&&<div className="agy-links"><a href="https://antigravity.google/docs/getting-started/?tab=cli" target="_blank" rel="noreferrer">安装 Antigravity CLI<ExternalLink size={14}/></a><a href="https://antigravity.google/docs/mcp/?tab=cli" target="_blank" rel="noreferrer">官方 MCP 文档<ExternalLink size={14}/></a></div>}</>}
 <Steps blocks={mcp===0?local(client,os===1):mcp===1?remote(client):help} fold={agyLegacy}/>
 <div className="end"><Offline/><a className="sub" href="#docs">安装与使用文档<ChevronRight size={15}/></a></div></article>}
 function faq(){return <article className="single faq"><h1>常见问题</h1>{faqs.map(([t,a],i)=><details key={i+"-"+key} open={String(i)===key||(!key&&!i)}><summary>{t}<ChevronDown size={19}/></summary><p>{a}</p></details>)}<div className="end"><Offline/><a href="#mcp/trouble" className="sub">MCP 连接排查<ChevronRight size={16}/></a></div></article>}
 return <><header><div className="shell head"><a className="brand" href="#download"><img src="./favicon.svg?v=blue" alt=""/>Sandbox</a><nav>{links()}</nav>
 <div className="tools"><button className="search" onClick={search} aria-label="搜索文档"><Search size={17}/><span>搜索文档</span><kbd><Command size={12}/> K</kbd></button><a className="tap" href={tap} target="_blank" rel="noreferrer"><Package size={18}/>Homebrew Tap<ExternalLink size={14}/></a><div className="mobile relative"><button className="icon" aria-label="菜单" onClick={()=>setMenu(menu==="nav"?"":"nav")}><Menu/></button>{menu==="nav"&&<div className="dropdown">{links()}<a href={tap} target="_blank" rel="noreferrer">Homebrew Tap</a></div>}</div></div></div></header>
 <main className="shell">{page==="download"?home():page==="docs"?docs():page==="mcp"?mcpPage():faq()}</main>
 <footer className="shell"><a href="#download" className="brand"><img src="./favicon.svg?v=blue" alt=""/>Sandbox</a><a className="sub" href="./downloads/SHA256SUMS.txt" download><FileCheck2 size={16}/>SHA256SUMS</a><Offline/></footer>{pop()}</>
}
