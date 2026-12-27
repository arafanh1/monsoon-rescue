import { createServer } from 'node:http'
import { createReadStream, statSync } from 'node:fs'
import { resolve, extname, sep } from 'node:path'
const root = resolve('dist')
const mime={'.mp4':'video/mp4','.bin':'application/octet-stream','.html':'text/html','.js':'text/javascript','.css':'text/css','.webp':'image/webp','.svg':'image/svg+xml','.mp3':'audio/mpeg','.m4a':'audio/mp4','.woff2':'font/woff2'}
const origin='http://127.0.0.1:4388/'
const server = createServer((request, response) => {
  try {
    const relative=decodeURIComponent(new URL(request.url,origin).pathname.slice(1))||'index.html'
    const file=resolve(root,relative)
    if(!file.startsWith(root+sep)) throw Error('invalid')
    const meta=statSync(file)
    if(!meta.isFile()) throw Error('invalid')
    const size=meta.size, range=request.headers.range?.match(/^bytes=(\d+)-(\d*)$/)
    const start=range ? +range[1] : 0, end=range?.[2] ? Math.min(size-1,+range[2]) : size-1
    if(start>end){response.writeHead(416); response.end();return}
    response.writeHead(range?206:200,{'Content-Type':mime[extname(file)]||'application/octet-stream','Accept-Ranges':'bytes','Content-Length':end-start+1,...range?{'Content-Range':'bytes '+start+'-'+end+'/'+size}:{}})
    const stream=createReadStream(file,{start,end})
    response.on('close',()=>stream.destroy())
    stream.on('error',()=>response.destroy())
    stream.pipe(response)
  } catch { response.writeHead(404); response.end() }
})
await new Promise((resolve,reject)=>server.on('error',reject).listen(4388,'127.0.0.1',resolve))
console.log(origin)
