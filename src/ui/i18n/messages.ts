/** Textos de la interfaz del elemento en un idioma. */
export interface Messages {
  readonly group: string;
  readonly play: string;
  readonly resume: string;
  readonly pause: string;
  readonly stop: string;
  readonly speed: string;
  readonly voice: string;
  /** Aviso cuando suena el motor de respaldo (RN-13). */
  readonly fallback: string;
  readonly genericError: string;
}
