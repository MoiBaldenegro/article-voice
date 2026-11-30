// MossServerEngine: adaptador del puerto SpeechEngine contra un servidor TTS del integrador
// que implemente `POST {server-url}/v1/audio/speech` (compatible con OpenAI).
// Pide `response_format: "pcm"` (16 bits little-endian, mono) y lo entrega en streaming.
// El texto solo viaja a `serverUrl`: sin redirecciones, sin cookies ni credenciales.

import {
  DomainError,
  EngineKind,
  HttpsUrl,
  VoiceId,
  type AudioChunk,
  type SpeechEngine,
} from '../../../libs/reader/src/core-api.js';

export const DEFAULT_MODEL = 'moss-tts-nano';
export const DEFAULT_SAMPLE_RATE = 48000;
export const DEFAULT_FIRST_PCM_TIMEOUT_MS = 10_000;
export const DEFAULT_PCM_IDLE_TIMEOUT_MS = 10_000;

export interface MossServerEngineOptions {
  readonly serverUrl: string;
  readonly model?: string;
  /** Voces declaradas si no se descubren (o si `discoverVoices` está apagado). Por defecto `default`. */
  readonly voices?: readonly string[];
  /** Descubre las voces en `GET {server-url}/v1/audio/voices` al preparar (por defecto no). */
  readonly discoverVoices?: boolean;
  /** Espera máxima del descubrimiento de voces, en ms. */
  readonly voicesTimeoutMs?: number;
  /** Espera máxima desde el POST hasta la primera muestra PCM completa, en ms. */
  readonly firstPcmTimeoutMs?: number;
  /** Espera máxima de una lectura después del primer PCM, en ms. */
  readonly pcmIdleTimeoutMs?: number;
  readonly speed?: number;
  readonly sampleRate?: number;
  /** Para pruebas; por defecto el `fetch` global. */
  readonly fetch?: typeof fetch;
}

class ServerError extends DomainError {}
class AbortedError extends DomainError {}
class NotPreparedError extends DomainError {}

const aborted = (): AbortedError =>
  new AbortedError('AV_ABORTED', 'Operation aborted', { recoverable: true });

function isAbort(e: unknown): boolean {
  return typeof e === 'object' && e !== null && (e as { name?: unknown }).name === 'AbortError';
}

export class MossServerEngine implements SpeechEngine {
  readonly kind = EngineKind.of('moss-server');
  private readonly endpoint: string;
  private readonly voicesEndpoint: string;
  private readonly model: string;
  private voiceIds: readonly VoiceId[];
  private readonly speed: number;
  private readonly sampleRate: number;
  private readonly discoverVoices: boolean;
  private readonly voicesTimeoutMs: number;
  private readonly firstPcmTimeoutMs: number;
  private readonly pcmIdleTimeoutMs: number;
  private readonly doFetch: typeof fetch;
  private ready = false;
  private readonly lifecycle = new AbortController();

  constructor(options: MossServerEngineOptions) {
    const base = HttpsUrl.of(options.serverUrl, 'server-url').value;
    const root = base.endsWith('/') ? base : `${base}/`;
    this.endpoint = new URL('v1/audio/speech', root).href;
    this.voicesEndpoint = new URL('v1/audio/voices', root).href;
    this.model = options.model ?? DEFAULT_MODEL;
    this.voiceIds = (options.voices ?? ['default']).map((v) => VoiceId.of(v));
    this.speed = options.speed ?? 1;
    this.sampleRate = options.sampleRate ?? DEFAULT_SAMPLE_RATE;
    this.discoverVoices = options.discoverVoices ?? false;
    this.voicesTimeoutMs = options.voicesTimeoutMs ?? 1500;
    this.firstPcmTimeoutMs = options.firstPcmTimeoutMs ?? DEFAULT_FIRST_PCM_TIMEOUT_MS;
    this.pcmIdleTimeoutMs = options.pcmIdleTimeoutMs ?? DEFAULT_PCM_IDLE_TIMEOUT_MS;
    this.doFetch = options.fetch ?? ((...args) => globalThis.fetch(...args));
  }

  async prepare(signal?: AbortSignal): Promise<void> {
    if (signal?.aborted || this.lifecycle.signal.aborted) throw aborted();
    if (this.ready) return;
    if (this.discoverVoices) {
      const found = await this.fetchVoices(signal);
      if (found.length > 0) this.voiceIds = found;
    }
    if (signal?.aborted || this.lifecycle.signal.aborted) throw aborted();
    this.ready = true;
  }

  voices(): readonly VoiceId[] {
    this.assertReady();
    return this.voiceIds;
  }

