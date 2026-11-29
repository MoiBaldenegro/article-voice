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
