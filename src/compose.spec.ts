/**
 * @jest-environment jsdom
 */
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { InMemoryAudioOutput } from '../libs/reader/src/core/domain/outbound/testing/InMemoryAudioOutput.js';
import { defineArticleVoice, ComposedArticleVoiceElement } from './compose.js';
import type { SystemVoice, UtteranceLike } from './infrastructure/engines/WebSpeechEngine.js';
import { createHttpServerProbe } from './infrastructure/net/HttpServerProbe.js';
import type { ArticleVoiceElement } from './ui/ArticleVoiceElement.js';
import { PREFERENCES_KEY } from './ui/preferences.js';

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
