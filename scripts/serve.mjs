// Zero-dependency static server for dist/ with clean-URL routing.
//   npm run serve            -> http://localhost:4321
//   PORT=8080 npm run serve
//   VARIANT=aurora npm run serve  -> serves dist-aurora/ on http://localhost:4322 (each variant has its own port)
import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getVariant } from './variants/index.mjs';

const VARIANT = getVariant();
const DIST = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', VARIANT.dist);
const PORT = Number(process.env.PORT || VARIANT.port || 4321);
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
  '.gif': 'image/gif', '.webp': 'image/webp', '.avif': 'image/avif', '.ico': 'image/x-icon', '.woff': 'font/woff',
  '.woff2': 'font/woff2', '.ttf': 'font/ttf', '.eot': 'application/vnd.ms-fontobject', '.mp4': 'video/mp4', '.webm': 'video/webm',
  '.pdf': 'application/pdf', '.txt': 'text/plain; charset=utf-8', '.xml': 'application/xml',
};

async function resolveFile(urlPath) {
  const clean = path.normalize(decodeURIComponent(urlPath)).replace(/^(\.\.[/\\])+/, '');
  let file = path.join(DIST, clean);
  if (!file.startsWith(DIST)) return null;
  try {
    const st = await fs.stat(file);
    if (st.isDirectory()) file = path.join(file, 'index.html');
    await fs.access(file);
    return file;
  } catch {
    if (!path.extname(file)) {
      try { await fs.access(path.join(file, 'index.html')); return { redirect: urlPath + '/' }; } catch {}
    }
    return null;
  }
}

http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  const hit = await resolveFile(url.pathname);
  if (hit && hit.redirect) { res.writeHead(301, { location: hit.redirect + url.search }); return res.end(); }
  const file = hit || path.join(DIST, '404.html');
  try {
    const body = await fs.readFile(file);
    const headers = { 'content-type': TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream', 'cache-control': 'no-cache', 'accept-ranges': 'bytes' };
    // byte ranges, as production hosts serve them: browsers stream <video> in ranges and stall without them
    const range = hit && /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '');
    if (range && (range[1] || range[2])) {
      const size = body.length;
      let start = range[1] ? +range[1] : Math.max(0, size - +range[2]);
      const end = range[1] && range[2] ? Math.min(+range[2], size - 1) : size - 1;
      if (start >= size || start > end) { res.writeHead(416, { 'content-range': `bytes */${size}` }); return res.end(); }
      res.writeHead(206, { ...headers, 'content-range': `bytes ${start}-${end}/${size}`, 'content-length': end - start + 1 });
      return res.end(body.subarray(start, end + 1));
    }
    res.writeHead(hit ? 200 : 404, headers);
    res.end(body);
  } catch {
    res.writeHead(404, { 'content-type': 'text/plain' }); res.end('Not found');
  }
}).listen(PORT, () => console.log(`Serving ${VARIANT.dist}/ (${VARIANT.name}) on http://localhost:${PORT}`));
