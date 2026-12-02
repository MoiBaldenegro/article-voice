import { expect, test, type Page } from '@playwright/test';
import type { ArticleVoiceElement } from '../../libs/reader/src/index.js';

type Recorded = { type: string; detail: unknown; id: string };

const root = (id: string) => `#${id} [part="root"]`;
const button = (id: string, part: string) => `#${id} button[part="${part}"]`;
const events = (page: Page) =>
  page.evaluate(() => (window as unknown as { __events: Recorded[] }).__events);

test.beforeEach(async ({ page }) => {
  // Los eventos article-voice:* burbujean al document; se capturan desde antes del arranque.
  await page.addInitScript(() => {
    const w = window as unknown as { __events: Recorded[] };
    w.__events = [];
    for (const t of ['statechange', 'segment', 'ended', 'fallback', 'error']) {
      document.addEventListener(`article-voice:${t}`, (e) =>
        w.__events.push({
          type: t,
          detail: (e as CustomEvent).detail,
          id: (e.target as Element).id,
        }),
      );
    }
  });
  await page.goto('/');
  await page.waitForFunction(() => customElements.get('article-voice') !== undefined);
});

for (const [language, listen] of [
  ['es', 'Escuchar'],
  ['en', 'Listen'],
] as const) {
  test(`muestra la duración del artículo antes de reproducir en ${language}`, async ({ page }) => {
    const reader = page.locator('#av');
    const play = page.locator(button('av', 'play'));
    await reader.evaluate(async (element: ArticleVoiceElement, lang) => {
      document.documentElement.lang = lang;
      document.querySelector('#post-b')!.remove();
      const article = document.querySelector('#post')!;
      const paragraph = article.querySelector('p')!;
      paragraph.textContent = 'Palabra '.repeat(900).trim();
      article.replaceChildren(paragraph);
      const nav = document.createElement('nav');
      nav.textContent = 'Menú '.repeat(150).trim();
      article.before(nav);
      element.htmlFor = null;
      await element.ready;
    }, language);
    await expect(
      reader.getByRole('button', { name: `${listen} · 6 min`, exact: true }),
    ).toBeVisible();
    expect(await reader.evaluate((element: ArticleVoiceElement) => element.article)).toMatchObject({
      language,
      words: 900,
      durationMs: 360_000,
    });

    await reader.evaluate(async (element: ArticleVoiceElement) => {
      const article = document.createElement('article');
      article.id = 'shorter';
      const paragraph = document.createElement('p');
      paragraph.textContent = 'Palabra '.repeat(450).trim();
      article.append(paragraph);
      element.before(article);
      element.htmlFor = article.id;
      await element.ready;
    });
    await expect(play).toHaveText(`${listen} · 3 min`);
    expect(
      await reader.evaluate((element: ArticleVoiceElement) => element.article?.durationMs),
    ).toBe(180_000);

    await reader.evaluate(async (element: ArticleVoiceElement) => {
      document.querySelector('#shorter')!.remove();
      await element.refresh();
    });
    await expect(play).toHaveText(listen);
    await expect(play).toBeDisabled();
    expect(await reader.evaluate((element: ArticleVoiceElement) => element.article)).toBeNull();
  });
}

test('reproduce PCM hasta ended con el paquete del mismo origen y CSP estricta', async ({
  page,
}) => {
  const response = await page.goto('/strict-csp');
  expect(response?.headers()['content-security-policy']).toBe(
    "script-src 'self' 'wasm-unsafe-eval'; worker-src 'self'; connect-src 'self' http://localhost:4177",
  );
  await page.locator(button('av', 'play')).click();
  await expect(page.locator(root('av'))).toHaveAttribute('data-state', 'playing');
  await expect
    .poll(async () => (await events(page)).some((e) => e.type === 'ended'), { timeout: 30_000 })
    .toBe(true);

  const seen = await events(page);
  const indexes = seen
    .filter((e) => e.type === 'segment')
    .map((e) => (e.detail as { index: number }).index);
  expect(new Set(indexes).size).toBeGreaterThan(1);
  expect(indexes).toEqual([...indexes].sort((a, b) => a - b));
  expect(seen.filter((e) => e.id === 'av' && ['error', 'fallback'].includes(e.type))).toEqual([]);
  const requests = await page.evaluate(() =>
    fetch('http://localhost:4177/__count').then((r) => r.text()),
  );
  expect(Number(requests)).toBeGreaterThan(1);
});

