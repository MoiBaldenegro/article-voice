// <article-voice>: plantilla (play/pausa/detener), atributos → configuración, métodos, eventos y
// propiedades de solo lectura (docs/…/contrato-api-publica). `ui` no importa infraestructura: los
// adaptadores (fuente del DOM, motores, salida de audio) los inyecta `src/compose.ts` o las pruebas.

import {
  Article,
  DEFAULT_MIN_WORDS,
  DetectArticle,
  DomainError,
  EngineKind,
  HttpsUrl,
  MinWords,
  PlaybackRate,
  SelectEngine,
  type ArticleSource,
  type AudioOutput,
  type DeviceCapabilities,
  type FallbackEvent,
  type SegmentHighlighter,
  type SelectEngineOutput,
  type ServerProbe,
  type SpeechEngine,
} from '../../libs/reader/src/core-api.js';
import { localStoragePreferences, type PreferencesStore } from './preferences.js';
import type { Playback } from './Playback.js';
import { browserAdapters } from './browser-adapters.js';

import { messagesFor, resolveUiLanguage } from './i18n/index.js';

const STYLES = `
:host { display: inline-block; font-family: var(--av-font, system-ui, sans-serif); color: var(--av-text, #1a1a1a); }
:host([hidden]) { display: none; }
[part="root"] { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; min-height: 44px; padding: 4px 8px; background: var(--av-surface, #fff); border: 1px solid var(--av-border, #d0d0d0); border-radius: var(--av-radius, 8px); }
[part="controls"] { display: flex; flex-wrap: wrap; gap: 8px; }
button, select { min-height: 36px; font: inherit; border-radius: var(--av-radius, 8px); }
button { padding: 0 14px; color: #fff; background: var(--av-accent, #0b5fff); border: 0; cursor: pointer; }
button:hover:not(:disabled) { background: var(--av-accent-hover, #0847c4); }
button:disabled { opacity: 0.6; cursor: not-allowed; }
button:focus-visible, select:focus-visible { outline: 2px solid var(--av-accent, #0b5fff); outline-offset: 2px; }
button:focus-visible { box-shadow: 0 0 0 4px var(--av-surface, #fff); }
[hidden] { display: none !important; }
label { display: inline-flex; align-items: center; gap: 4px; font-size: 0.875rem; }
select { color: inherit; background: var(--av-surface, #fff); border: 1px solid var(--av-border, #d0d0d0); }
[part="progress"], [part="meta"], [part="error"] { margin: 0; font-size: 0.875rem; }
[part="progress"], [part="meta"] { color: var(--av-text-secondary, #595959); }
[part="error"] { color: #b00020; }
.sr-only { position: absolute; width: 1px; height: 1px; margin: -1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; border: 0; }
@media (prefers-reduced-motion: reduce) { * { transition: none !important; animation: none !important; } }
`;

const RATE_OPTIONS = [0.75, 1, 1.25, 1.5, 1.75, 2];

export const FALLBACK_EVENT = 'article-voice:fallback';

export interface ActiveEngine {
  readonly kind: SelectEngineOutput['kind'];
  readonly fallback: boolean;
}

export type ArticleVoiceState = 'idle' | 'preparing' | 'playing' | 'paused' | 'ended' | 'error';

export interface ArticleVoiceArticleInfo {
  readonly title?: string;
  readonly language: string;
  readonly words: number;
  readonly durationMs: number;
}

export interface ArticleVoiceProgress {
  readonly segment: number;
  readonly segments: number;
  readonly remainingMs: number;
}

/** Lo que recibe la fábrica de motores: el motor elegido y las opciones de los atributos. */
export interface EngineRequest {
  readonly kind: ActiveEngine['kind'];
  readonly serverUrl?: string;
  readonly modelUrl?: string;
  readonly ortWasmUrl?: string;
  readonly workerUrl?: string;
  readonly language: string;
  readonly rate: number;
}

