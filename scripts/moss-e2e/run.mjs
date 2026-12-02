// Prueba de punta a punta de moss-server con los pesos reales de MOSS-TTS-Nano (CPU).
//
//   pnpm test:moss-real            (requiere `pnpm build`; lo hace el script de package.json)
//
// 1. Comprueba/descarga los pesos (spikes/t000-moss-browser/models, ignorado por git).
// 2. Arranca moss_upstream.py (modelo cargado) y el servidor de referencia con BACKEND=upstream.
// 3. Pide audio en español e inglés por /v1/audio/speech: valida formato, duración y RTF.
// 4. Abre examples/html en Chromium (Playwright) contra ese servidor: reproduce, avanza y resalta.
//    Con --performance mide 20 arranques y 10 min de narración en Chromium.
// Escribe temp/moss-e2e-report.json y sale con código 1 si algo falla (con el error exacto).
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { cpus, release, totalmem } from 'node:os';
import { dirname, join } from 'node:path';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import { createSpeechServer, loadConfig } from '../../examples/moss-server/server.mjs';
import { checkPerformance, continuityText, instrumentModule, startText } from './performance.mjs';
import { ensureWeights, revisions } from './weights.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '../..');
const spike = join(root, 'spikes/t000-moss-browser');
const models = join(spike, 'models');
const UP_PORT = 9100;
const SRV_PORT = 8100;
const PAGE_PORT = 4180;
const RATE = 48000;
const measure = process.argv.includes('--performance');
const report = {
  startedAt: new Date().toISOString(),
  environment: {
    platform: process.platform,
    release: release(),
    cpu: cpus()[0].model,
    logicalCores: cpus().length,
    memoryBytes: totalmem(),
    node: process.version,
    revisions,
  },
  requests: [],
  browser: null,
  failures: [],
};
let upstream;
const fail = (msg) => {
  report.failures.push(msg);
  console.error(`FALLO: ${msg}`);
};

function pythonBin() {
  const venv = join(
    spike,
    process.platform === 'win32' ? '.venv/Scripts/python.exe' : '.venv/bin/python',
  );
  return existsSync(venv) ? venv : 'python';
}

async function startUpstream(runtime) {
  const child = spawn(
    pythonBin(),
    [
      '-I',
      '-X',
      'utf8',
      join(here, 'moss_upstream.py'),
      '--models',
      models,
      '--runtime',
      runtime,
      '--port',
      String(UP_PORT),
    ],
    { stdio: ['ignore', 'pipe', 'pipe'] },
  );
  upstream = child;
  const lines = createInterface({ input: child.stdout });
  let err = '';
  child.stderr.on('data', (data) => {
    err = (err + data).slice(-3000);
  });
  try {
    const [line] = await Promise.race([
      once(lines, 'line', { signal: AbortSignal.timeout(90_000) }),
      once(child, 'close').then(([code]) => {
        throw new Error(`moss_upstream.py salió con ${code}: ${err}`);
      }),
    ]);
    report.environment.runtime = JSON.parse(line);
  } finally {
    lines.close();
  }
}

const PHRASES = [
  {
    lang: 'es',
    text: 'Escuchar un artículo mientras haces otra cosa es cada vez más común. Basta con pulsar un botón y la página empieza a leerse en voz alta.',
  },
  {
    lang: 'en',
    text: 'Listening to an article while you do something else is increasingly common. You just press a button and the page starts reading itself aloud.',
  },
];

async function checkSpeech(base) {
  for (const { lang, text } of PHRASES) {
    const t0 = performance.now();
    const res = await fetch(`${base}/v1/audio/speech`, {
      method: 'POST',
      signal: AbortSignal.timeout(30_000),
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        model: 'moss-tts-nano',
        input: text,
        voice: 'default',
        response_format: 'pcm',
      }),
    });
    const wall = (performance.now() - t0) / 1000;
    const entry = { lang, status: res.status, contentType: res.headers.get('content-type') };
    report.requests.push(entry);
    if (!res.ok) {
      fail(`[${lang}] HTTP ${res.status}: ${(await res.text()).slice(0, 300)}`);
      continue;
    }
    const pcm = Buffer.from(await res.arrayBuffer());
    const samples = pcm.length / 2;
    const seconds = samples / RATE;
    let peak = 0;
    for (let i = 0; i < samples; i++) peak = Math.max(peak, Math.abs(pcm.readInt16LE(i * 2)));
    Object.assign(entry, {
      bytes: pcm.length,
      audioSeconds: +seconds.toFixed(2),
      peak,
      wallSeconds: +wall.toFixed(2),
      rtf: +(wall / seconds).toFixed(2),
    });
    if (entry.contentType !== 'audio/pcm') fail(`[${lang}] content-type ${entry.contentType}`);
    if (pcm.length % 2 !== 0) fail(`[${lang}] longitud impar: no es PCM de 16 bits`);
    if (!(seconds > 0.5)) fail(`[${lang}] duración ${seconds.toFixed(2)} s`);
    if (peak < 500) fail(`[${lang}] audio casi en silencio (pico ${peak})`);
    console.log(
      `[${lang}] ${seconds.toFixed(2)} s de audio en ${wall.toFixed(2)} s → RTF ${entry.rtf}`,
    );
  }
}