test('si falla el procesador, muestra AV_AUDIO_BLOCKED y permite volver a pulsar Play', async ({
  page,
  context,
  baseURL,
}) => {
  await page.goto('/strict-csp');
  await context.addCookies([{ name: 'block-worklet', value: '1', url: baseURL! }]);
  const speechRequests: string[] = [];
  page.on('request', (request) => {
    if (request.url().endsWith('/v1/audio/speech') && request.method() === 'POST') {
      speechRequests.push(request.url());
    }
  });
  const play = page.locator(button('av', 'play'));
  await play.click();
  await expect(page.locator(root('av'))).toHaveAttribute('data-state', 'error');
  await expect(page.locator('#av [part="error"]')).toHaveText(/pulsa de nuevo/i);
  await expect(play).toBeEnabled();
  expect(speechRequests).toHaveLength(0);
  const readerErrors = async () =>
    (await events(page)).filter((e) => e.type === 'error' && e.id === 'av');
  expect(await readerErrors()).toEqual([
    expect.objectContaining({ detail: expect.objectContaining({ code: 'AV_AUDIO_BLOCKED' }) }),
  ]);

  await context.clearCookies({ name: 'block-worklet' });
  await play.click();
  await expect(page.locator(root('av'))).toHaveAttribute('data-state', 'ended');
  expect(speechRequests.length).toBeGreaterThan(1);
  expect(await readerErrors()).toHaveLength(1);
});

test('stop durante la descarga del módulo de reproducción permite volver a pulsar play', async ({
  page,
}) => {
  const module = /\/dist\/Playback-[\w-]+\.js$/;
  let release = (): void => {};
  const wait = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route(module, async (route) => {
    await wait;
    await route.continue();
  });

  try {
    const request = page.waitForRequest(module);
    await page.locator(button('av', 'play')).click();
    await request;
    await expect(page.locator(root('av'))).toHaveAttribute('data-state', 'preparing');
    await expect(page.locator(button('av', 'pause'))).toHaveCount(0);
    await page.locator(button('av', 'stop')).click();
    await expect(page.locator(root('av'))).toHaveAttribute('data-state', 'idle');
  } finally {
    release();
  }
  await page.locator(button('av', 'play')).click();
  await expect(page.locator(root('av'))).toHaveAttribute('data-state', 'playing');
  await expect(page.locator(button('av', 'pause'))).toBeVisible();
  await page.locator(button('av', 'stop')).click();
  await expect(page.locator(root('av'))).toHaveAttribute('data-state', 'idle');
});

