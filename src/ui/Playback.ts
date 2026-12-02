import {
  DomainError,
  EngineKind,
  Language,
  Narration,
  NarrationRegistry,
  PauseNarration,
  PlayNarration,
  ResourceNotFoundError,
  ResumeNarration,
  SeekNarration,
  Segmenter,
  StopNarration,
  SYSTEM_VOICE_LABEL,
  VoiceId,
  type Article,
  type AudioOutput,
  type FallbackEvent,
  type NarrationSession,
  type PlaybackRate,
  type SpeechEngine,
} from '../../libs/reader/src/core-api.js';
import type {
  ActiveEngine,
  ArticleVoiceElement,
  ArticleVoiceProgress,
  ArticleVoiceState,
  EngineRequest,
  MediaSessionLike,
} from './ArticleVoiceElement.js';

import type { PlaybackAdapters } from './browser-adapters.js';
import type { UiLanguage } from './i18n/index.js';

const playbackErrors: Record<string, Record<string, string>> = {
  es: {
    AV_ARTICLE_NOT_FOUND: 'No se encontró un artículo que leer',
    AV_ENGINE_UNAVAILABLE: 'No hay ninguna voz disponible en este dispositivo',
    AV_AUDIO_BLOCKED: 'El navegador bloqueó el audio; pulsa de nuevo',
    AV_SYNTHESIS_FAILED: 'La síntesis de voz falló',
    AV_ENGINE_INIT_FAILED: 'No se pudo iniciar la voz',
  },
  en: {
    AV_ARTICLE_NOT_FOUND: 'No article to read was found',
    AV_ENGINE_UNAVAILABLE: 'No voice is available on this device',
    AV_AUDIO_BLOCKED: 'The browser blocked audio; press again',
    AV_SYNTHESIS_FAILED: 'Speech synthesis failed',
    AV_ENGINE_INIT_FAILED: 'The voice could not be started',
  },
};

interface PlaybackUi {
  rate(): PlaybackRate;
  preferredVoice(): string | undefined;
  chooseVoice(voice: string): void;
  fallback(active: ActiveEngine): void;
  setState(state: ArticleVoiceState): void;
  emit(type: string, detail: unknown): void;
  reportError(error: unknown): void;
  error(code: string | undefined): void;
}

interface ReaderControls {
  controls: HTMLElement;
  play: HTMLButtonElement;
  stop: HTMLButtonElement;
  meta: HTMLElement;
}

function button(doc: Document, name: string, click: () => void): HTMLButtonElement {
  const el = doc.createElement('button');
  el.type = 'button';
  el.setAttribute('part', name);
  el.addEventListener('click', click);
  return el;
}

function createControls(
  { controls, stop, meta }: ReaderControls,
  element: ArticleVoiceElement,
  ui: PlaybackUi,
) {
  const doc = controls.ownerDocument;
  const pause = button(doc, 'pause', () => element.pause());
  stop.before(pause);

  const voiceSelect = doc.createElement('select');
  voiceSelect.setAttribute('part', 'voice');
  voiceSelect.addEventListener('change', () => {
    if (voiceSelect.value !== '') ui.chooseVoice(voiceSelect.value);
  });
  const voiceLabel = doc.createElement('label');
  voiceLabel.setAttribute('part', 'voice-label');
  voiceLabel.hidden = true;
  const voiceCaption = doc.createElement('span');
  voiceLabel.append(voiceCaption, voiceSelect);

  const progress = doc.createElement('div');
  progress.setAttribute('part', 'progress');
  meta.before(voiceLabel, progress);
  return { pause, voiceSelect, voiceLabel, voiceCaption, progress };
}

const MEDIA_ACTIONS = ['play', 'pause', 'stop', 'previoustrack', 'nexttrack'] as const;

class AudioBlockedError extends DomainError {
  constructor(cause: unknown) {
    super('AV_AUDIO_BLOCKED', 'No se pudo iniciar la salida de audio', {
      cause,
      recoverable: true,
    });
  }
}

