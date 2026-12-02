// WebSpeechEngine: adaptador del puerto SpeechEngine sobre `speechSynthesis` (voz del sistema).
// El navegador no entrega el audio de la voz del sistema: la reproduce él mismo. Por eso
// `synthesize` habla el texto y, al terminar, entrega UN fragmento mínimo de silencio para que
// la narración avance al siguiente segmento (el texto nunca sale del dispositivo, RNF-PRIV-01).

import {
  DomainError,
  EngineKind,
  VoiceId,
  type AudioChunk,
  type SpeechEngine,
} from '../../../libs/reader/src/core-api.js';

export interface SystemVoice {
  readonly name: string;
  readonly voiceURI: string;
  readonly lang: string;
  readonly localService: boolean;
  readonly default: boolean;
}

export interface UtteranceLike {
  text: string;
  lang: string;
  rate: number;
  voice: SystemVoice | null;
  onend: (() => void) | null;
  onerror: ((event: { error?: string }) => void) | null;
}

export interface SpeechSynthesisLike {
  getVoices(): SystemVoice[];
  speak(utterance: UtteranceLike): void;
  cancel(): void;
  readonly paused?: boolean;
  pause?(): void;
  resume?(): void;
  addEventListener?(type: 'voiceschanged', listener: () => void): void;
  removeEventListener?(type: 'voiceschanged', listener: () => void): void;
}

export interface WebSpeechEngineOptions {
  /** Por defecto `globalThis.speechSynthesis`. */
  readonly synthesis?: SpeechSynthesisLike | undefined;
  /** Por defecto `new SpeechSynthesisUtterance(text)`. */
  readonly createUtterance?: (text: string) => UtteranceLike;
  /** Idioma base del artículo: prioriza las voces que lo hablan. */
  readonly language?: string;
  readonly rate?: number;
  /** Espera máxima a que el navegador cargue las voces. */
  readonly voicesTimeoutMs?: number;
}

class AbortedError extends DomainError {}
class UnavailableError extends DomainError {}
class SynthesisError extends DomainError {}

const aborted = (): AbortedError =>
  new AbortedError('AV_ABORTED', 'Operation aborted', { recoverable: true });

const SILENCE: AudioChunk = { samples: new Float32Array(1), sampleRate: 24000 };

function voicePriority(voice: SystemVoice): number {
  // Web Speech no expone una medida de calidad. Algunos proveedores identifican sus variantes
  // mejoradas en el nombre o en el URI.
  const enhanced = /\b(?:premium|enhanced|natural|neural)\b/i.test(
    `${voice.name} ${voice.voiceURI}`,
  );
  return 2 * Number(enhanced) + Number(voice.default);
}

function hasLocalVoice(voices: readonly SystemVoice[]): boolean {
  return voices.some((voice) => voice.localService);
}

function slug(voice: SystemVoice): string {
  const base = `${voice.name}-${voice.lang}`
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
  return base === '' ? 'voice' : base;
}

export class WebSpeechEngine implements SpeechEngine {
  private static readonly owners = new WeakMap<SpeechSynthesisLike, () => void>();
  readonly kind = EngineKind.of('web-speech');
  private readonly synthesis: SpeechSynthesisLike | undefined;
  private readonly createUtterance: (text: string) => UtteranceLike;
  private readonly language: string | undefined;
  private rate: number;
  private readonly voicesTimeoutMs: number;
  private readonly byId = new Map<string, SystemVoice>();
  private ready = false;
  private disposed = false;
  private paused = false;
  private cancelUtterance: (() => void) | undefined;
  private readonly pauseWaiters = new Set<() => void>();

  constructor(options: WebSpeechEngineOptions = {}) {
    this.synthesis =
      'synthesis' in options
        ? options.synthesis
        : (globalThis as { speechSynthesis?: SpeechSynthesisLike }).speechSynthesis;
    this.createUtterance =
      options.createUtterance ??
      ((text) => {
        const Ctor = (
          globalThis as unknown as {
            SpeechSynthesisUtterance: new (t: string) => UtteranceLike;
          }
        ).SpeechSynthesisUtterance;
        return new Ctor(text);
      });
    this.language = options.language?.toLowerCase().split(/[-_]/)[0];
    this.rate = options.rate ?? 1;
    this.voicesTimeoutMs = options.voicesTimeoutMs ?? 1500;
  }

  async prepare(signal?: AbortSignal): Promise<void> {
    if (signal?.aborted || this.disposed) throw aborted();
    const synthesis = this.synthesis;
    if (!synthesis) throw this.unavailable('Este navegador no tiene voz del sistema');
    if (this.ready) return;

    let voices = synthesis.getVoices();
    if (!hasLocalVoice(voices)) voices = await this.waitForVoices(synthesis, signal);
    if (signal?.aborted || this.disposed) throw aborted();
    if (!hasLocalVoice(voices)) throw this.unavailable('No hay voces locales disponibles');

    const preferred =
      this.language === undefined
        ? voices
        : voices.filter((v) => v.lang.toLowerCase().split(/[-_]/)[0] === this.language);
    const byId = new Map<string, SystemVoice>();
    // Asigna IDs en el orden original, incluso si una voz remota reservaba el mismo ID.
    for (const v of hasLocalVoice(preferred) ? preferred : voices) {
      const base = slug(v);
      let id = base;
      for (let n = 2; byId.has(id); n++) id = `${base.slice(0, 56)}-${n}`;
      byId.set(id, v);
    }
    const local = [...byId].filter(([, voice]) => voice.localService);
    this.byId.clear();
    for (const [id, v] of local.sort((a, b) => voicePriority(b[1]) - voicePriority(a[1]))) {
      this.byId.set(id, v);
    }
    this.ready = true;
  }