function servePage() {
  const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript' };
  const baseUrl = `http://127.0.0.1:${SRV_PORT}`;
  const html = readFileSync(join(root, 'examples/html/index.html'), 'utf8')
    .replace('https://tts.example.com', baseUrl)
    .replace('<article-voice ', '<article-voice engine="moss-server" ')
    .replace(/https:\/\/cdn\.jsdelivr\.net\/npm\/article-voice@[^"]+/, '/dist/index.js');
  const sentences = continuityText.map((sentence) => `<p>${sentence}</p>`).join('');
  const performancePage = (article) =>
    `<!doctype html><html lang="es"><meta charset="utf-8">
    <article-voice engine="moss-server" fallback="none" server-url="${baseUrl}" rate="1" min-words="1"></article-voice>
    <article>${article}</article><script type="module" src="/dist/index.js"></script>`;
  const processor = measure
    ? instrumentModule(readFileSync(join(root, 'dist/playbackProcessor.js'), 'utf8'))
    : undefined;
  return listen(
    createServer((req, res) => {
      const p = new URL(req.url, 'http://x').pathname;
      if (p === '/') return res.writeHead(200, { 'content-type': types['.html'] }).end(html);
      if (measure && (p === '/start' || p === '/continuity')) {
        const article = p === '/start' ? `<p>${startText}</p>` : sentences.repeat(30);
        return res.writeHead(200, { 'content-type': types['.html'] }).end(performancePage(article));
      }
      if (processor && p === '/dist/playbackProcessor.js') {
        return res.writeHead(200, { 'content-type': types['.js'] }).end(processor);
      }
      if (/^\/dist\/[\w-]+\.js$/.test(p) && existsSync(join(root, p))) {
        return res
          .writeHead(200, { 'content-type': types['.js'] })
          .end(readFileSync(join(root, p)));
      }
      res.writeHead(404).end();
    }),
    PAGE_PORT,
  );
}

async function listen(server, port) {
  server.listen(port, '127.0.0.1');
  await once(server, 'listening');
  return server;
}

async function checkBrowser(base) {
  const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  report.environment.chromium = browser.version();
  try {
    if (measure) {
      await checkPerformance(browser, base, report);
      return;
    }
    const page = await browser.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
    await page.addInitScript(() => {
      const w = window;
      w.__events = [];
      w.__maxHighlight = 0;
      for (const t of ['statechange', 'segment', 'ended', 'fallback', 'error']) {
        document.addEventListener(`article-voice:${t}`, (e) =>
          w.__events.push({ type: t, detail: e.detail }),
        );
      }
      setInterval(() => {
        const h = CSS.highlights?.get('article-voice');
        w.__maxHighlight = Math.max(w.__maxHighlight, h ? h.size : 0);
      }, 100);
    });
    await page.goto(base);
    await page.waitForFunction(() => customElements.get('article-voice') !== undefined);
    const root = page.locator('article-voice [part="root"]');
    await root.waitFor({ state: 'attached' });
    const t0 = Date.now();
    await page.locator('article-voice button[part="play"]').click();
    await page.waitForFunction(
      () =>
        document
          .querySelector('article-voice')
          .shadowRoot?.querySelector('[part="root"]')
          ?.getAttribute('data-state') === 'playing',
      null,
      { timeout: 120_000 },
    );
    const timeToPlayingMs = Date.now() - t0;
    // Espera a que avance a una segunda frase.
    await page.waitForFunction(
      () =>
        new Set(window.__events.filter((e) => e.type === 'segment').map((e) => e.detail.index))
          .size >= 2,
      null,
      { timeout: 180_000 },
    );
    const events = await page.evaluate(() => window.__events);
    const maxHighlight = await page.evaluate(() => window.__maxHighlight);
    const indexes = [
      ...new Set(events.filter((e) => e.type === 'segment').map((e) => e.detail.index)),
    ];
    report.browser = {
      timeToPlayingMs,
      segmentsSeen: indexes,
      maxHighlightRanges: maxHighlight,
      fallback: events.some((e) => e.type === 'fallback'),
      errors: events.filter((e) => e.type === 'error').map((e) => e.detail),
      pageErrors: errors,
    };
    if (report.browser.fallback)
      fail('el elemento cayó a la voz del sistema (article-voice:fallback)');
    if (report.browser.errors.length)
      fail(`evento article-voice:error: ${JSON.stringify(report.browser.errors)}`);
    if (indexes.length < 2) fail('no avanzó de segmento');
    if (maxHighlight < 1) fail('no hubo resaltado (CSS.highlights vacío)');
    console.log(
      `[navegador] playing en ${timeToPlayingMs} ms; segmentos ${indexes}; resaltado ${maxHighlight} rango(s)`,
    );
  } finally {
    await browser.close();
  }
}

try {
  if (!existsSync(join(root, 'dist/index.js')))
    throw new Error('Falta dist/index.js: ejecuta `pnpm build`');
  const runtime = await ensureWeights(spike, models);
  console.log('Cargando MOSS-TTS-Nano (CPU)…');
  await startUpstream(runtime);
  const srv = createSpeechServer({
    ...loadConfig({
      PORT: String(SRV_PORT),
      BACKEND: 'upstream',
      UPSTREAM_URL: `http://127.0.0.1:${UP_PORT}`,
      ALLOWED_ORIGINS: `http://127.0.0.1:${PAGE_PORT}`,
    }),
  });
  await listen(srv, SRV_PORT);
  try {
    const page = await servePage();
    try {
      await checkSpeech(`http://127.0.0.1:${SRV_PORT}`);
      await checkBrowser(`http://127.0.0.1:${PAGE_PORT}`);
    } finally {
      page.close();
      page.closeAllConnections();
    }
  } finally {
    srv.close();
    srv.closeAllConnections();
  }
} catch (e) {
  fail(e instanceof Error ? e.message : String(e));
} finally {
  if (upstream?.pid && upstream.exitCode === null && upstream.signalCode === null) {
    upstream.kill();
    await once(upstream, 'exit');
  }
  report.finishedAt = new Date().toISOString();
  mkdirSync(join(root, 'temp'), { recursive: true });
  writeFileSync(join(root, 'temp/moss-e2e-report.json'), JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
  process.exitCode = report.failures.length ? 1 : 0;
}