export function createPlayback(
  element: ArticleVoiceElement,
  defaults: PlaybackAdapters | undefined,
  ui: PlaybackUi,
): Playback {
  element.createEngine ??= defaults?.createEngine;
  element.createAudioOutput ??= defaults?.createAudioOutput;
  element.highlighter ??= defaults?.createHighlighter();
  return new Playback(element, ui);
}

export class Playback {
  static readonly #playingByDocument = new WeakMap<Document, Playback>();
  static readonly #mediaOwners = new WeakMap<MediaSessionLike, Playback>();

  readonly #registry = new NarrationRegistry();
  private narration: Narration | null = null;
  private engine: SpeechEngine | null = null;
  private audio: AudioOutput | null = null;
  #preparation: AbortController | undefined;
  #session: NarrationSession | null = null;
  #narratedArticle: Article | null = null;
  #lastCursor = -1;
  #highlighted = -1;
  #userStopped = false;
  #controls?: ReturnType<typeof createControls>;
  #segmentButtons?: { previous: HTMLButtonElement; next: HTMLButtonElement };

  constructor(
    private readonly element: ArticleVoiceElement,
    private readonly ui: PlaybackUi,
  ) {}

  progress(durationMs: number): ArticleVoiceProgress {
    const segment = this.narration?.cursor ?? 0;
    const segments = this.narration?.segments.length ?? 0;
    const remainingMs =
      segments === 0 ? durationMs : Math.round((durationMs * (segments - segment)) / segments);
    return { segment, segments, remainingMs };
  }

  render(parts: ReaderControls, language: UiLanguage): void {
    const controls = (this.#controls ??= createControls(parts, this.element, this.ui));
    const state = this.element.state;
    if (state === 'paused') parts.play.textContent = language === 'es' ? 'Reanudar' : 'Resume';
    controls.pause.hidden = state !== 'playing';
    controls.pause.textContent = language === 'es' ? 'Pausar' : 'Pause';
    controls.voiceCaption.textContent = language === 'es' ? 'Voz' : 'Voice';
    this.#renderProgress(controls.progress, language, parts.controls);
  }

  #renderProgress(element: HTMLElement, language: string, controls: HTMLElement): void {
    if (!this.#isActive()) {
      if (this.#segmentButtons) {
        this.#segmentButtons.previous.hidden = true;
        this.#segmentButtons.next.hidden = true;
      }
      element.textContent = '';
      element.removeAttribute('title');
      return;
    }
    const { segment, segments, remainingMs } = this.element.progress;
    const { previous, next } = (this.#segmentButtons ??= this.#createSegmentButtons(controls));
    previous.hidden = next.hidden = false;
    previous.textContent = language === 'es' ? 'Anterior' : 'Previous';
    next.textContent = language === 'es' ? 'Siguiente' : 'Next';
    next.disabled = segment + 1 >= segments;
    const current = segment + 1;
    const seconds = Math.ceil(remainingMs / 1000);
    const time = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
    const remaining = language === 'es' ? 'restantes' : 'remaining';
    element.textContent = `${current}/${segments} · ≈${time} ${remaining}`;
    element.title =
      language === 'es' ? `Fragmento ${current} de ${segments}` : `Part ${current} of ${segments}`;
  }

  #createSegmentButtons(controls: HTMLElement) {
    const doc = controls.ownerDocument;
    const previous = button(doc, 'previous', () => this.element.previous());
    const next = button(doc, 'next', () => this.element.next());
    controls.append(previous, next);
    return { previous, next };
  }

  announcement(language: string, state: ArticleVoiceState): string {
    if (state === 'playing') return language === 'es' ? 'Reproduciendo' : 'Playing';
    if (state === 'paused') return language === 'es' ? 'En pausa' : 'Paused';
    return '';
  }

  errorMessage(language: string, code: string | undefined): string | undefined {
    return playbackErrors[language]?.[code ?? ''];
  }

  voices(language: string): ReadonlyArray<{ id: string; name: string; languages: string[] }> {
    try {
      return (
        this.engine?.voices().map(({ value }) => ({
          id: value,
          name: value,
          languages: [language],
        })) ?? []
      );
    } catch {
      return [];
    }
  }

  setRate(rate: PlaybackRate): void {
    this.narration?.setRate(rate);
    this.audio?.setRate(rate.value);
    this.engine?.setRate?.(rate.value);
  }