/** Subconjunto de `navigator.mediaSession` que usa el elemento (inyectable en pruebas). */
export interface MediaSessionLike {
  metadata: unknown;
  playbackState: string;
  setActionHandler(action: string, handler: (() => void) | null): void;
}

const EMPTY_SOURCE: ArticleSource = { candidates: () => [], extract: () => undefined };

// Importar el paquete en SSR/Node no debe fallar: sin DOM la clase queda inerte.
const BaseElement = (
  typeof HTMLElement === 'undefined' ? class {} : HTMLElement
) as typeof HTMLElement;

export class ArticleVoiceElement extends BaseElement {
  static readonly observedAttributes = [
    'for',
    'target',
    'lang',
    'engine',
    'fallback',
    'server-url',
    'model-url',
    'ort-wasm-url',
    'worker-url',
    'voice',
    'rate',
    'min-words',
    'no-highlight',
    'confirm-download',
  ];

  /** Inyectados por la composición (`src/compose.ts`) o por las pruebas. */
  probe: ServerProbe = async () => false;
  capabilities: DeviceCapabilities = {
    detect: async () => ({
      webgpu: false,
      wasmThreads: false,
      estimatedMemoryMb: undefined,
      speechSynthesis: false,
    }),
  };
  articleSource: ArticleSource = EMPTY_SOURCE;
  createEngine: ((request: EngineRequest) => SpeechEngine) | undefined;
  createAudioOutput: (() => AudioOutput) | undefined;
  /** Disponibilidad del adaptador en la composición. */
  protected readonly mossBrowserAvailable: boolean = true;
  /** Resalta el segmento en lectura; sin él (o con `no-highlight`) no se resalta nada. */
  highlighter: SegmentHighlighter | undefined;
  /** D�nde se recuerdan velocidad y voz; por defecto localStorage (tolerante a fallos). */
  preferences: PreferencesStore = localStoragePreferences;

  /** Media Session (teclas multimedia, pantalla de bloqueo); por defecto `navigator.mediaSession`. */
  mediaSession: MediaSessionLike | null | undefined;

