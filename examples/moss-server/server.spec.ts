import { spawn, type ChildProcess } from 'node:child_process';
import { once } from 'node:events';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';

async function stopReferenceServer(child: ChildProcess) {
  if (child.exitCode !== null || child.signalCode !== null) return;
  const closed = once(child, 'close');
  child.kill();
  await closed;
}

async function startReferenceServer(env: NodeJS.ProcessEnv) {
  const port = 18000 + Math.floor(Math.random() * 1000);
  const base = `http://127.0.0.1:${port}`;
  const child = spawn(process.execPath, [join(__dirname, 'server.mjs')], {
    env: {
      ...process.env,
      HOST: '127.0.0.1',
      PORT: String(port),
      ALLOWED_ORIGINS: 'https://blog.example',
      ...env,
    },
    stdio: ['ignore', 'pipe', 'inherit'],
  });
  await new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => {
      child.kill();
      reject(new Error('El servidor de referencia no arrancó en 3 s'));
    }, 3000);
    const fail = (error: Error) => {
      clearTimeout(timer);
      reject(error);
    };
    child.once('error', fail);
    child.once('exit', (code) => fail(new Error(`servidor salió con ${code}`)));
    child.stdout?.once('data', () => {
      clearTimeout(timer);
      resolve();
    });
  });
  return { base, child };
}

describe('examples/moss-server', () => {
  let child: ChildProcess;
  let base: string;

  beforeAll(async () => {
    ({ base, child } = await startReferenceServer({ BACKEND: 'tone', VOICES: 'default,ana' }));
  });
  afterAll(async () => {
    if (child) await stopReferenceServer(child);
  });

  const post = (body: unknown, origin = 'https://blog.example') =>
    fetch(`${base}/v1/audio/speech`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin },
      body: JSON.stringify(body),
    });

  it('devuelve PCM 16-bit con CORS para el origen permitido', async () => {
    const res = await post({
      model: 'moss-tts-nano',
      input: 'Hola mundo',
      voice: 'ana',
      response_format: 'pcm',
    });
    expect(res.status).toBe(200);
    expect(res.headers.get('access-control-allow-origin')).toBe('https://blog.example');
    expect(res.headers.get('access-control-allow-credentials')).toBeNull();
    expect(res.headers.get('content-type')).toBe('audio/pcm');
    const bytes = (await res.arrayBuffer()).byteLength;
    expect(bytes).toBeGreaterThan(0);
    expect(bytes % 2).toBe(0);
  });

  it('rechaza orígenes no permitidos sin generar audio', async () => {
    const res = await post({ input: 'Hola' }, 'https://otro.example');
    expect(res.status).toBe(403);
    expect(res.headers.get('access-control-allow-origin')).toBeNull();
  });

  it('responde al preflight y al sondeo de la raíz', async () => {
    const pre = await fetch(`${base}/v1/audio/speech`, {
      method: 'OPTIONS',
      headers: { origin: 'https://blog.example', 'access-control-request-method': 'POST' },
    });
    expect(pre.status).toBe(204);
    expect(pre.headers.get('access-control-allow-headers')).toContain('content-type');
    expect((await fetch(base, { method: 'HEAD' })).status).toBe(200);
  });

  it('publica las voces configuradas para el selector del componente', async () => {
    const res = await fetch(`${base}/v1/audio/voices`, {
      headers: { origin: 'https://blog.example' },
    });
    expect(res.status).toBe(200);
    expect(res.headers.get('access-control-allow-origin')).toBe('https://blog.example');
    expect(await res.json()).toEqual({
      voices: [
        { id: 'default', name: 'default' },
        { id: 'ana', name: 'ana' },
      ],
    });
  });

  it('valida la entrada', async () => {
    expect((await post({})).status).toBe(400);
    expect((await post({ input: 'x', voice: 'nadie' })).status).toBe(400);
    expect((await post({ input: 'x', response_format: 'mp3' })).status).toBe(400);
    expect((await post({ input: 'x'.repeat(5000) })).status).toBe(413);
  });
});

it('reenvía al upstream los nombres exactos de los IDs descubiertos', async () => {
  const receivedVoices: string[] = [];
  const upstream = createServer(async (req, res) => {
    const chunks: Buffer[] = [];
    for await (const chunk of req) chunks.push(chunk);
    receivedVoices.push(JSON.parse(Buffer.concat(chunks).toString('utf8')).voice);
    res.writeHead(200, { 'content-type': 'audio/pcm' }).end(Buffer.alloc(2));
  });
  upstream.listen(0, '127.0.0.1');
  await once(upstream, 'listening');

  let child: ChildProcess | undefined;
  try {
    const { port } = upstream.address() as AddressInfo;
    const reference = await startReferenceServer({
      BACKEND: 'upstream',
      UPSTREAM_URL: `http://127.0.0.1:${port}`,
      UPSTREAM_API_KEY: '',
      VOICES: 'nathan:Nathan, voice-two:Voice Two, default',
    });
    child = reference.child;
    const signal = AbortSignal.timeout(3000);
    const discovery = await fetch(`${reference.base}/v1/audio/voices`, { signal });
    expect(discovery.status).toBe(200);
    const { voices } = await discovery.json();
    expect(voices).toEqual([
      { id: 'nathan', name: 'Nathan' },
      { id: 'voice-two', name: 'Voice Two' },
      { id: 'default', name: 'default' },
    ]);

    const synthesize = (voice: string) =>
      fetch(`${reference.base}/v1/audio/speech`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ input: 'Hola', voice }),
        signal,
      });
    for (const { id } of voices) {
      const response = await synthesize(id);
      expect(response.status).toBe(200);
      expect((await response.arrayBuffer()).byteLength).toBe(2);
    }
    const unknown = await synthesize('Nathan');
    expect(unknown.status).toBe(400);
    expect(await unknown.json()).toEqual({ error: { message: 'Voz desconocida: Nathan' } });
    expect(receivedVoices).toEqual(['Nathan', 'Voice Two', 'default']);
  } finally {
    const closed = once(upstream, 'close');
    upstream.close();
    upstream.closeAllConnections();
    if (child) await stopReferenceServer(child);
    await closed;
  }
}, 10000);
