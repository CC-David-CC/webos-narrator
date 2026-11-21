import { createServer } from 'node:http';
import { stat } from 'node:fs/promises';
import { createReadStream } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
const root = fileURLToPath(new URL('../', import.meta.url));
const port = Number(process.env.PORT || 8080);
const types = { '.html':'text/html; charset=utf-8','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.webmanifest':'application/manifest+json','.svg':'image/svg+xml','.png':'image/png','.wasm':'application/wasm','.json':'application/json','.txt':'text/plain' };
const server = createServer(async (req,res) => {
  try {
    if (!['HEAD','GET'].includes(req.method)) { res.writeHead(405).end(); return; }
    const pathname = decodeURIComponent(new URL(req.url,'http://localhost').pathname);
    const name = pathname === '/' ? 'index.html' : pathname.slice(1);
    const file = path.resolve(root,name);
    if (!file.startsWith(root) || name.split('/').some(x=>!x || x.startsWith('.'))) {res.writeHead(404).end(); return;}
    const info = await stat(file);
    if (!info.isFile()) {res.writeHead(404).end(); return;}
    res.writeHead(200,{ 'Content-Type':types[path.extname(file)] || 'application/octet-stream',
      'Content-Length':info.size, 'Cache-Control':'no-cache','X-Content-Type-Options':'nosniff' });
    if (req.method === 'HEAD') res.end();
    else createReadStream(file).on('error',()=>res.destroy()).pipe(res);
  } catch { res.writeHead(404).end(); }
});
server.listen(port,'127.0.0.1',()=>console.log('Narrator at http://127.0.0.1:'+server.address().port+'/'));