  #playback: Playback | undefined;
  #active: ActiveEngine | null = null;
  #article: Article | null = null;
  #durationMs = 0;
  #state: ArticleVoiceState = 'idle';
  #run = 0;
  #loadingPlayback: object | undefined;
  #parts: {
    root: HTMLElement;
    controls: HTMLElement;
    meta: HTMLElement;
    play: HTMLButtonElement;
    pause: HTMLButtonElement;
    stop: HTMLButtonElement;
    progress: HTMLElement;
    live: HTMLElement;
    alert: HTMLElement;
    speed: HTMLSelectElement;
    speedLabel: HTMLLabelElement;
    voiceSelect: HTMLSelectElement;
    voiceLabel: HTMLLabelElement;
  } | null = null;
  #prefRate: number | undefined;
  #prefVoice: string | undefined;
  #errorCode: string | undefined;
  #announced: ArticleVoiceState | null = null;

  /** Resuelve cuando termina la selección de motor y la detección en curso (útil en pruebas). */
  ready: Promise<void> = Promise.resolve();

  // ── Propiedades de solo lectura ──────────────────────────────────────────────────────
  get activeEngine(): ActiveEngine | null {
    return this.#active;
  }
  get state(): ArticleVoiceState {
    return this.#state;
  }
  get article(): ArticleVoiceArticleInfo | null {
    const a = this.#article;
    if (!a) return null;
    return {
      ...(a.title !== undefined ? { title: a.title } : {}),
      language: a.language.value,
      words: a.wordCount,
      durationMs: this.#durationMs,
    };
  }
  get progress(): ArticleVoiceProgress {
    return (
      this.#playback?.progress(this.#durationMs) ?? {
        segment: 0,
        segments: 0,
        remainingMs: this.#durationMs,
      }
    );
  }

  get voices(): ReadonlyArray<{ id: string; name: string; languages: string[] }> {
    return this.#article ? (this.#playback?.voices(this.#article.language.value) ?? []) : [];
  }

  get htmlFor(): string | null {
    return this.getAttribute('for');
  }
  set htmlFor(v: string | null) {
    this.#reflect('for', v);
  }
  get target(): string | null {
    return this.getAttribute('target');
  }
  set target(v: string | null) {
    this.#reflect('target', v);
  }
  get engine(): string {
    return this.getAttribute('engine') ?? 'auto';
  }
  set engine(v: string) {
    this.#reflect('engine', v);
  }
  get fallback(): string {
    return this.getAttribute('fallback') ?? 'web-speech';
  }
  set fallback(v: string) {
    this.#reflect('fallback', v);
  }
  get serverUrl(): string | null {
    return this.getAttribute('server-url');
  }
  set serverUrl(v: string | null) {
    this.#reflect('server-url', v);
  }
  get modelUrl(): string | null {
    return this.getAttribute('model-url');
  }
  set modelUrl(v: string | null) {
    this.#reflect('model-url', v);
  }
  get ortWasmUrl(): string | null {
    return this.getAttribute('ort-wasm-url');
  }
  set ortWasmUrl(v: string | null) {
    this.#reflect('ort-wasm-url', v);
  }
  get workerUrl(): string | null {
    return this.getAttribute('worker-url');
  }
  set workerUrl(v: string | null) {
    this.#reflect('worker-url', v);
  }
  get voice(): string | null {
    return this.getAttribute('voice');
  }
  set voice(v: string | null) {
    this.#reflect('voice', v);
  }
  get rate(): number {
    try {
      return this.#parseRate().value;
    } catch {
      return PlaybackRate.DEFAULT.value;
    }
  }
  set rate(v: number) {
    this.setAttribute('rate', String(v));
  }
  get minWords(): number {
    try {
      return this.#parseMinWords().value;
    } catch {
      return DEFAULT_MIN_WORDS;
    }
  }
  set minWords(v: number) {
    this.setAttribute('min-words', String(v));
  }
  get noHighlight(): boolean {
    return this.hasAttribute('no-highlight');
  }
  set noHighlight(v: boolean) {
    this.toggleAttribute('no-highlight', Boolean(v));
  }
  get confirmDownload(): string {
    return this.getAttribute('confirm-download') ?? 'always';
  }
  set confirmDownload(v: string) {
    this.#reflect('confirm-download', v);
  }

  // ── Ciclo de vida ────────────────────────────────────────────────────────────────────
  connectedCallback(): void {
    if (!this.shadowRoot) this.#buildTemplate();
    const prefs = this.preferences.load();
    this.#prefRate = prefs.rate !== undefined ? this.#validRate(prefs.rate) : undefined;
    this.#prefVoice = prefs.voice;
    this.#syncSpeed();
    this.#syncUi();
    this.ready = this.#setup();
  }

  disconnectedCallback(): void {
    if (this.#loadingPlayback) this.stop();
    this.#playback?.disconnect();
    this.highlighter?.clear();
  }

  attributeChangedCallback(name: string, oldValue: string | null, value: string | null): void {
    if (oldValue === value || !this.isConnected || !this.shadowRoot) return;
    if (name === 'rate') {
      this.#prefRate = undefined; // un cambio expl�cito del atributo manda sobre lo recordado
      this.#applyRate();
      return;
    }
    if (name === 'no-highlight') {
      this.#playback?.syncHighlight(this.#state);
      return;
    }
    if (name === 'voice' || name === 'confirm-download') return;
    this.ready = this.#setup();
  }

  // ── Métodos ──────────────────────────────────────────────────────────────────────────
  /** Resuelve al empezar a sonar. Rechaza con el error del dominio (también emitido). */
  async play(): Promise<void> {
    await this.ready;
    if (this.#playback?.resume()) return;
    try {
      if (!this.#article) this.#detect();
      if (this.#loadingPlayback || this.#state === 'preparing') return;
      const article = this.#article;
      const playback = this.#playback ?? (await this.#loadPlayback(!!article && !!this.#active));
      await playback?.start(article);
    } catch (error) {
      const detail = toErrorDetail(error);
      this.#errorCode = detail.code;
      this.#emit('error', detail);
      this.#setState('error');
      throw error;
    }
  }

  pause(): void {
    this.#playback?.pause();
  }

  stop(): void {
    if (this.#loadingPlayback) {
      this.#loadingPlayback = undefined;
      this.#setState('idle');
    } else {
      this.#playback?.stop();
    }
  }

  next(): void {
    this.#playback?.step(1);
  }

  previous(): void {
    this.#playback?.step(-1);
  }

  /** Vuelve a detectar el artículo (contenido cargado después). */
  async refresh(): Promise<void> {
    this.#detect();
    this.ready = Promise.resolve();
  }

  // ── Interno ──────────────────────────────────────────────────────────────────────────
  async #loadPlayback(canPlay: boolean): Promise<Playback | undefined> {
    const loading = {};
    this.#loadingPlayback = loading;
    if (canPlay) this.#setState('preparing');
    try {
      const [{ createPlayback }, adapters] = await Promise.all([
        import('./Playback.js'),
        browserAdapters.get(this)?.playback(),
      ]);
      if (this.#loadingPlayback !== loading) return;
      this.#playback = createPlayback(this, adapters, {
        rate: () => this.#effectiveRate(),
        preferredVoice: () => this.#prefVoice,
        voiceControls: () => this.#parts,
        fallback: (active) => {
          this.#active = active;
          this.#syncUi();
        },
        setState: (state) => this.#setState(state),
        emit: (type, detail) => this.#emit(type, detail),
        reportError: (error) => this.#emit('error', toErrorDetail(error)),
        error: (code) => {
          this.#errorCode = code;
        },
      });
      return this.#playback;
    } catch (error) {
      if (this.#loadingPlayback === loading) throw error;
    } finally {
      if (this.#loadingPlayback === loading) this.#loadingPlayback = undefined;
    }
  }

  #reflect(name: string, value: string | null): void {
    if (value === null) this.removeAttribute(name);
    else this.setAttribute(name, value);
  }

  #buildTemplate(): void {
    const root = this.attachShadow({ mode: 'open' });
    const doc = this.ownerDocument;
    function part<K extends keyof HTMLElementTagNameMap>(tag: K, name: string) {
      const el = doc.createElement(tag);
      el.setAttribute('part', name);
      return el;
    }
    const style = doc.createElement('style');
    style.textContent = STYLES;
    const wrapper = part('div', 'root');
    const controls = part('div', 'controls');
    controls.setAttribute('role', 'group');
    const button = (name: string, click: () => void) => {
      const el = part('button', name);
      el.type = 'button';
      el.addEventListener('click', click);
      return el;
    };
    const play = button('play', () => void this.play().catch(() => undefined));
    const pause = button('pause', () => this.pause());
    const stop = button('stop', () => this.stop());
    const progress = part('div', 'progress');
    const meta = part('p', 'meta');
    meta.hidden = true;
    // Región en vivo siempre presente: anuncia cada cambio de estado una sola vez.
    const live = doc.createElement('div');
    live.setAttribute('role', 'status');
    live.setAttribute('aria-live', 'polite');
    live.setAttribute('aria-atomic', 'true');
    live.className = 'sr-only';
    const alert = part('p', 'error');
    alert.hidden = true;
    const speed = part('select', 'speed');
    for (const v of RATE_OPTIONS) speed.append(new Option(`${v}×`, String(v)));
    speed.addEventListener('change', () => this.#chooseRate(Number(speed.value)));
    const voiceSelect = part('select', 'voice');
    voiceSelect.addEventListener('change', () => this.#chooseVoice(voiceSelect.value));
    const label = (name: string, select: HTMLSelectElement) => {
      const el = part('label', name);
      el.append(doc.createElement('span'), select);
      return el;
    };
    const speedLabel = label('speed-label', speed);
    const voiceLabel = label('voice-label', voiceSelect);
    voiceLabel.hidden = true;
    controls.append(play, pause, stop);
    wrapper.append(controls, speedLabel, voiceLabel, progress, meta, alert, live);
    root.append(style, wrapper);
    this.#parts = {
      root: wrapper,
      controls,
      meta,
      play,
      pause,
      stop,
      progress,
      live,
      alert,
      speed,
      speedLabel,
      voiceSelect,
      voiceLabel,
    };
  }

  async #setup(): Promise<void> {
    const run = ++this.#run;
    await this.#selectEngine(run);
    if (run !== this.#run) return;
    if (this.articleSource !== EMPTY_SOURCE || browserAdapters.has(this)) this.#detect(run);
  }

  async #selectEngine(run: number): Promise<void> {
    this.#active = null;
    this.#syncUi();
    try {
      const engine = this.#option(() => EngineKind.from(this.getAttribute('engine') ?? 'auto'));
      const fallback = this.getAttribute('fallback') === 'none' ? 'none' : 'web-speech';
      const rawUrl = this.getAttribute('server-url');
      const serverUrl = rawUrl
        ? this.#option(() => HttpsUrl.of(rawUrl, 'server-url').value)
        : undefined;

      const events: FallbackEvent[] = [];
      const out = await new SelectEngine(this.capabilities, this.probe, (e) =>
        events.push(e),
      ).execute({
        engine: engine ?? EngineKind.DEFAULT,
        serverUrl,
        mossBrowserAvailable: this.mossBrowserAvailable,
        fallback,
      });
      if (run !== this.#run) return; // llegó una selección más nueva
      this.#active = { kind: out.kind, fallback: out.fallback };
      this.#syncUi();
      for (const detail of events) this.#emit('fallback', detail);
    } catch (error) {
      if (run !== this.#run) return;
      this.#emit('error', toErrorDetail(error));
    }
  }

  #detect(run = this.#run): void {
    try {
      const adapters = browserAdapters.get(this);
      if (adapters && this.articleSource === EMPTY_SOURCE) this.articleSource = adapters.content();
      if (run !== this.#run) return;
      const minWords = this.#option(() => this.#parseMinWords()) ?? MinWords.of(DEFAULT_MIN_WORDS);
      const rate = this.#effectiveRateFromAttribute();
      const explicitId = this.getAttribute('for') ?? undefined;
      const target = this.target;
      const lang = this.getAttribute('lang') || undefined;
      const out = new DetectArticle(this.articleSource).execute({
        ...(explicitId ? { explicitId } : {}),
        ...(target !== null ? { target } : {}),
        minWords,
        rate,
        ...(lang ? { language: lang } : {}),
      });
      this.#article = out.article;
      this.#durationMs = out.estimatedDurationMs;
      this.#syncUi();
      if (out.warnings.length > 0) {
        this.#emit('error', {
          code: 'AV_INPUT_TOO_LARGE',
          message: 'El artículo supera el límite y se recortó',
        });
      }
      this.#emit('ready', { article: this.article });
    } catch (error) {
      if (run !== this.#run) return;
      this.#article = null;
      this.#durationMs = 0;
      this.#syncUi();
      this.#emit('error', toErrorDetail(error));
    }
  }

  #setState(state: ArticleVoiceState): void {
    const previous = this.#state;
    if (state !== previous) {
      this.#state = state;
      this.#playback?.syncMediaSession(state);
    }
    this.#syncUi();
    if (state !== previous) this.#emit('statechange', { state, previous });
  }

  #applyRate(): void {
    const rate = this.#effectiveRate();
    this.#syncSpeed();
    this.#playback?.setRate(rate);
  }

  #parseMinWords(): MinWords {
    return MinWords.from(this.getAttribute('min-words') ?? DEFAULT_MIN_WORDS);
  }

  #parseRate(): PlaybackRate {
    const raw = this.getAttribute('rate');
    return raw === null ? PlaybackRate.DEFAULT : PlaybackRate.from(raw);
  }

  #validRate(v: number): number | undefined {
    try {
      return PlaybackRate.from(v).value;
    } catch {
      return undefined; // valor recordado fuera de RN-08: se ignora sin error
    }
  }

  /** Lo recordado manda sobre el atributo; un atributo inv�lido emite AV_INVALID_OPTION. */
  #effectiveRate(): PlaybackRate {
    if (this.#prefRate !== undefined) return PlaybackRate.from(this.#prefRate);
    return this.#effectiveRateFromAttribute();
  }

  #effectiveRateFromAttribute(): PlaybackRate {
    return this.#option(() => this.#parseRate()) ?? PlaybackRate.DEFAULT;
  }

  #chooseRate(value: number): void {
    const rate = this.#validRate(value);
    if (rate === undefined) return;
    this.#prefRate = rate;
    this.preferences.save({ rate });
    this.#applyRate();
  }

  #chooseVoice(value: string): void {
    if (value === '') return;
    this.#prefVoice = value; // se aplica en la siguiente narraci�n
    this.preferences.save({ voice: value });
  }

  #syncSpeed(): void {
    const speed = this.#parts?.speed;
    if (!speed) return;
    const current = this.#prefRate ?? this.rate;
    speed.value = String(current);
  }

  /** Un atributo inválido emite AV_INVALID_OPTION y se usa el valor por defecto. */
  #option<T>(parse: () => T): T | undefined {
    try {
      return parse();
    } catch (error) {
      this.#emit('error', toErrorDetail(error));
      return undefined;
    }
  }

  #syncUi(): void {
    const p = this.#parts;
    if (!p) return;
    const language = resolveUiLanguage(
      this.#article?.language.value,
      this.getAttribute('lang'),
      this.ownerDocument.documentElement.lang,
    );
    const t = messagesFor(language);
    const s = this.#state;
    const fallback = this.#active?.fallback === true;
    p.meta.textContent = fallback ? t.fallback : '';
    p.meta.hidden = !fallback;
    const playing = s === 'playing';
    const preparing = s === 'preparing';
    p.play.hidden = playing || preparing;
    p.play.disabled = !this.#article || !this.#active;
    p.play.textContent = s === 'paused' ? t.resume : t.play;
    p.pause.textContent = t.pause;
    p.stop.textContent = t.stop;
    p.speedLabel.firstElementChild!.textContent = t.speed;
    p.voiceLabel.firstElementChild!.textContent = t.voice;
    p.speed.disabled = preparing;
    p.pause.hidden = !playing;
    p.stop.hidden = !p.play.hidden && s !== 'paused';
    p.controls.setAttribute('aria-label', t.group);
    p.root.setAttribute('aria-busy', String(preparing));
    this.#playback?.renderProgress(p.progress, language, p.controls);
    p.alert.textContent =
      s === 'error'
        ? (this.#playback?.errorMessage(language, this.#errorCode) ?? t.genericError)
        : '';
    p.alert.hidden = s !== 'error';
    p.root.dataset['state'] = s;
    // Anuncio único por estado: solo playing, paused y error (HU-09 CA-2).
    if (s !== this.#announced) {
      this.#announced = s;
      p.live.textContent =
        s === 'error' ? p.alert.textContent : (this.#playback?.announcement(language, s) ?? '');
    }
  }

  #emit(type: string, detail: unknown): void {
    this.dispatchEvent(
      new CustomEvent(`article-voice:${type}`, { detail, bubbles: true, composed: true }),
    );
  }
}

function toErrorDetail(error: unknown): {
  code: string;
  message: string;
  details?: unknown;
} {
  if (error instanceof DomainError) {
    return {
      code: error.code,
      message: error.message,
      ...(error.details ? { details: error.details } : {}),
    };
  }
  return { code: 'AV_UNKNOWN', message: error instanceof Error ? error.message : String(error) };
}