for (const action of ['detener', 'retirar'] as const) {
  test(`al ${action} el lector se cancela el descubrimiento de voces`, async ({ page }) => {
    const voices = 'http://localhost:4177/v1/audio/voices';
    const speech = 'http://localhost:4177/v1/audio/speech';
    const inputs: string[] = [];
    const failedVoices: string[] = [];
    page.on('request', (request) => {
      if (request.url() === speech && request.method() === 'POST') {
        inputs.push(request.postDataJSON().input);
      }
    });
    page.on('requestfailed', (request) => {
      if (request.url() === voices) failedVoices.push(request.failure()!.errorText);
    });

    let release = (): void => {};
    const delayed = new Promise<void>((resolve) => {
      release = resolve;
    });
    await page.route(voices, async (route) => {
      await delayed;
      await route.fulfill({ json: { voices: ['default'] } });
    });

    const reader = page.locator('#av');
    const run = await reader.evaluateHandle((element: ArticleVoiceElement) => {
      const states: string[] = [];
      const errors: unknown[] = [];
      element.addEventListener('article-voice:statechange', (e) => {
        states.push((e as CustomEvent).detail.state);
      });
      element.addEventListener('article-voice:error', (e) => {
        errors.push((e as CustomEvent).detail);
      });
      return { element, states, errors, finished: false };
    });
    try {
      const request = page.waitForRequest((req) => req.url() === voices && req.method() === 'GET');
      await run.evaluate((run) => {
        void run.element.play().then(
          () => (run.finished = true),
          (error) => run.errors.push(String(error)),
        );
      });
      await request;
      await expect(page.locator(root('av'))).toHaveAttribute('data-state', 'preparing');
      if (action === 'detener') {
        await page.locator(button('av', 'stop')).click();
      } else {
        await reader.evaluate((element) => element.remove());
      }
      expect(await run.evaluate(({ element }) => element.state)).toBe('idle');
      await expect.poll(() => failedVoices).toEqual(['net::ERR_ABORTED']);
      await expect.poll(() => run.evaluate(({ finished }) => finished)).toBe(true);
    } finally {
      release();
      await page.unrouteAll({ behavior: 'wait' });
    }

    expect(await run.evaluate(({ states, errors }) => ({ states, errors }))).toEqual({
      states: ['preparing', 'idle'],
      errors: [],
    });
    expect(inputs).toEqual([]);

    if (action === 'retirar') {
      await run.evaluate(async ({ element }) => {
        document.body.append(element);
        await element.ready;
      });
    }
    await page.locator(button('av', 'play')).click();
    await expect(page.locator(root('av'))).toHaveAttribute('data-state', 'playing');
    await expect.poll(() => inputs[0]).toMatch(/^Primera frase/);
    const firstSegment = (await events(page)).find((event) => event.type === 'segment');
    expect(firstSegment?.detail).toMatchObject({ index: 0 });
  });
}

test('con el servidor caído usa la voz del sistema y emite article-voice:fallback', async ({
  page,
}) => {
  await page.locator(button('down', 'play')).click();
  await expect(page.locator('#down [part="meta"]')).toHaveText('Se usa la voz del sistema');
  expect((await events(page)).some((e) => e.type === 'fallback' && e.id === 'down')).toBe(true);
});

test('pause, resume y stop', async ({ page }) => {
  await page.locator(button('av', 'play')).click();
  await expect(page.locator(root('av'))).toHaveAttribute('data-state', 'playing');

  await page.locator(button('av', 'pause')).click();
  await expect(page.locator(root('av'))).toHaveAttribute('data-state', 'paused');
  await expect(page.locator(button('av', 'play'))).toHaveText('Reanudar');

  await page.locator(button('av', 'play')).click(); // en pausa el botón reanuda
  await expect(page.locator(root('av'))).toHaveAttribute('data-state', 'playing');

  await page.locator(button('av', 'stop')).click();
  await expect(page.locator(root('av'))).toHaveAttribute('data-state', 'idle');
  const states = (await events(page))
    .filter((e) => e.type === 'statechange')
    .map((e) => (e.detail as { state: string }).state);
  expect(states).toEqual(expect.arrayContaining(['playing', 'paused', 'idle']));
});