  #syncVoices(available: readonly VoiceId[]): void {
    const parts = this.#controls;
    if (!parts) return;
    const ids = available.map((voice) => voice.value);
    const select = parts.voiceSelect;
    select.replaceChildren(...ids.map((id) => new Option(id, id)));
    const chosen = this.ui.preferredVoice() ?? this.element.voice;
    if (chosen && ids.includes(chosen)) select.value = chosen;
    parts.voiceLabel.hidden = ids.length < 2;
  }

  disconnect(): void {
    if (this.#preparation || this.#registry.active?.isFinished === false) {
      this.#safe(() => this.stop());
    }
    this.#highlighted = -1;
    this.syncMediaSession('idle');
    this.#releasePlayback();
  }

  resume(): boolean {
    const session = this.#session;
    if (!session || session.isFinished) return false;
    if (this.element.state === 'paused') {
      this.#claimPlayback();
      if (!session.isFinished) this.#safeThrow(() => new ResumeNarration(this.#registry).execute());
    }
    return true;
  }

  pause(): void {
    if (this.element.state === 'playing')
      this.#safe(() => new PauseNarration(this.#registry).execute());
  }

  stop(): void {
    if (this.#preparation) {
      this.#preparation.abort();
      this.#preparation = undefined;
      this.#disposeResources();
      this.narration = null;
      this.ui.setState('idle');
      return;
    }
    if (
      this.element.state === 'playing' ||
      this.element.state === 'paused' ||
      this.element.state === 'preparing'
    ) {
      this.#userStopped = true;
      this.#safe(() => new StopNarration(this.#registry).execute());
    }
  }

  step(offset: number): void {
    const n = this.narration;
    if (n && this.#isActive()) this.#seek(Math.max(0, n.cursor + offset));
  }

  #isActive(): boolean {
    return this.element.state === 'playing' || this.element.state === 'paused';
  }

  #seek(index: number): void {
    const n = this.narration;
    if (!n || index < 0 || index >= n.segments.length) return;
    this.#safe(() => new SeekNarration(this.#registry).execute(index));
  }

  #safe(fn: () => void): void {
    try {
      fn();
    } catch (error) {
      this.ui.reportError(error);
    }
  }

  #safeThrow(fn: () => void): void {
    try {
      fn();
    } catch (error) {
      this.ui.reportError(error);
      throw error;
    }
  }

  async start(article: Article | null): Promise<void> {
    if (!article)
      throw new ResourceNotFoundError('AV_ARTICLE_NOT_FOUND', 'No hay artículo que leer', {
        recoverable: true,
      });
    const active = this.element.activeEngine;
    if (!active)
      throw new ResourceNotFoundError('AV_ENGINE_UNAVAILABLE', 'Ningún motor disponible');
    const el = this.element;
    const createEngine = el.createEngine;
    const createAudioOutput = el.createAudioOutput;
    if (!createEngine || !createAudioOutput) {
      throw new ResourceNotFoundError(
        'AV_ENGINE_UNAVAILABLE',
        'El elemento no tiene motor ni salida de audio',
      );
    }
    const rate = this.ui.rate();
    const previous = this.narration;
    const retry = previous?.state === 'error' && this.#narratedArticle === article;

    this.#disposeResources();
    const serverUrl = el.getAttribute('server-url');
    const modelUrl = el.getAttribute('model-url');
    const ortWasmUrl = el.getAttribute('ort-wasm-url');
    const workerUrl = el.getAttribute('worker-url');
    const request: EngineRequest = {
      kind: active.kind,
      ...(serverUrl ? { serverUrl } : {}),
      ...(modelUrl ? { modelUrl } : {}),
      ...(ortWasmUrl ? { ortWasmUrl } : {}),
      ...(workerUrl ? { workerUrl } : {}),
      language: article.language.value,
      rate: rate.value,
    };
    const primary = createEngine.call(el, request);
    const engine =
      active.kind === 'moss-server' && el.fallback !== 'none'
        ? this.#withSystemVoiceFallback(primary, createEngine, request)
        : primary;
    this.engine = engine;
    const preparation = new AbortController();
    this.#preparation = preparation;
    const { signal } = preparation;
    let audio: AudioOutput & { whenReady?(): Promise<void> };
    try {
      this.ui.setState('preparing');
      if (signal.aborted) return;
      await engine.prepare(signal);
      if (signal.aborted) return;
      try {
        audio = createAudioOutput.call(el);
        this.audio = audio;
        if (audio.whenReady) await audio.whenReady();
      } catch (cause) {
        throw new AudioBlockedError(cause);
      }
    } catch (error) {
      if (signal.aborted) return;
      this.#disposeResources();
      throw error;
    } finally {
      if (this.#preparation === preparation) this.#preparation = undefined;
    }
    if (signal.aborted) return;
    const available = engine.voices();
    this.#syncVoices(available);
    const currentRate = this.ui.rate();
    const narration = retry
      ? previous
      : new Narration({
          id: `av-${Date.now()}`,
          segments: new Segmenter().segment(
            article.blocks,
            Language.of(article.language.value).value,
          ),
          voice: this.#chooseNarrationVoice(available),
          rate: currentRate,
          engine: EngineKind.of(active.kind),
          isFallback: active.fallback,
        });
    narration.setRate(currentRate);
    this.narration = narration;
    this.#narratedArticle = article;
    this.#lastCursor = -1;
    this.#userStopped = false;
    const play = new PlayNarration(this.#registry, engine, audio);
    await this.#play(play, narration);
  }

  #chooseNarrationVoice(available: readonly VoiceId[]): VoiceId {
    const wanted = this.ui.preferredVoice() ?? this.element.voice;
    return available.find((v) => v.value === wanted) ?? available[0] ?? VoiceId.of('default');
  }

  #withSystemVoiceFallback(
    primary: SpeechEngine,
    createEngine: NonNullable<ArticleVoiceElement['createEngine']>,
    request: EngineRequest,
  ): SpeechEngine {
    const active = this.element.activeEngine;
    let engine = primary;
    let serverDeliveredAudio = false;
    let localVoice: VoiceId | undefined;
    let paused = false;
    const switchToLocal = async (signal?: AbortSignal): Promise<boolean> => {
      const local = createEngine({
        ...request,
        kind: 'web-speech',
        rate: this.narration?.rate.value ?? request.rate,
      });
      try {
        await local.prepare(signal);
        if (signal?.aborted || this.element.activeEngine !== active) return false;
        const voices = local.voices();
        localVoice = this.#chooseNarrationVoice(voices);
        primary.dispose();
        engine = local;
        if (paused) local.pause?.();
        this.#syncVoices(voices);
        this.ui.fallback({ kind: 'web-speech', fallback: true });
        this.ui.emit('fallback', {
          from: 'moss-server',
          to: 'web-speech',
          reason: 'server-synthesis-failed',
          label: SYSTEM_VOICE_LABEL,
        } satisfies FallbackEvent);
        return true;
      } finally {
        if (engine !== local) local.dispose();
      }
    };
    return {
      get kind() {
        return engine.kind;
      },
      prepare: (signal) => engine.prepare(signal),
      voices: () => engine.voices(),
      setRate: (rate) => engine.setRate?.(rate),
      pause: () => {
        paused = true;
        engine.pause?.();
      },
      resume: () => {
        paused = false;
        engine.resume?.();
      },
      dispose: () => engine.dispose(),
      async *synthesize(text, voice, signal) {
        if (engine !== primary) {
          yield* engine.synthesize(text, localVoice ?? voice, signal);
          return;
        }
        try {
          for await (const chunk of primary.synthesize(text, voice, signal)) {
            serverDeliveredAudio = true;
            yield chunk;
          }
          return;
        } catch (error) {
          if (
            serverDeliveredAudio ||
            signal?.aborted ||
            !(error instanceof DomainError) ||
            error.code !== 'AV_SERVER_ERROR'
          ) {
            throw error;
          }
          if (!(await switchToLocal(signal).catch(() => false))) throw error;
        }
        yield* engine.synthesize(text, localVoice ?? voice, signal);
      },
    };
  }

  async #play(play: PlayNarration, narration: Narration): Promise<NarrationSession> {
    // La sesión se crea dentro de execute(); nos suscribimos en cuanto queda registrada.
    const pending = play.execute(narration);
    const session = this.#registry.active;
    if (session) {
      this.#session = session;
      session.onChange(() => this.#onSessionChange());
      this.#onSessionChange();
    }
    return pending;
  }

  #onSessionChange(): void {
    const n = this.narration;
    if (!n) return;
    if (n.state === 'playing') this.#claimPlayback();
    if (n.state === 'stopped' || n.state === 'error') this.#releasePlayback();
    let state: ArticleVoiceState;
    switch (n.state) {
      case 'idle':
        state = 'idle';
        break;
      case 'stopped':
        state = this.#userStopped ? 'idle' : 'ended';
        break;
      default:
        state = n.state;
    }
    if (n.cursor !== this.#lastCursor && (state === 'playing' || state === 'paused')) {
      this.#lastCursor = n.cursor;
      this.ui.emit('segment', { index: n.cursor, segments: n.segments.length });
    }
    if (n.state === 'error') {
      this.ui.error(n.errorCode);
      this.ui.emit('error', {
        code: n.errorCode ?? 'AV_UNKNOWN',
        message: 'La narración falló',
      });
    }
    this.syncHighlight(state);
    this.ui.setState(state);
    if (state === 'ended') this.ui.emit('ended', {});
  }

  #claimPlayback(): void {
    const owners = Playback.#playingByDocument;
    const previous = owners.get(this.element.ownerDocument);
    if (previous === this) return;
    owners.set(this.element.ownerDocument, this);
    previous?.pause();
  }

  #releasePlayback(): void {
    const owners = Playback.#playingByDocument;
    if (owners.get(this.element.ownerDocument) === this) owners.delete(this.element.ownerDocument);
  }

  syncHighlight(state: ArticleVoiceState): void {
    const n = this.narration;
    const h = this.element.highlighter;
    if (!h) return;
    const spans = n?.segments[n.cursor]?.spans;
    if (spans && (state === 'playing' || state === 'paused') && !this.element.noHighlight) {
      if (this.#highlighted !== n?.cursor) {
        this.#highlighted = n?.cursor ?? -1;
        h.highlight(spans);
      }
    } else if (this.#highlighted !== -1) {
      this.#highlighted = -1;
      h.clear();
    }
  }

  syncMediaSession(state: ArticleVoiceState): void {
    const session =
      this.element.mediaSession !== undefined
        ? this.element.mediaSession
        : typeof navigator !== 'undefined' && 'mediaSession' in navigator
          ? (navigator.mediaSession as unknown as MediaSessionLike)
          : null;
    if (!session) return;
    const owners = Playback.#mediaOwners;
    const ownsSession = owners.get(session) === this;
    try {
      if (state !== 'playing' && state !== 'paused') {
        if (ownsSession) {
          owners.delete(session);
          session.metadata = null;
          session.playbackState = 'none';
          for (const a of MEDIA_ACTIONS) session.setActionHandler(a, null);
        }
        return;
      }
      if (!ownsSession) {
        if (state === 'paused') return;
        owners.set(session, this);
        const title =
          this.element.article?.title || (typeof document !== 'undefined' ? document.title : '');
        if (typeof MediaMetadata !== 'undefined') {
          session.metadata = new MediaMetadata({
            title: title || 'article-voice',
            artist: typeof location !== 'undefined' ? location.hostname : '',
          });
        }
        const handlers: Record<(typeof MEDIA_ACTIONS)[number], () => void> = {
          play: () => void this.element.play().catch(() => undefined),
          pause: () => this.element.pause(),
          stop: () => this.element.stop(),
          previoustrack: () => this.element.previous(),
          nexttrack: () => this.element.next(),
        };
        for (const a of MEDIA_ACTIONS) session.setActionHandler(a, handlers[a]);
      }
      session.playbackState = state === 'playing' ? 'playing' : 'paused';
    } catch {
      // Acciones no soportadas por el navegador: la Media Session es opcional.
    }
  }

  #disposeResources(): void {
    this.engine?.dispose();
    this.audio?.close();
    this.engine = null;
    this.audio = null;
  }
}
