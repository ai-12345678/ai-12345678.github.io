// Run npm install && npm run build in sandbox/src after changing the UI or archives.
// Pages serves the prebuilt static files and needs no JS build step.
import {build} from 'esbuild'
import {createHash} from 'node:crypto'
import {readFileSync as read,writeFileSync as write} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {createRequire} from 'node:module'
process.chdir(fileURLToPath(new URL('.',import.meta.url)))
const hash=bytes=>createHash('sha256').update(bytes).digest('hex')
const packs=JSON.parse(read('packages.json','utf8'))
for(const pack of packs){
  const buffer=read('../downloads/'+pack.file)
  if(hash(buffer)!==pack.sha) throw new Error('SHA-256 mismatch: '+pack.file)
  pack.mb=Math.round(buffer.length/10000)/100
}
write('packages.json',JSON.stringify(packs,null,2)+'\n')
write('../downloads/SHA256SUMS.txt',packs.map(p=>p.sha+'  '+p.file+'\n').join(''))
const compile=(contents,config)=>build({
  stdin:{contents,resolveDir:process.cwd(),loader:'tsx'},
  bundle:true,write:false,jsx:'automatic',define:{'process.env.NODE_ENV':'"production"'},
  ...config
}).then(out=>out.outputFiles[0].text)
const app=await compile('import Page from "./page"; import {hydrateRoot} from "react-dom/client"; hydrateRoot(document.getElementById("app"),<Page/>);',
  {platform:'browser',target:'es2020',minify:true,legalComments:'eof'})
write('../app.js',app)
const render=await compile('import Page from "./page"; import {renderToString} from "react-dom/server"; module.exports=renderToString(<Page/>);',
  {platform:'node',format:'cjs',packages:'external'})
const page={exports:null}
new Function('require','module',render)(createRequire(import.meta.url),page)
const style=hash(read('../style.css')).slice(0,12)
write('../index.html',`<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="theme-color" content="#ffffff">
<title>Sandbox · 下载与使用文档</title>
<meta name="description" content="下载适用于 macOS ARM64、Linux AMD64 和 ARM64 的 Sandbox，查看 Homebrew 安装、命令行用法与本地和远程 MCP 接入指南。">
<link rel="icon" href="./favicon.svg?v=blue">
<link rel="stylesheet" href="./style.css?v=${style}">
<script defer src="./app.js?v=${hash(app).slice(0,12)}"></script>
</head>
<body>
<div id="app">${page.exports}</div>
</body>
</html>
`)