for (const [language, remaining, previousName, nextName] of [
  ['es', 'restantes', 'Anterior', 'Siguiente'],
  ['en', 'remaining', 'Previous', 'Next'],
] as const) {
  test(`salta con el teclado y actualiza el tiempo restante en ${language}`, async ({ page }) => {
    const reader = page.locator('#av');
    await reader.evaluate(async (element: ArticleVoiceElement, lang) => {
      element.setAttribute('lang', lang);
      await element.ready;
    }, language);
    const state = page.locator(root('av'));
    const indicator = reader.locator('[part="progress"]');
    const play = page.locator(button('av', 'play'));
    const stop = page.locator(button('av', 'stop'));
    const previous = reader.getByRole('button', { name: previousName, exact: true });
    const next = reader.getByRole('button', { name: nextName, exact: true });
    const speech = 'http://localhost:4177/v1/audio/speech';
    const synthesisRequest = () =>
      page.waitForRequest((r) => r.url() === speech && r.method() === 'POST');

    let releaseAudio!: () => void;
    const heldAudio = new Promise<void>((resolve) => {
      releaseAudio = resolve;
    });
    await page.route(speech, async (route) => {
      await heldAudio;
      await route.continue();
    });

    const expectProgress = async (index: number) => {
      const progress = await reader.evaluate((element: ArticleVoiceElement) => element.progress);
      expect(progress.segment).toBe(index);
      expect(progress.segments).toBeGreaterThan(1);
      const totalSeconds = Math.ceil(progress.remainingMs / 1000);
      const time = `${Math.floor(totalSeconds / 60)}:${(totalSeconds % 60)
        .toString()
        .padStart(2, '0')}`;
      await expect(indicator).toBeVisible();
      await expect(indicator).toHaveText(
        `${index + 1}/${progress.segments} · ≈${time} ${remaining}`,
      );
      return totalSeconds;
    };

    try {
      await expect(indicator).toBeHidden();
      await expect(previous).toBeHidden();
      await expect(next).toBeHidden();
      const firstSynthesis = synthesisRequest();
      await play.click();
      const first = (await firstSynthesis).postDataJSON();
      await expect(state).toHaveAttribute('data-state', 'playing');
      const initial = await expectProgress(0);

      await stop.focus();
      await page.keyboard.press('Tab');
      await expect(previous).toBeFocused();
      const restartedSynthesis = synthesisRequest();
      await page.keyboard.press('Enter');
      expect((await restartedSynthesis).postDataJSON()).toEqual(first);
      expect(await expectProgress(0)).toBe(initial);

      await page.keyboard.press('Tab');
      await expect(next).toBeFocused();
      await page.keyboard.press('Space');
      const advanced = await expectProgress(1);
      expect(advanced).toBeLessThan(initial);
      await previous.press('Enter');
      expect(await expectProgress(0)).toBe(initial);
      await expect(state).toHaveAttribute('data-state', 'playing');

      await page.locator(button('av', 'pause')).click();
      await expect(state).toHaveAttribute('data-state', 'paused');
      await next.press('Enter');
      expect(await expectProgress(1)).toBe(advanced);
      await expect(state).toHaveAttribute('data-state', 'paused');
      await previous.press('Space');
      expect(await expectProgress(0)).toBe(initial);
      await expect(state).toHaveAttribute('data-state', 'paused');

      const { segments } = await reader.evaluate(
        (element: ArticleVoiceElement) => element.progress,
      );
      for (let index = 1; index < segments; index++) await next.press('Enter');
      await expectProgress(segments - 1);
      await expect(next).toBeDisabled();
      await expect(state).toHaveAttribute('data-state', 'paused');
      await previous.press('Enter');
      await expectProgress(segments - 2);
      await expect(next).toBeEnabled();

      await stop.click();
      await expect(state).toHaveAttribute('data-state', 'idle');
      await expect(indicator).toBeEmpty();
      await expect(previous).toBeHidden();
      await expect(next).toBeHidden();
    } finally {
      releaseAudio();
      await page.unrouteAll({ behavior: 'wait' });
    }

    await play.click();
    await expect(state).toHaveAttribute('data-state', 'ended');
    await expect(indicator).toBeEmpty();
  });
}

async function setupReaders(page: Page, engine: 'moss-server' | 'web-speech'): Promise<void> {
  await page.evaluate(async (kind) => {
    const a = document.querySelector<ArticleVoiceElement>('#av')!;
    const b = document.createElement('article-voice') as ArticleVoiceElement;
    b.id = 'av-b';
    b.setAttribute('for', 'post-b');
    b.setAttribute('min-words', '5');
    for (const reader of [a, b]) {
      reader.setAttribute('server-url', 'http://localhost:4177/handoff');
      reader.setAttribute('engine', kind);
    }
    a.after(b);
    await Promise.all([a.ready, b.ready]);
  }, engine);
}

