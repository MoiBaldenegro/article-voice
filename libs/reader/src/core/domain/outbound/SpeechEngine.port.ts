import type { EngineKind } from '../value-objects/EngineKind.js';
import type { VoiceId } from '../value-objects/VoiceId.js';

/** Fragmento de audio PCM mono. */
export interface AudioChunk {
  readonly samples: Float32Array;
  readonly sampleRate: number;
}

export interface SpeechEngine {
  readonly kind: EngineKind;
  /** Idempotente. Rechaza con AV_ABORTED si `signal` se cancela. */
  prepare(signal?: AbortSignal): Promise<void>;
  /** Voces disponibles; requiere `prepare()` previo. */
  voices(): readonly VoiceId[];
  /** Ajusta la velocidad de las próximas síntesis sin reiniciar la sesión. */
  setRate?(rate: number): void;
  /** Sintetiza un segmento. Requiere `prepare()`. Rechaza con AV_ABORTED si se cancela. */
  synthesize(text: string, voice: VoiceId, signal?: AbortSignal): AsyncIterable<AudioChunk>;
  /** Control opcional para motores que reproducen audio directamente. */
  pause?(): void;
  /** Reanuda la reproducción del motor si estaba pausada. */
  resume?(): void;
  dispose(): void;
}
