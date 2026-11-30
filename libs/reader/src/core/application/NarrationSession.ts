// Sesión de una narración activa: enlaza Narration con SpeechEngine y AudioOutput.
// Sintetiza por delante del cursor (RN-07) y reacciona al fin de cada segmento.

import { DomainError } from '../domain/exceptions/errors.js';
import type { Narration } from '../domain/Narration.js';
import type { NarrationState } from '../domain/NarrationState.js';
import type { AudioChunk } from '../domain/outbound/SpeechEngine.port.js';
import type { AudioOutput, Unsubscribe } from '../domain/outbound/AudioOutput.port.js';
import type { SpeechEngine } from '../domain/outbound/SpeechEngine.port.js';

export const DEFAULT_LOOKAHEAD = 2;

class SessionError extends DomainError {}

export class NarrationSession {
  #controller = new AbortController();
  #waiters: (() => void)[] = [];
  #unsubscribe: Unsubscribe | undefined;
  #onFinished: (() => void) | undefined;
  #finished = false;
  readonly #endedWhilePaused = new Set<number>();
  #changeListener: (() => void) | undefined;

  readonly #engine: SpeechEngine;
  readonly #audio: AudioOutput;
  readonly #lookahead: number;

  constructor(
    readonly narration: Narration,
    engine: SpeechEngine,
    audio: AudioOutput,
    lookahead = DEFAULT_LOOKAHEAD,
  ) {
    this.#engine = engine;
    this.#audio = audio;
    this.#lookahead = lookahead;
  }

  /** El registro se entera de que la sesión terminó (stop, fin o error). */
  setOnFinished(fn: () => void): void {
    this.#onFinished = fn;
  }

  /** Avisa tras cada cambio de estado o de cursor (para que la UI se actualice). */
  onChange(listener: () => void): void {
    this.#changeListener = listener;
  }

  #changed(): void {
    this.#changeListener?.();
  }

  get isFinished(): boolean {
    return this.#finished;
  }

  /** idle|stopped|error → preparing → playing; empieza a sintetizar desde el cursor. */
  async start(): Promise<void> {
    const n = this.narration;
    n.play();
    this.#changed();
    this.#controller = new AbortController();
    const { signal } = this.#controller;
    this.#unsubscribe = this.#audio.onSegmentEnded((i) => this.#handleSegmentEnded(i));
    try {
      await this.#engine.prepare(signal);
    } catch (e) {
      if (signal.aborted || n.state !== 'preparing') return; // detenida mientras preparaba
      this.#fail(e, 'AV_ENGINE_INIT_FAILED');
      throw e;
    }
    if (signal.aborted || n.state !== 'preparing') return;
    n.prepared();
    this.#audio.setRate(n.rate.value);
    this.#audio.resume();
    this.#changed();
    void this.#pump(n.cursor, signal);
  }

  pause(): void {
    this.narration.pause();
    this.#engine.pause?.();
    this.#audio.pause();
    this.#changed();
  }

  resume(): void {
    this.narration.resume();
    this.#engine.resume?.();
    this.#audio.resume();
    this.#changed();
    while (
      this.narration.state === 'playing' &&
      this.#endedWhilePaused.delete(this.narration.cursor)
    ) {
      this.#handleSegmentEnded(this.narration.cursor);
    }
    this.#wake();
  }

  stop(): void {
    this.narration.stop();
    this.#finish();
    this.#changed();
  }

  /** Salta al segmento `index`: descarta lo encolado y re-sintetiza desde ahí. */
  seek(index: number): void {
    const n = this.narration;
    n.seek(index);
    this.#controller.abort();
    this.#controller = new AbortController();
    this.#endedWhilePaused.clear();
    this.#audio.clear();
    this.#wake();
    this.#changed();
    void this.#pump(index, this.#controller.signal);
  }

  /** Cierra la sesión sin tocar el estado (lo usa el registro al reemplazarla). */
  #finish(): void {
    if (this.#finished) return;
    this.#finished = true;
    this.#controller.abort();
    this.#unsubscribe?.();
    this.#audio.clear();
    this.#endedWhilePaused.clear();
    this.#wake();
    this.#onFinished?.();
  }

  #handleSegmentEnded(index: number): void {
    const n = this.narration;
    if (this.#finished) return;
    // El worklet puede haber enviado el fin justo antes de recibir la pausa.
    if (n.state === 'paused' && index >= n.cursor) this.#endedWhilePaused.add(index);
    if (n.state !== 'playing' || index !== n.cursor) return;
    n.segmentEnded();
    if ((n.state as NarrationState) === 'stopped') this.#finish();
    else this.#wake();
    this.#changed();
  }

  #fail(error: unknown, fallbackCode: string): void {
    const code = error instanceof DomainError ? error.code : fallbackCode;
    const { state } = this.narration;
    if (state === 'preparing' || state === 'playing' || state === 'paused') {
      this.narration.fail(code);
    }
    this.#finish();
    this.#changed();
  }

  #wake(): void {
    const ws = this.#waiters;
    this.#waiters = [];
    for (const w of ws) w();
  }

  async #waitWindow(index: number, signal: AbortSignal): Promise<void> {
    while (!signal.aborted && this.#outsideWindow(index)) {
      await new Promise<void>((resolve) => this.#waiters.push(resolve));
    }
  }

  #outsideWindow(index: number): boolean {
    const n = this.narration;
    if (this.#engine.kind.value === 'web-speech') {
      return n.state === 'paused' || index > n.cursor;
    }
    return index - n.cursor > this.#lookahead;
  }

  async #pump(from: number, signal: AbortSignal): Promise<void> {
    const n = this.narration;
    try {
      for (let i = from; i < n.segments.length; i++) {
        await this.#waitWindow(i, signal);
        if (signal.aborted) return;
        await this.#synthesizeSegment(i, signal);
      }
    } catch (e) {
      if (signal.aborted) return;
      this.#fail(e, 'AV_SYNTHESIS_FAILED');
    }
  }

  async #synthesizeSegment(index: number, signal: AbortSignal): Promise<void> {
    const n = this.narration;
    const segment = n.segments[index];
    if (segment === undefined) return;
    let held: AudioChunk | undefined;
    for await (const chunk of this.#engine.synthesize(segment.text, n.voice, signal)) {
      if (signal.aborted) return;
      if (held !== undefined) this.#audio.enqueue(index, held, false);
      held = chunk;
    }
    if (signal.aborted) return;
    if (held === undefined) {
      throw new SessionError('AV_SYNTHESIS_FAILED', 'El motor no produjo audio', {
        recoverable: true,
        details: { segment: index },
      });
    }
    this.#audio.enqueue(index, held, true);
  }
}
