// Servidor estático (4176: página + dist/) y servidor falso de /v1/audio/speech (4177).
import { Buffer } from 'node:buffer';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { dirname, join, extname } from 'node:path';
import { fileURLToPath, URL } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '../..');

/** PCM 16-bit LE mono a 48 kHz. */
function pcm(n = 12000) {
  const buf = Buffer.alloc(n * 2);
  for (let i = 0; i < n; i++) {
    buf.writeInt16LE(Math.round(Math.sin((2 * Math.PI * 440 * i) / 48000) * 8000), i * 2);
  }
  return buf;
}

const cors = {
  'access-control-allow-origin': '*',
  'access-control-allow-methods': 'GET, HEAD, POST, OPTIONS',
  'access-control-allow-headers': 'content-type, authorization',
};

let speechRequests = 0;
createServer((req, res) => {
  const { pathname } = new URL(req.url, 'http://x');
  const handoff = pathname === '/handoff/v1/audio/speech';
  if (req.method === 'OPTIONS') return res.writeHead(204, cors).end();
  if ((handoff || pathname === '/v1/audio/speech') && req.method === 'POST') {
    speechRequests++;
    req.resume();
    return req.on('end', () =>
      res
        .writeHead(200, { ...cors, 'content-type': 'audio/pcm' })
        .end(pcm(handoff ? 96000 : 12000)),
    );
  }
  if (pathname === '/__count') return res.writeHead(200, cors).end(String(speechRequests));
  res.writeHead(200, cors).end('ok'); // sondeo HEAD/GET de la raíz
}).listen(4177);

const types = { '.html': 'text/html', '.js': 'text/javascript' };
const strictCsp =
  "script-src 'self' 'wasm-unsafe-eval'; worker-src 'self'; connect-src 'self' http://localhost:4177";
createServer(async (req, res) => {
  const p = new URL(req.url, 'http://x').pathname;
  const strict = p === '/strict-csp';
  if (p === '/dist/playbackProcessor.js' && req.headers.cookie === 'block-worklet=1') {
    return res.writeHead(503).end();
  }
  const file = p.startsWith('/dist/')
    ? join(root, p)
    : join(here, p === '/' || strict ? 'page.html' : p);
  try {
    const contents = await readFile(file);
    res
      .writeHead(200, {
        'content-type': types[extname(file)] ?? 'application/octet-stream',
        ...(strict ? { 'content-security-policy': strictCsp } : {}),
      })
      .end(contents);
  } catch {
    res.writeHead(404).end();
  }
}).listen(4176);