test('transfiere el audio PCM en ambos sentidos y conserva el segmento', async ({ page }) => {
  await page.addInitScript(() => {
    const analysers: AnalyserNode[] = [];
    Object.assign(window, { analysers });
    const Original = window.AudioWorkletNode;
    window.AudioWorkletNode = class extends Original {
      constructor(context: BaseAudioContext, name: string, options?: AudioWorkletNodeOptions) {
        super(context, name, options);
        const analyser = context.createAnalyser();
        analysers.push(analyser);
        this.connect(analyser);
      }
    };
  });
  await page.reload();
  await page.waitForFunction(() => customElements.get('article-voice') !== undefined);
  await setupReaders(page, 'moss-server');

  const state = (id: string) => page.locator(root(id));
  const play = (id: string) => page.locator(button(id, 'play')).click();
  const progress = page.locator('#av [part="progress"]');
  const peak = (index: number) =>
    page.evaluate((i) => {
      const { analysers } = window as unknown as { analysers: AnalyserNode[] };
      const analyser = analysers[i];
      if (!analyser) return null;
      const samples = new Float32Array(analyser.fftSize);
      analyser.getFloatTimeDomainData(samples);
      return Math.max(...samples.map(Math.abs));
    }, index);

  await play('av');
  await expect.poll(() => peak(0)).toBeGreaterThan(0.1);
  await expect(progress).toHaveText(/^2\//);

  await play('av-b');
  await expect(state('av')).toHaveAttribute('data-state', 'paused');
  await expect(state('av-b')).toHaveAttribute('data-state', 'playing');
  const segment = await progress.innerText();
  expect(segment).toMatch(/^2\//);
  await expect.poll(() => peak(1)).toBeGreaterThan(0.1);
  await expect.poll(() => peak(0)).toBe(0);
  await expect(progress).toHaveText(segment);

  await play('av');
  await expect(state('av-b')).toHaveAttribute('data-state', 'paused');
  await expect(state('av')).toHaveAttribute('data-state', 'playing');
  await expect(progress).toHaveText(segment);
  await expect.poll(() => peak(0)).toBeGreaterThan(0.1);
  await expect.poll(() => peak(1)).toBe(0);
});

test('transfiere la cola nativa de Web Speech sin cancelar al nuevo lector al detener el anterior', async ({
  page,
}) => {
  await page.evaluate(() => {
    let current: SpeechSynthesisUtterance | undefined;
    const calls: string[] = [];
    Object.assign(window, { speechCalls: calls });
    Object.defineProperty(window, 'speechSynthesis', {
      value: {
        paused: false,
        getVoices: () => [
          { name: 'Local', voiceURI: 'local', lang: 'es', localService: true, default: true },
        ],
        speak(utterance: SpeechSynthesisUtterance) {
          if (current || this.paused) throw new Error('La cola nativa está ocupada o pausada');
          current = utterance;
          calls.push(utterance.text);
        },
        pause() {
          this.paused = true;
          calls.push('pause');
        },
        resume() {
          this.paused = false;
          calls.push('resume');
        },
        cancel() {
          current = undefined;
          calls.push('cancel');
        },
      },
    });
    // El adaptador solo necesita los campos de la locución. Chromium valida el tipo de voice
    // cuando se usa su constructor nativo, incluso con speechSynthesis sustituido.
    window.SpeechSynthesisUtterance = class {
      constructor(readonly text: string) {}
    } as typeof SpeechSynthesisUtterance;
  });
  await setupReaders(page, 'web-speech');
  const calls = () =>
    page.evaluate(() => (window as unknown as { speechCalls: string[] }).speechCalls);

  await page.locator(button('av', 'play')).click();
  await expect.poll(calls).toEqual([expect.stringContaining('Primera frase')]);
  const [first] = await calls();
  await page.locator(button('av', 'pause')).click();
  await page.locator(button('av', 'play')).click();
  await expect.poll(calls).toEqual([first, 'pause', 'resume']);

  await page.locator(button('av-b', 'play')).click();
  await expect(page.locator(root('av'))).toHaveAttribute('data-state', 'paused');
  await expect(page.locator(root('av-b'))).toHaveAttribute('data-state', 'playing');
  await expect
    .poll(calls)
    .toEqual([
      first,
      'pause',
      'resume',
      'pause',
      'cancel',
      'resume',
      expect.stringContaining('segundo artículo'),
    ]);
  const afterHandoff = await calls();
  await page.locator(button('av', 'play')).click();
  await expect(page.locator(root('av'))).toHaveAttribute('data-state', 'playing');
  await expect(page.locator(root('av-b'))).toHaveAttribute('data-state', 'paused');
  const resumed = [...afterHandoff, 'pause', 'cancel', 'resume', first];
  await expect.poll(calls).toEqual(resumed);

  await page.locator(button('av-b', 'stop')).click();
  await expect(page.locator(root('av-b'))).toHaveAttribute('data-state', 'idle');
  await expect(page.locator(root('av'))).toHaveAttribute('data-state', 'playing');
  expect(await calls()).toEqual(resumed);
});

/** Texto resaltado en la página (CSS Custom Highlight API) por el elemento. */
const highlighted = (page: Page) =>
  page.evaluate(() => {
    const h = (CSS as unknown as { highlights: Map<string, Iterable<Range>> }).highlights.get(
      'article-voice',
    );
    return h ? Array.from(h, (r) => r.toString()) : [];
  });

test('resalta el segmento en lectura sin mutar el DOM del artículo', async ({ page }) => {
  const before = await page.locator('#post').innerHTML();
  await page.locator(button('av', 'play')).click();
  await expect(page.locator(root('av'))).toHaveAttribute('data-state', 'playing');

  const article = await page.locator('#post').innerText();
  const seen = new Set<string>();
  await expect
    .poll(
      async () => {
        for (const text of await highlighted(page)) seen.add(text);
        return seen.size;
      },
      { timeout: 30_000 },
    )
    .toBeGreaterThan(1);
  for (const text of seen) {
    expect(text.trim().length).toBeGreaterThan(0);
    expect(article.replace(/\s+/g, ' ')).toContain(text.replace(/\s+/g, ' ').trim());
    expect(text.length).toBeLessThanOrEqual(300);
  }
  expect(await page.locator('#post').innerHTML()).toBe(before);

  // Al terminar no queda nada resaltado.
  await expect
    .poll(async () => (await events(page)).some((e) => e.type === 'ended'), { timeout: 30_000 })
    .toBe(true);
  expect(await highlighted(page)).toEqual([]);
});

test('resalta la introducción, la lista anidada y el cierre al reproducir sus segmentos', async ({
  page,
}) => {
  const segments = [
    'Introducción de la sección.',
    'Texto de la lista anidada.',
    'Cierre de la sección.',
  ];
  const article = page.locator('#post');
  const reader = page.locator('#av');
  const original = await article.evaluate((el, [intro, item, closing]) => {
    el.innerHTML = `<div>${intro}<ul><li>${item}</li></ul><em>${closing}</em></div>`;
    return el.outerHTML;
  }, segments);
  await reader.evaluate((el: ArticleVoiceElement) => el.refresh());

  const speech = 'http://localhost:4177/v1/audio/speech';
  const served = new Set<string>();
  const pcm = Buffer.alloc(48_000 * 2 * 5);
  await page.route(speech, async (route) => {
    const { input } = route.request().postDataJSON() as { input: string };
    await route.fulfill({ contentType: 'audio/pcm', body: pcm });
    served.add(input);
  });
  await page.locator(button('av', 'play')).click();
  for (const [index, segment] of segments.entries()) {
    if (index > 0) await reader.getByRole('button', { name: 'Siguiente' }).click();
    await expect
      .poll(async () => ({
        playback: await reader.evaluate((el: ArticleVoiceElement) => [
          el.state,
          el.progress?.segment,
        ]),
        ranges: await highlighted(page),
        served: served.has(segment),
      }))
      .toEqual({ playback: ['playing', index], ranges: [segment], served: true });
    expect(await article.evaluate((el) => el.outerHTML)).toBe(original);
  }
  await page.locator(button('av', 'stop')).click();
  expect(await article.evaluate((el) => el.outerHTML)).toBe(original);
});

test('resalta la frase narrada sin intersectar el botón ni el elemento con data-av-skip', async ({
  page,
}) => {
  const article = page.locator('#post');
  const reader = page.locator('#av');
  const original = await article.evaluate((el) => {
    el.innerHTML =
      '<p>La <em>frase <button>Compartir</button>sigue</em> <span data-av-skip>Nota</span>aquí.</p>';
    return el.outerHTML;
  });
  await expect(article.getByRole('button', { name: 'Compartir' })).toBeVisible();
  await expect(article.locator('[data-av-skip]')).toBeVisible();
  await reader.evaluate((el: ArticleVoiceElement) => {
    el.minWords = 4;
    return el.ready;
  });

  const speech = 'http://localhost:4177/v1/audio/speech';
  const pcm = Buffer.alloc(48_000 * 2 * 5);
  await page.route(speech, (route) => route.fulfill({ contentType: 'audio/pcm', body: pcm }));
  const synthesis = page.waitForResponse(
    (response) => response.url() === speech && response.request().method() === 'POST',
  );
  await page.locator(button('av', 'play')).click();
  expect((await synthesis).request().postDataJSON()).toMatchObject({
    input: 'La frase sigue aquí.',
  });
  await expect(page.locator(root('av'))).toHaveAttribute('data-state', 'playing');
  await expect
    .poll(() =>
      article.evaluate((el) => {
        const excluded = [...el.querySelectorAll('button, [data-av-skip]')];
        const highlight = CSS.highlights.get('article-voice');
        return Array.from(highlight ?? [], (range) => ({
          text: range.toString(),
          intersectsExcluded: excluded.some((node) => range.intersectsNode(node)),
        }));
      }),
    )
    .toEqual([
      { text: 'La frase ', intersectsExcluded: false },
      { text: 'sigue ', intersectsExcluded: false },
      { text: 'aquí.', intersectsExcluded: false },
    ]);
  expect(await article.evaluate((el) => el.outerHTML)).toBe(original);
  await page.locator(button('av', 'stop')).click();
  await expect(page.locator(root('av'))).toHaveAttribute('data-state', 'idle');
  expect(await highlighted(page)).toEqual([]);
  expect(await article.evaluate((el) => el.outerHTML)).toBe(original);
});

test('el resaltado se quita al detener y no aparece con no-highlight', async ({ page }) => {
  await page.locator(button('av', 'play')).click();
  await expect(page.locator(root('av'))).toHaveAttribute('data-state', 'playing');
  await expect.poll(async () => (await highlighted(page)).length).toBeGreaterThan(0);
  await page.locator(button('av', 'stop')).click();
  await expect.poll(async () => (await highlighted(page)).length).toBe(0);

  await page.evaluate(() => {
    (document.getElementById('av') as unknown as { noHighlight: boolean }).noHighlight = true;
  });
  await page.locator(button('av', 'play')).click();
  await expect(page.locator(root('av'))).toHaveAttribute('data-state', 'playing');
  await page.waitForTimeout(500);
  expect(await highlighted(page)).toEqual([]);
});

test('con prefers-reduced-motion el seguimiento no anima el scroll', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.evaluate(() => {
    const spacer = document.createElement('div');
    spacer.style.height = '4000px';
    document.getElementById('post')?.firstElementChild?.after(spacer);
    const calls: string[] = [];
    (window as unknown as { __scrolls: string[] }).__scrolls = calls;
    const orig = window.scrollTo.bind(window);
    window.scrollTo = ((o: ScrollToOptions) => {
      calls.push(String(o.behavior));
      orig(o);
    }) as typeof window.scrollTo;
  });
  await page.locator(button('av', 'play')).click();
  await expect
    .poll(() => page.evaluate(() => (window as unknown as { __scrolls: string[] }).__scrolls))
    .not.toEqual([]);
  const calls = await page.evaluate(() => (window as unknown as { __scrolls: string[] }).__scrolls);
  expect(new Set(calls)).toEqual(new Set(['auto']));
});
