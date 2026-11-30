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
  ArticleVoiceState,
  EngineRequest,
  MediaSessionLike,
} from './ArticleVoiceElement.js';

const FALLBACK_EVENT = 'article-voice:fallback';

interface PlaybackUi {
  active(): ActiveEngine | null;
  state(): ArticleVoiceState;
  rate(): PlaybackRate;
  wantedVoice(): string | null;
  fallback(active: ActiveEngine, voices: readonly string[]): void;
  setState(state: ArticleVoiceState): void;
  syncVoices(voices: readonly string[]): void;
  emit(type: string, detail: unknown): void;
  reportError(error: unknown): void;
  error(code: string | undefined): void;
}

const MEDIA_ACTIONS = ['play', 'pause', 'stop', 'previoustrack', 'nexttrack'] as const;

export class Playback {
  static readonly #playingByDocument = new WeakMap<Document, Playback>();
  static readonly #mediaOwners = new WeakMap<MediaSessionLike, Playback>();

  readonly #registry = new NarrationRegistry();
  narration: Narration | null = null;
  engine: SpeechEngine | null = null;
  audio: AudioOutput | null = null;
  #session: NarrationSession | null = null;
  #narratedArticle: Article | null = null;
  #lastCursor = -1;
  #highlighted = -1;
  #userStopped = false;

  constructor(
    private readonly element: ArticleVoiceElement,
    private readonly ui: PlaybackUi,
  ) {}

  disconnect(): void {
    if (this.#registry.active?.isFinished === false) this.#safe(() => this.stop());
    this.#highlighted = -1;
    this.syncMediaSession('idle');
    this.#releasePlayback();
  }

  resume(): boolean {
    const session = this.#session;
    if (!session || session.isFinished) return false;
    if (this.ui.state() === 'paused') {
      this.#claimPlayback();
      if (!session.isFinished) this.#safeThrow(() => new ResumeNarration(this.#registry).execute());
    }
    return true;
  }

  pause(): void {
    if (this.ui.state() === 'playing')
      this.#safe(() => new PauseNarration(this.#registry).execute());
  }

  stop(): void {
    if (
      this.ui.state() === 'playing' ||
      this.ui.state() === 'paused' ||
      this.ui.state() === 'preparing'
    ) {
      this.#userStopped = true;
      this.#safe(() => new StopNarration(this.#registry).execute());
    }
  }

  step(offset: number): void {
    const n = this.narration;
    if (n && this.#isActive()) this.#seek(n.cursor + offset);
  }

  #isActive(): boolean {
    return this.ui.state() === 'playing' || this.ui.state() === 'paused';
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

  async start(article: Article): Promise<void> {
    const active = this.ui.active();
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
    this.ui.setState('preparing');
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
    await engine.prepare();
    const available = engine.voices();
    this.ui.syncVoices(available.map((v) => v.value));
    const narration = retry
      ? previous
      : new Narration({
          id: `av-${Date.now()}`,
          segments: new Segmenter().segment(
            article.blocks,
            Language.of(article.language.value).value,
          ),
          voice: this.#chooseNarrationVoice(available),
          rate,
          engine: EngineKind.of(active.kind),
          isFallback: active.fallback,
        });
    narration.setRate(rate);
    this.narration = narration;
    this.#narratedArticle = article;
    this.#lastCursor = -1;
    this.#userStopped = false;
    const audio = createAudioOutput.call(el);
    this.audio = audio;
    const play = new PlayNarration(this.#registry, engine, audio);
    const session = await this.#play(play, narration);
    this.#session = session;
  }

  #chooseNarrationVoice(available: readonly VoiceId[]): VoiceId {
    const wanted = this.ui.wantedVoice();
    return available.find((v) => v.value === wanted) ?? available[0] ?? VoiceId.of('default');
  }

  #withSystemVoiceFallback(
    primary: SpeechEngine,
    createEngine: NonNullable<ArticleVoiceElement['createEngine']>,
    request: EngineRequest,
  ): SpeechEngine {
    const active = this.ui.active();
    let engine = primary;
    let serverDeliveredAudio = false;
    let localVoice: VoiceId | undefined;
    let paused = false;
    const switchToLocal = async (signal?: AbortSignal): Promise<boolean> => {
      const local = createEngine({ ...request, kind: 'web-speech' });
      try {
        await local.prepare(signal);
        if (signal?.aborted || this.ui.active() !== active) return false;
        const voices = local.voices();
        localVoice = this.#chooseNarrationVoice(voices);
        primary.dispose();
        engine = local;
        if (paused) local.pause?.();
        this.ui.fallback(
          { kind: 'web-speech', fallback: true },
          voices.map((v) => v.value),
        );
        this.ui.emit(FALLBACK_EVENT, {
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
      this.ui.emit('article-voice:segment', { index: n.cursor, segments: n.segments.length });
    }
    if (n.state === 'error') {
      this.ui.error(n.errorCode);
      this.ui.emit('article-voice:error', {
        code: n.errorCode ?? 'AV_UNKNOWN',
        message: 'La narración falló',
      });
    }
    this.syncHighlight(state);
    this.ui.setState(state);
    if (state === 'ended') this.ui.emit('article-voice:ended', {});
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