  async *synthesize(text: string, voice: VoiceId, signal?: AbortSignal): AsyncIterable<AudioChunk> {
    this.assertReady();
    if (signal?.aborted) throw aborted();

    const ac = new AbortController();
    const onAbort = (): void => ac.abort(aborted());
    signal?.addEventListener('abort', onAbort, { once: true });
    this.lifecycle.signal.addEventListener('abort', onAbort, { once: true });
    let timer = setTimeout(() => {
      ac.abort(this.serverError('El servidor de voz no entregó audio a tiempo'));
    }, this.firstPcmTimeoutMs);

    try {
      let response: Response;
      try {
        response = await this.doFetch(this.endpoint, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            model: this.model,
            input: text,
            voice: voice.value,
            response_format: 'pcm',
            speed: this.speed,
          }),
          signal: ac.signal,
          redirect: 'error',
          credentials: 'omit',
        });
      } catch (e) {
        ac.signal.throwIfAborted();
        if (isAbort(e)) throw aborted();
        throw this.serverError('No se pudo contactar con el servidor de voz', undefined, e);
      }

      ac.signal.throwIfAborted();
      if (!response.ok) {
        await response.body?.cancel().catch(() => undefined);
        throw this.serverError(`El servidor de voz respondió ${response.status}`, response.status);
      }
      if (!response.body) {
        throw this.serverError('El servidor de voz respondió sin audio', response.status);
      }

      const reader = response.body.getReader();
      let pending: Uint8Array = new Uint8Array(0);
      try {
        for (;;) {
          ac.signal.throwIfAborted();
          let step: ReadableStreamReadResult<Uint8Array>;
          try {
            step = await reader.read();
          } catch (e) {
            ac.signal.throwIfAborted();
            if (isAbort(e)) throw aborted();
            throw this.serverError('Se cortó la respuesta del servidor de voz', response.status, e);
          }
          ac.signal.throwIfAborted();
          if (step.done) break;
          pending = concat(pending, step.value);
          const usable = pending.length - (pending.length % 2);
          if (usable === 0) continue;
          clearTimeout(timer);
          const samples = pcm16ToFloat32(pending.subarray(0, usable));
          pending = pending.slice(usable);
          yield { samples, sampleRate: this.sampleRate };
          // El plazo corre mientras el consumidor espera más PCM.
          timer = setTimeout(() => {
            ac.abort(
              this.serverError('El servidor de voz dejó de entregar audio', response.status),
            );
          }, this.pcmIdleTimeoutMs);
        }
      } finally {
        clearTimeout(timer);
        await reader.cancel().catch(() => undefined);
      }
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener('abort', onAbort);
      this.lifecycle.signal.removeEventListener('abort', onAbort);
    }
  }

  /** Descubrimiento de voces: mejor esfuerzo; nunca lanza (un abort se trata como «sin voces»). */
  private async fetchVoices(signal?: AbortSignal): Promise<readonly VoiceId[]> {
    const ac = new AbortController();
    const timer = setTimeout(() => ac.abort(), this.voicesTimeoutMs);
    const onAbort = (): void => ac.abort();
    signal?.addEventListener('abort', onAbort, { once: true });
    this.lifecycle.signal.addEventListener('abort', onAbort, { once: true });
    try {
      const response = await this.doFetch(this.voicesEndpoint, {
        method: 'GET',
        headers: { accept: 'application/json' },
        signal: ac.signal,
        redirect: 'error',
        credentials: 'omit',
      });
      if (!response.ok) {
        await response.body?.cancel().catch(() => undefined);
        return [];
      }
      return parseVoices(await response.json());
    } catch {
      return [];
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener('abort', onAbort);
      this.lifecycle.signal.removeEventListener('abort', onAbort);
    }
  }

  dispose(): void {
    this.ready = false;
    this.lifecycle.abort();
  }

  private serverError(message: string, status?: number, cause?: unknown): ServerError {
    return new ServerError('AV_SERVER_ERROR', message, {
      details: status === undefined ? {} : { status },
      recoverable: true,
      ...(cause === undefined ? {} : { cause }),
    });
  }

  private assertReady(): void {
    if (!this.ready) {
      throw new NotPreparedError(
        'AV_ENGINE_UNAVAILABLE',
        'Engine not prepared; call prepare() first',
      );
    }
  }
}

function concat(a: Uint8Array, b: Uint8Array): Uint8Array {
  if (a.length === 0) return b;
  const out = new Uint8Array(a.length + b.length);
  out.set(a, 0);
  out.set(b, a.length);
  return out;
}

/** Lee `{ voices: (string | { id })[] }`; descarta ids inválidos (VoiceId) y duplicados. */
function parseVoices(data: unknown): readonly VoiceId[] {
  const raw = (data as { voices?: unknown } | null | undefined)?.voices;
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: VoiceId[] = [];
  for (const item of raw) {
    const value =
      typeof item === 'string' ? item : (item as { id?: unknown } | null | undefined)?.id;
    if (typeof value !== 'string') continue;
    const id = value.trim();
    if (id === '' || seen.has(id)) continue;
    try {
      out.push(VoiceId.of(id));
      seen.add(id);
    } catch {
      // Un id que no cumple [a-z0-9-] se ignora: el servidor puede listar voces de otros formatos.
    }
  }
  return out;
}

function pcm16ToFloat32(bytes: Uint8Array): Float32Array {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const out = new Float32Array(bytes.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = view.getInt16(i * 2, true) / 32768;
  return out;
}
