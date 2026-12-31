/** Serve exactly one local HTML file, with no directory listing or upload route. */
import { createServer } from 'node:http'
import { createReadStream, statSync } from 'node:fs'
import { resolve, extname } from 'node:path'
const file = resolve(process.argv[2] || 'dist/index.html')
const port = Number(process.argv[3] || 4177)
if (extname(file) !== '.html' || !statSync(file).isFile()) throw Error('需要指定本机 HTML 文件')
const host = '127.0.0.1'
createServer((req, res) => {
  if (req.headers.host !== host + ':' + port || req.url !== '/' || !['HEAD', 'GET'].includes(req.method)) {
    res.writeHead(404)
    return res.end()
  }
  res.writeHead(200, {
    'Content-Type': 'text/html;charset=UTF-8',
    'Cache-Control': 'no-store',
    'Referrer-Policy': 'no-referrer',
    'X-Frame-Options': 'DENY',
    'X-Content-Type-Options': 'nosniff',
  })
  if (req.method === 'HEAD') return res.end()
  const stream = createReadStream(file)
  stream.on('error', () => res.destroy())
  stream.pipe(res)
}).listen(port, host, () => console.log('Local preview at http://' + host + ':' + port + '/'))
