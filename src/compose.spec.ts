/**
 * @jest-environment jsdom
 */
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { InMemoryAudioOutput } from '../libs/reader/src/core/domain/outbound/testing/InMemoryAudioOutput.js';
import { defineArticleVoice, type ArticleVoiceElement } from '../libs/reader/src/index.js';
import type { ComposedArticleVoiceElement } from './compose.js';
import {
  DEFAULT_FIRST_PCM_TIMEOUT_MS,
  DEFAULT_PCM_IDLE_TIMEOUT_MS,
} from './infrastructure/engines/MossServerEngine.js';
import type { SystemVoice, UtteranceLike } from './infrastructure/engines/WebSpeechEngine.js';
import { createHttpServerProbe } from './infrastructure/net/HttpServerProbe.js';
import { PREFERENCES_KEY } from './ui/preferences.js';

jest.mock('./infrastructure/audio/playbackProcessorUrl.js', () => ({
  playbackProcessorUrl: new URL('http://localhost/playbackProcessor.js'),
}));

describe('composición de <article-voice>', () => {
  afterEach(() => {
    document.body.replaceChildren();
    localStorage.clear();
    Reflect.deleteProperty(globalThis, 'speechSynthesis');
    Reflect.deleteProperty(globalThis, 'SpeechSynthesisUtterance');
  });

  function mountReader(attributes: Record<string, string>): ArticleVoiceElement {
    defineArticleVoice();
    document.body.innerHTML = `
      <article><h2>Artículo automático</h2><p>Este artículo es el único con etiqueta semántica de artículo.</p></article>
      <section class="entry-content"><h2>Primera entrada</h2><p>Este texto está dentro de la primera entrada que se puede leer.</p></section>
      <blockquote data-entry="second"><h2>Segunda entrada</h2><p>El selector también encuentra texto en un bloque fuera de los candidatos automáticos.</p></blockquote>
      <section id="explicit"><h2>Artículo por ID</h2><p>Este es el texto del artículo que se selecciona por su identificador.</p></section>
    `;
    const el = document.createElement('article-voice') as ArticleVoiceElement;
    el.setAttribute('lang', 'es');
    el.setAttribute('min-words', '10');
    el.capabilities = {
      detect: async () => ({
        webgpu: false,
        wasmThreads: false,
        estimatedMemoryMb: undefined,
        speechSynthesis: true,
      }),
    };
    for (const [name, value] of Object.entries(attributes)) el.setAttribute(name, value);
    document.body.append(el);
    return el;
  }

  it('detecta por selector CSS sin ID y vuelve a detectar cuando cambia el atributo', async () => {
    const el = mountReader({ target: 'section.entry-content' });
    await el.ready;

    expect(el.target).toBe('section.entry-content');
    expect(el.article?.title).toBe('Primera entrada');

    el.target = 'blockquote[data-entry="second"]';
    expect(el.getAttribute('target')).toBe('blockquote[data-entry="second"]');
    await el.ready;
    expect(el.article?.title).toBe('Segunda entrada');

    el.target = null;
    expect(el.hasAttribute('target')).toBe(false);
    await el.ready;
    expect(el.article?.title).toBe('Artículo automático');
  });

  it.each([
    { target: '.missing', code: 'AV_ARTICLE_NOT_FOUND', details: { target: '.missing' } },
    { target: '[', code: 'AV_INVALID_OPTION', details: { name: 'target' } },
  ])(
    'emite $code si target es $target y no lee otro artículo',
    async ({ target, code, details }) => {
      const el = mountReader({ target: '.entry-content' });
      await el.ready;
      expect(el.article).not.toBeNull();

      const errors: CustomEvent[] = [];
      el.addEventListener('article-voice:error', (e) => errors.push(e as CustomEvent));
      const createEngine = jest.fn(el.createEngine);
      el.createEngine = createEngine;
      el.setAttribute('target', target);
      await el.ready;

      expect(el.article).toBeNull();
      expect(errors.map((event) => event.detail)).toMatchObject([{ code, details }]);
      await expect(el.play()).rejects.toMatchObject({ code: 'AV_ARTICLE_NOT_FOUND' });
      expect(createEngine).not.toHaveBeenCalled();
    },
  );

  it('da prioridad a for y conserva la detección automática al retirar la selección explícita', async () => {
    const el = mountReader({ for: 'explicit', target: '.entry-content' });
    await el.ready;
    expect(el.article?.title).toBe('Artículo por ID');

    el.removeAttribute('target');
    await el.ready;
    expect(el.article?.title).toBe('Artículo por ID');

    el.removeAttribute('for');
    await el.ready;
    expect(el.article?.title).toBe('Artículo automático');
  });

  it('con un servidor falso caído cae a la voz del sistema y emite el evento', async () => {
    defineArticleVoice();
    const server = createServer();
    await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
    const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/`;
    await new Promise((r) => server.close(r));

    const el = document.createElement('article-voice') as ComposedArticleVoiceElement;
    el.setAttribute('server-url', url);
    // jsdom no trae fetch: simulamos el rechazo de red (ECONNREFUSED) del servidor caído.
    el.probe = createHttpServerProbe({
      fetch: (() => Promise.reject(new TypeError('fetch failed'))) as typeof fetch,
    });
    Object.defineProperty(globalThis, 'speechSynthesis', { value: {}, configurable: true });
    const seen: CustomEvent[] = [];
    el.addEventListener('article-voice:fallback', (e) => seen.push(e as CustomEvent));
    document.body.append(el);
    await el.ready;

    expect(el.activeEngine).toEqual({ kind: 'web-speech', fallback: true });
    expect(seen[0]?.detail.reason).toBe('server-unreachable');
    expect(el.shadowRoot?.querySelector('[part="meta"]')?.textContent).toBe(
      'Se usa la voz del sistema',
    );
    el.remove();
  });

  it.each(['web-speech', 'none'])('solicita moss-browser con fallback="%s"', async (fallback) => {
    const voice: SystemVoice = {
      name: 'Sabina',
      voiceURI: 'sabina',
      lang: 'es-MX',
      localService: true,
      default: true,
    };
    const speak = jest.fn((utterance: UtteranceLike) => queueMicrotask(() => utterance.onend?.()));
    const getVoices = jest.fn(() => [voice]);
    Object.defineProperty(globalThis, 'speechSynthesis', {
      value: { getVoices, speak, cancel: jest.fn() },
      configurable: true,
    });
    Object.defineProperty(globalThis, 'SpeechSynthesisUtterance', {
      value: class {
        constructor(readonly text: string) {}
      },
      configurable: true,
    });

    const article = document.createElement('article');
    article.id = 'post';
    article.textContent = 'Un artículo breve para escuchar con las voces locales del navegador.';
    const el = document.createElement('article-voice') as ArticleVoiceElement;
    el.setAttribute('for', article.id);
    el.setAttribute('lang', 'es');
    el.setAttribute('min-words', '10');
    el.setAttribute('engine', 'moss-browser');
    el.setAttribute('fallback', fallback);
    el.createAudioOutput = () => new InMemoryAudioOutput();
    const events: CustomEvent[] = [];
    const errors: CustomEvent[] = [];
    el.addEventListener('article-voice:fallback', (event) => events.push(event as CustomEvent));
    el.addEventListener('article-voice:error', (event) => errors.push(event as CustomEvent));
    document.body.append(article, el);
    await el.ready;

    const notice = el.shadowRoot?.querySelector<HTMLElement>('[part="meta"]');
    if (fallback === 'none') {
      expect(el.activeEngine).toBeNull();
      expect(errors.map(({ detail }) => detail)).toMatchObject([
        { code: 'AV_ENGINE_UNAVAILABLE', details: { reason: 'moss-browser-unavailable' } },
      ]);
      expect(events).toHaveLength(0);
      expect(notice?.hidden).toBe(true);
      await expect(el.play()).rejects.toMatchObject({ code: 'AV_ENGINE_UNAVAILABLE' });
      expect(getVoices).not.toHaveBeenCalled();
      expect(speak).not.toHaveBeenCalled();
    } else {
      expect(el.activeEngine).toEqual({ kind: 'web-speech', fallback: true });
      expect(events.map(({ detail }) => detail)).toEqual([
        {
          from: 'moss-browser',
          to: 'web-speech',
          reason: 'moss-browser-unavailable',
          label: 'voz del sistema',
        },
      ]);
      expect(notice?.hidden).toBe(false);
      expect(notice?.textContent).toBe('Se usa la voz del sistema');
      await el.play();
      expect(speak.mock.calls[0]?.[0]).toMatchObject({ text: article.textContent, voice });
      expect(errors).toHaveLength(0);
    }
  });

  it('aplica la velocidad de moss-server una vez, incluso al PCM ya encolado', async () => {
    const framesAtNormalSpeed = 120;
    const requestedSpeeds: number[] = [];
    const fetch = jest.fn(async (_url: string, init?: RequestInit) => {
      if (init?.method === 'HEAD') return { status: 200 };
      if (init?.method === 'GET') return { ok: true, json: async () => ({ voices: ['server'] }) };
      const { speed } = JSON.parse(String(init?.body)) as { speed: number };
      requestedSpeeds.push(speed);
      // El servidor falso acorta o alarga su PCM de 16 bits según el speed del POST.
      const chunks = [new Uint8Array(2 * Math.round(framesAtNormalSpeed / speed))];
      return {
        ok: true,
        status: 200,
        body: {
          getReader: () => ({
            read: async () => ({ done: chunks.length === 0, value: chunks.shift() }),
            cancel: async () => undefined,
          }),
        },
      };
    });
    const previousFetch = Object.getOwnPropertyDescriptor(globalThis, 'fetch');
    Object.defineProperty(globalThis, 'fetch', { value: fetch, configurable: true });
    try {
      const el = mountReader({
        'server-url': 'https://voice.example/',
        target: '.entry-content',
        rate: '1.5',
      });
      const audio = new InMemoryAudioOutput();
      el.createAudioOutput = () => audio;
      const renderedFrames = (segmentIndex: number) =>
        audio.queued
          .filter((item) => item.segmentIndex === segmentIndex)
          .reduce((frames, { chunk }) => frames + Math.ceil(chunk.samples.length / audio.rate), 0);

      await el.ready;
      expect(el.activeEngine?.kind).toBe('moss-server');
      await el.play();
      await new Promise<void>((resolve) => setTimeout(resolve, 0));
      expect(renderedFrames(0)).toBe(framesAtNormalSpeed / 1.5);
      expect(renderedFrames(1)).toBe(framesAtNormalSpeed / 1.5);
      audio.finishSegment(0);

      el.rate = 0.75;
      expect(el.state).toBe('playing');
      expect(el.progress.segment).toBe(1);
      expect(renderedFrames(1)).toBe(framesAtNormalSpeed / 0.75);
      expect(requestedSpeeds).toEqual([1, 1]);
      audio.finishSegment(1);
      expect(el.state).toBe('ended');
    } finally {
      if (previousFetch) Object.defineProperty(globalThis, 'fetch', previousFetch);
      else Reflect.deleteProperty(globalThis, 'fetch');
    }
  });

  it.each([
    { scenario: 'respaldo permitido', fallback: undefined, servedFirstSegment: false },
    { scenario: 'respaldo deshabilitado', fallback: 'none', servedFirstSegment: false },
    { scenario: 'audio ya entregado', fallback: undefined, servedFirstSegment: true },
  ])('maneja el POST 503 con $scenario', async ({ fallback, servedFirstSegment }) => {
    const serverUrl = 'https://voice.example/';
    const firstSegment = 'Primera entrada';
    const localVoice: SystemVoice = {
      name: 'Sabina',
      voiceURI: 'sabina',
      lang: 'es-MX',
      localService: true,
      default: false,
    };
    const remoteVoice = { ...localVoice, name: 'Remota', localService: false, default: true };
    const speak = jest.fn((utterance: UtteranceLike) => queueMicrotask(() => utterance.onend?.()));
    const getVoices = jest.fn(() => [remoteVoice, localVoice]);
    Object.defineProperty(globalThis, 'speechSynthesis', {
      value: { getVoices, speak, cancel: jest.fn() },
      configurable: true,
    });
    Object.defineProperty(globalThis, 'SpeechSynthesisUtterance', {
      value: class {
        constructor(readonly text: string) {}
      },
      configurable: true,
    });
    const posts: string[] = [];
    const fetch = jest.fn(async (_url: string, init?: RequestInit) => {
      if (init?.method === 'HEAD') return { status: 200 };
      if (init?.method === 'GET') return { ok: true, json: async () => ({ voices: ['server'] }) };
      expect(init?.method).toBe('POST');
      posts.push(JSON.parse(String(init?.body)).input);
      if (!servedFirstSegment || posts.length > 1) return { ok: false, status: 503 };
      const chunks = [Uint8Array.of(0, 64)];
      return {
        ok: true,
        status: 200,
        body: {
          getReader: () => ({
            read: async () => ({ done: chunks.length === 0, value: chunks.shift() }),
            cancel: async () => undefined,
          }),
        },
      };
    });
    const previousFetch = Object.getOwnPropertyDescriptor(globalThis, 'fetch');
    Object.defineProperty(globalThis, 'fetch', { value: fetch, configurable: true });
    try {
      const el = mountReader({
        'server-url': serverUrl,
        target: '.entry-content',
        ...(fallback ? { fallback } : {}),
      });
      const audio = new InMemoryAudioOutput();
      const enqueue = jest.spyOn(audio, 'enqueue');
      el.createAudioOutput = () => audio;
      const events: CustomEvent[] = [];
      const errors: CustomEvent[] = [];
      el.addEventListener('article-voice:fallback', (event) => events.push(event as CustomEvent));
      el.addEventListener('article-voice:error', (event) => errors.push(event as CustomEvent));
      const notice = el.shadowRoot?.querySelector<HTMLElement>('[part="meta"]');

      await el.ready;
      expect(fetch).toHaveBeenNthCalledWith(
        1,
        serverUrl,
        expect.objectContaining({ method: 'HEAD' }),
      );
      expect(el.activeEngine).toEqual({ kind: 'moss-server', fallback: false });
      expect(notice?.hidden).toBe(true);
      await el.play();
      await new Promise<void>((resolve) => setTimeout(resolve, 0));
      expect(posts[0]).toBe(firstSegment);
      expect(posts).toHaveLength(servedFirstSegment ? 2 : 1);

      if (fallback === 'none' || servedFirstSegment) {
        expect(el.state).toBe('error');
        expect(errors.map(({ detail }) => detail.code)).toEqual(['AV_SERVER_ERROR']);
        expect(el.activeEngine).toEqual({ kind: 'moss-server', fallback: false });
        expect(events).toHaveLength(0);
        expect(notice?.hidden).toBe(true);
        expect(getVoices).not.toHaveBeenCalled();
        expect(speak).not.toHaveBeenCalled();
        expect(enqueue).toHaveBeenCalledTimes(servedFirstSegment ? 1 : 0);
      } else {
        expect(speak.mock.calls[0]?.[0]).toMatchObject({ text: firstSegment, voice: localVoice });
        expect(el.activeEngine).toEqual({ kind: 'web-speech', fallback: true });
        expect(el.voices.map(({ id }) => id)).toEqual(['sabina-es-mx']);
        expect(events.map(({ detail }) => detail)).toEqual([
          {
            from: 'moss-server',
            to: 'web-speech',
            reason: 'server-synthesis-failed',
            label: 'voz del sistema',
          },
        ]);
        expect(notice?.hidden).toBe(false);
        expect(notice?.textContent).toBe('Se usa la voz del sistema');
        expect(errors).toHaveLength(0);
      }
    } finally {
      if (previousFetch) Object.defineProperty(globalThis, 'fetch', previousFetch);
      else Reflect.deleteProperty(globalThis, 'fetch');
    }
  });

  it.each([
    { stall: 'cabeceras', action: 'respaldo' },
    { stall: 'PCM', action: 'respaldo' },
    { stall: 'cabeceras', action: 'reintento' },
    { stall: 'PCM', action: 'reintento' },
    { stall: 'cabeceras', action: 'stop' },
    { stall: 'PCM', action: 'stop' },
  ])('maneja la espera de $stall con $action', async ({ stall, action }) => {
    jest.useFakeTimers({ doNotFake: ['queueMicrotask'] });
    const serverUrl = 'https://voice.example/';
    const localVoice: SystemVoice = {
      name: 'Sabina',
      voiceURI: 'sabina',
      lang: 'es-MX',
      localService: true,
      default: true,
    };
    const speak = jest.fn((utterance: UtteranceLike) => queueMicrotask(() => utterance.onend?.()));
    Object.defineProperty(globalThis, 'speechSynthesis', {
      value: { getVoices: () => [localVoice], speak, cancel: jest.fn() },
      configurable: true,
    });
    Object.defineProperty(globalThis, 'SpeechSynthesisUtterance', {
      value: class {
        constructor(readonly text: string) {}
      },
      configurable: true,
    });
    const posts: AbortSignal[] = [];
    const fetch = jest.fn(async (_url: string, init: RequestInit) => {
      if (init.method === 'HEAD') return { status: 200 };
      if (init.method === 'GET') return { ok: true, json: async () => ({ voices: ['server'] }) };
      const signal = init.signal!;
      posts.push(signal);
      const waitForAbort = () =>
        new Promise<never>((_resolve, reject) => {
          signal.addEventListener('abort', () => reject(new DOMException('', 'AbortError')), {
            once: true,
          });
        });
      const chunks = [Uint8Array.of(0, 64)];
      const read =
        posts.length > 1
          ? async () => ({ done: chunks.length === 0, value: chunks.shift() })
          : waitForAbort;
      if (posts.length === 1 && stall === 'cabeceras') return waitForAbort();
      return {
        ok: true,
        status: 200,
        body: { getReader: () => ({ read, cancel: async () => {} }) },
      };
    });
    const previousFetch = Object.getOwnPropertyDescriptor(globalThis, 'fetch');
    Object.defineProperty(globalThis, 'fetch', { value: fetch, configurable: true });
    try {
      const el = mountReader({
        'server-url': serverUrl,
        target: '.entry-content',
        ...(action === 'reintento' ? { fallback: 'none' } : {}),
      });
      const audio = new InMemoryAudioOutput();
      const enqueue = jest.spyOn(audio, 'enqueue');
      el.createAudioOutput = () => audio;
      const fallback = jest.fn();
      const error = jest.fn();
      el.addEventListener('article-voice:fallback', fallback);
      el.addEventListener('article-voice:error', error);

      await el.play();
      expect(el.activeEngine).toEqual({ kind: 'moss-server', fallback: false });
      expect(posts).toHaveLength(1);
      await jest.advanceTimersByTimeAsync(DEFAULT_FIRST_PCM_TIMEOUT_MS - 1);
      expect(posts[0]?.aborted).toBe(false);
      expect(fallback).not.toHaveBeenCalled();
      expect(error).not.toHaveBeenCalled();

      if (action === 'stop') {
        el.stop();
        expect(posts[0]?.aborted).toBe(true);
      }
      await jest.advanceTimersByTimeAsync(1);
      expect(posts[0]?.aborted).toBe(true);

      if (action === 'respaldo') {
        expect(fallback).toHaveBeenCalledTimes(1);
        expect(fallback).toHaveBeenCalledWith(
          expect.objectContaining({
            detail: expect.objectContaining({ reason: 'server-synthesis-failed' }),
          }),
        );
        expect(el.activeEngine).toEqual({ kind: 'web-speech', fallback: true });
        expect(speak.mock.calls[0]?.[0]).toMatchObject({
          text: 'Primera entrada',
          voice: localVoice,
        });
        expect(error).not.toHaveBeenCalled();
      } else {
        expect(fallback).not.toHaveBeenCalled();
        expect(speak).not.toHaveBeenCalled();
        if (action === 'stop') {
          expect(el.state).toBe('idle');
          expect(error).not.toHaveBeenCalled();
        } else {
          expect(el.state).toBe('error');
          expect(error).toHaveBeenCalledTimes(1);
          expect(error).toHaveBeenCalledWith(
            expect.objectContaining({
              detail: expect.objectContaining({ code: 'AV_SERVER_ERROR' }),
            }),
          );
          await el.play();
          await jest.advanceTimersByTimeAsync(0);
          expect(posts.length).toBeGreaterThan(1);
          expect(el.state).toBe('playing');
          expect(enqueue).toHaveBeenCalledWith(
            0,
            { samples: Float32Array.of(0.5), sampleRate: 48000 },
            true,
          );
          expect(error).toHaveBeenCalledTimes(1);
          expect(fallback).not.toHaveBeenCalled();
        }
      }
    } finally {
      if (previousFetch) Object.defineProperty(globalThis, 'fetch', previousFetch);
      else Reflect.deleteProperty(globalThis, 'fetch');
      jest.useRealTimers();
    }
  });

  it.each(['reintento', 'stop', 'salto'])(
    'maneja la inactividad tras recibir PCM con %s',
    async (action) => {
      jest.useFakeTimers();
      const posts: { text: string; signal: AbortSignal }[] = [];
      const fetch = jest.fn(async (_url: string, init: RequestInit) => {
        if (init.method === 'HEAD') return { status: 200 };
        if (init.method === 'GET') return { ok: true, json: async () => ({ voices: ['server'] }) };
        const signal = init.signal!;
        posts.push({ text: JSON.parse(String(init.body)).input, signal });
        const stalls = posts.length === 2;
        const chunks = [Uint8Array.of(0, 64)];
        if (stalls) chunks.push(Uint8Array.of(0, 32));
        const read = async () => {
          const value = chunks.shift();
          if (value) return { done: false, value };
          if (!stalls) return { done: true };
          return new Promise<never>((_resolve, reject) => {
            signal.addEventListener('abort', () => reject(new DOMException('', 'AbortError')), {
              once: true,
            });
          });
        };
        return {
          ok: true,
          status: 200,
          body: { getReader: () => ({ read, cancel: async () => {} }) },
        };
      });
      const previousFetch = Object.getOwnPropertyDescriptor(globalThis, 'fetch');
      Object.defineProperty(globalThis, 'fetch', { value: fetch, configurable: true });
      try {
        const el = mountReader({
          'server-url': 'https://voice.example/',
          target: '.entry-content',
        });
        const audio = new InMemoryAudioOutput();
        const nextAudio = new InMemoryAudioOutput();
        el.createAudioOutput = jest.fn().mockReturnValueOnce(audio).mockReturnValue(nextAudio);
        const fallback = jest.fn();
        const error = jest.fn();
        el.addEventListener('article-voice:fallback', fallback);
        el.addEventListener('article-voice:error', error);

        await el.play();
        await jest.advanceTimersByTimeAsync(DEFAULT_PCM_IDLE_TIMEOUT_MS - 1);
        expect(posts).toHaveLength(2);
        expect(audio.queued.map(({ segmentIndex, last }) => [segmentIndex, last])).toEqual([
          [0, true],
          [1, false],
        ]);
        audio.finishSegment(0);
        expect(el.progress.segment).toBe(1);
        expect(posts[1]?.signal.aborted).toBe(false);

        if (action === 'stop') el.stop();
        if (action === 'salto') el.previous();
        await jest.advanceTimersByTimeAsync(1);

        if (action === 'reintento') {
          expect(posts[1]?.signal.reason).toMatchObject({ code: 'AV_SERVER_ERROR' });
          expect(el.state).toBe('error');
          expect(el.progress.segment).toBe(1);
          expect(error).toHaveBeenCalledTimes(1);
          expect(error).toHaveBeenCalledWith(
            expect.objectContaining({
              detail: expect.objectContaining({ code: 'AV_SERVER_ERROR' }),
            }),
          );

          await el.play();
          await jest.advanceTimersByTimeAsync(0);
          expect(posts[2]?.text).toBe(posts[1]?.text);
          expect(el.state).toBe('playing');
          expect(el.progress.segment).toBe(1);
          expect(nextAudio.queued[0]).toMatchObject({ segmentIndex: 1, last: true });
          expect(error).toHaveBeenCalledTimes(1);
        } else {
          expect(posts[1]?.signal.reason).toMatchObject({ code: 'AV_ABORTED' });
          expect(error).not.toHaveBeenCalled();
          if (action === 'salto') {
            expect(el.state).toBe('playing');
            expect(el.progress.segment).toBe(0);
            expect(posts[2]?.text).toBe(posts[0]?.text);
          } else {
            expect(el.state).toBe('idle');
            expect(posts).toHaveLength(2);
          }
        }
        expect(el.activeEngine).toEqual({ kind: 'moss-server', fallback: false });
        expect(fallback).not.toHaveBeenCalled();
      } finally {
        document.body.replaceChildren();
        if (previousFetch) Object.defineProperty(globalThis, 'fetch', previousFetch);
        else Reflect.deleteProperty(globalThis, 'fetch');
        jest.useRealTimers();
      }
    },
  );

  it.each([
    { attribute: null, saved: null, expected: 'paulina-natural-es-mx' },
    { attribute: 'voz-quitada', saved: null, expected: 'paulina-natural-es-mx' },
    { attribute: 'sabina-es-mx', saved: null, expected: 'sabina-es-mx' },
    { attribute: null, saved: 'sabina-es-mx', expected: 'sabina-es-mx' },
  ])('selecciona $expected con atributo $attribute y preferencia $saved', async (testCase) => {
    const { attribute, saved, expected } = testCase;
    const sabina: SystemVoice = {
      name: 'Sabina',
      voiceURI: 'sabina',
      lang: 'es-MX',
      localService: true,
      default: true,
    };
    const natural = { ...sabina, name: 'Paulina (Natural)', voiceURI: 'paulina', default: false };
    const speak = jest.fn((utterance: UtteranceLike) => queueMicrotask(() => utterance.onend?.()));
    Object.defineProperty(globalThis, 'speechSynthesis', {
      value: { getVoices: () => [sabina, natural], speak, cancel: jest.fn() },
      configurable: true,
    });
    Object.defineProperty(globalThis, 'SpeechSynthesisUtterance', {
      value: class {
        constructor(readonly text: string) {}
      },
      configurable: true,
    });

    defineArticleVoice();
    const article = document.createElement('article');
    article.id = 'post';
    article.textContent = 'Un artículo breve para escuchar con las voces locales del navegador.';
    const el = document.createElement('article-voice') as ArticleVoiceElement;
    el.setAttribute('for', article.id);
    el.setAttribute('lang', 'es');
    el.setAttribute('min-words', '10');
    if (attribute) el.setAttribute('voice', attribute);
    if (saved) localStorage.setItem(PREFERENCES_KEY, JSON.stringify({ voice: saved }));
    el.createAudioOutput = () => new InMemoryAudioOutput();
    document.body.append(article, el);
    await el.ready;
    await el.play();

    expect(el.activeEngine?.kind).toBe('web-speech');
    expect(el.voices.map(({ id }) => id)).toEqual(['paulina-natural-es-mx', 'sabina-es-mx']);
    expect(el.shadowRoot?.querySelector<HTMLSelectElement>('select[part="voice"]')?.value).toBe(
      expected,
    );
    expect(speak.mock.calls[0]?.[0].voice).toBe(expected === 'sabina-es-mx' ? sabina : natural);
  });
});