  voices(): readonly VoiceId[] {
    this.assertReady();
    return [...this.byId.keys()].map((id) => VoiceId.of(id));
  }

  setRate(rate: number): void {
    this.rate = rate;
  }

  async *synthesize(text: string, voice: VoiceId, signal?: AbortSignal): AsyncIterable<AudioChunk> {
    this.assertReady();
    if (signal?.aborted) throw aborted();
    const synthesis = this.synthesis as SpeechSynthesisLike;
    const systemVoice = this.byId.get(voice.value);
    if (!systemVoice) throw this.unavailable(`Voz del sistema desconocida: ${voice.value}`);

    for (;;) {
      while (this.paused && !this.disposed && !signal?.aborted) {
        await new Promise<void>((resolve) => {
          const wake = (): void => {
            this.pauseWaiters.delete(wake);
            signal?.removeEventListener('abort', wake);
            resolve();
          };
          this.pauseWaiters.add(wake);
          signal?.addEventListener('abort', wake, { once: true });
        });
      }
      if (this.disposed || signal?.aborted) throw aborted();
      if (await this.speak(synthesis, text, systemVoice, signal)) break;
    }
    if (this.disposed || signal?.aborted) throw aborted();
    yield SILENCE;
  }

  pause(): void {
    this.paused = true;
    if (this.cancelUtterance) this.synthesis?.pause?.();
  }

  resume(): void {
    this.paused = false;
    if (this.cancelUtterance) this.synthesis?.resume?.();
    for (const wake of this.pauseWaiters) wake();
  }

  dispose(): void {
    this.disposed = true;
    this.ready = false;
    this.cancelUtterance?.();
    for (const wake of this.pauseWaiters) wake();
  }

  private speak(
    synthesis: SpeechSynthesisLike,
    text: string,
    systemVoice: SystemVoice,
    signal?: AbortSignal,
  ): Promise<boolean> {
    // La cola nativa es global. Si toma el turno otro lector, cancela la locución anterior
    // y deja que su motor la vuelva a encolar al reanudar ese segmento.
    const owners = WebSpeechEngine.owners;
    owners.get(synthesis)?.();
    return new Promise<boolean>((resolve, reject) => {
      const utterance = this.createUtterance(text);
      utterance.voice = systemVoice;
      utterance.lang = systemVoice.lang;
      utterance.rate = this.rate;
      let settled = false;
      const cancel = (error?: Error): void => {
        finish(false, error);
        synthesis.cancel();
      };
      const interrupt = (): void => cancel(this.paused ? undefined : aborted());
      const onAbort = (): void => cancel(aborted());
      const finish = (completed: boolean, error?: Error): void => {
        if (settled) return;
        settled = true;
        owners.delete(synthesis);
        this.cancelUtterance = undefined;
        signal?.removeEventListener('abort', onAbort);
        utterance.onend = null;
        utterance.onerror = null;
        if (error) reject(error);
        else resolve(completed);
      };
      utterance.onend = () => finish(true);
      utterance.onerror = (event) =>
        finish(
          false,
          event.error === 'canceled' || event.error === 'interrupted'
            ? aborted()
            : new SynthesisError('AV_SYNTHESIS_FAILED', 'La voz del sistema falló', {
                details: { engine: 'web-speech', error: event.error },
                recoverable: true,
              }),
        );
      signal?.addEventListener('abort', onAbort, { once: true });
      this.cancelUtterance = onAbort;
      owners.set(synthesis, interrupt);
      try {
        if (synthesis.paused) synthesis.resume?.();
        synthesis.speak(utterance);
      } catch (error) {
        finish(false, error instanceof Error ? error : new Error(String(error)));
      }
    });
  }

  private waitForVoices(
    synthesis: SpeechSynthesisLike,
    signal?: AbortSignal,
  ): Promise<SystemVoice[]> {
    return new Promise((resolve) => {
      const timer = setTimeout(() => finish(synthesis.getVoices()), this.voicesTimeoutMs);
      const onChange = (): void => {
        const voices = synthesis.getVoices();
        if (hasLocalVoice(voices)) finish(voices);
      };
      const onAbort = (): void => finish([]);
      const finish = (voices: SystemVoice[]): void => {
        clearTimeout(timer);
        synthesis.removeEventListener?.('voiceschanged', onChange);
        signal?.removeEventListener('abort', onAbort);
        resolve(voices);
      };
      synthesis.addEventListener?.('voiceschanged', onChange);
      signal?.addEventListener('abort', onAbort, { once: true });
    });
  }

  private unavailable(message: string): UnavailableError {
    return new UnavailableError('AV_ENGINE_UNAVAILABLE', message);
  }

  private assertReady(): void {
    if (!this.ready) {
      throw this.unavailable('Engine not prepared; call prepare() first');
    }
  }
}
