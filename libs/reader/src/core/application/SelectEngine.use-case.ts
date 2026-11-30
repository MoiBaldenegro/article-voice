// CU-06: elegir el motor (ADR-0014 con ADR-0018, RN-13).
// `auto`: moss-server si hay `server-url` y responde; si no, web-speech (respaldo, con aviso);
// moss-browser requiere una solicitud explícita y una composición que lo incluya.

import { DomainError } from '../domain/exceptions/errors.js';
import type { DeviceCapabilities } from '../domain/outbound/DeviceCapabilities.port.js';
import { EngineKind, type EngineKindValue } from '../domain/value-objects/EngineKind.js';

export const SYSTEM_VOICE_LABEL = 'voz del sistema';

export type FallbackReason =
  'no-server-url' | 'server-unreachable' | 'server-synthesis-failed' | 'moss-browser-unavailable';

export interface FallbackEvent {
  readonly from: 'moss-browser' | 'moss-server' | 'auto';
  readonly to: 'web-speech';
  readonly reason: FallbackReason;
  readonly label: typeof SYSTEM_VOICE_LABEL;
}

export interface SelectEngineInput {
  readonly engine?: EngineKind;
  readonly serverUrl?: string | undefined;
  /** Indica si la composición incluye el motor moss-browser. Por defecto, sí. */
  readonly mossBrowserAvailable?: boolean;
  /** Opción `fallback`; por defecto `web-speech`. */
  readonly fallback?: 'web-speech' | 'none';
}

export interface SelectEngineOutput {
  readonly kind: Exclude<EngineKindValue, 'auto'>;
  /** true si se usa web-speech porque el motor preferido no estaba disponible. */
  readonly fallback: boolean;
  /** Etiqueta visible (RN-13); presente siempre que suene la voz del sistema. */
  readonly label?: typeof SYSTEM_VOICE_LABEL;
}

/** ¿Responde el servidor? No debe lanzar; `false` = no disponible. */
export type ServerProbe = (serverUrl: string, signal?: AbortSignal) => Promise<boolean>;

class EngineUnavailableError extends DomainError {}

export class SelectEngine {
  readonly #capabilities: DeviceCapabilities;
  readonly #probe: ServerProbe;
  readonly #onFallback: ((event: FallbackEvent) => void) | undefined;

  constructor(
    capabilities: DeviceCapabilities,
    probe: ServerProbe,
    onFallback?: (event: FallbackEvent) => void,
  ) {
    this.#capabilities = capabilities;
    this.#probe = probe;
    this.#onFallback = onFallback;
  }

  async execute(input: SelectEngineInput = {}, signal?: AbortSignal): Promise<SelectEngineOutput> {
    const requested = (input.engine ?? EngineKind.DEFAULT).value;
    const allowFallback = (input.fallback ?? 'web-speech') === 'web-speech';

    if (requested === 'moss-browser') {
      if (input.mossBrowserAvailable !== false) return { kind: 'moss-browser', fallback: false };
      return this.#systemVoiceFallback(requested, 'moss-browser-unavailable', allowFallback);
    }
    if (requested === 'moss-server') {
      if (!input.serverUrl) throw unavailable('engine="moss-server" requiere server-url');
      return { kind: 'moss-server', fallback: false };
    }
    if (requested === 'web-speech') {
      await this.#assertSystemVoice();
      return systemVoice(false);
    }

    // auto
    if (!input.serverUrl) return this.#systemVoiceFallback('auto', 'no-server-url', allowFallback);
    return (await this.#safeProbe(input.serverUrl, signal))
      ? { kind: 'moss-server', fallback: false }
      : this.#systemVoiceFallback('moss-server', 'server-unreachable', allowFallback);
  }

  async #systemVoiceFallback(
    from: FallbackEvent['from'],
    reason: FallbackReason,
    allowFallback: boolean,
  ): Promise<SelectEngineOutput> {
    if (!allowFallback) {
      throw unavailable('Ningún motor disponible y fallback="none"', { reason });
    }
    await this.#assertSystemVoice();
    this.#onFallback?.({
      from,
      to: 'web-speech',
      reason,
      label: SYSTEM_VOICE_LABEL,
    });
    return systemVoice(true);
  }

  async #safeProbe(url: string, signal?: AbortSignal): Promise<boolean> {
    try {
      return await this.#probe(url, signal);
    } catch {
      return false;
    }
  }

  async #assertSystemVoice(): Promise<void> {
    const caps = await this.#capabilities.detect();
    if (!caps.speechSynthesis) throw unavailable('Este dispositivo no tiene voz del sistema');
  }
}

function systemVoice(fallback: boolean): SelectEngineOutput {
  return { kind: 'web-speech', fallback, label: SYSTEM_VOICE_LABEL };
}

function unavailable(message: string, details?: Record<string, unknown>): EngineUnavailableError {
  return new EngineUnavailableError('AV_ENGINE_UNAVAILABLE', message, {
    ...(details ? { details } : {}),
  });
}
