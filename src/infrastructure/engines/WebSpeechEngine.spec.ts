import { VoiceId, type AudioChunk } from '../../../libs/reader/src/core-api.js';
import { speechEngineContract } from '../../../libs/reader/src/core/domain/outbound/testing/contracts.js';
import {
  WebSpeechEngine,
  type SpeechSynthesisLike,
  type SystemVoice,
  type UtteranceLike,
} from './WebSpeechEngine.js';

const VOICES: SystemVoice[] = [
  { name: 'Sabina', voiceURI: 'sabina', lang: 'es-MX', localService: true, default: false },
  { name: 'Zira', voiceURI: 'zira', lang: 'en-US', localService: true, default: false },
];

const localVoice = (name: string, extra: Partial<SystemVoice> = {}): SystemVoice => ({
  name,
  voiceURI: name,
  lang: 'es-MX',
  localService: true,
  default: false,
  ...extra,
});

class FakeSynthesis implements SpeechSynthesisLike {
  spoken: UtteranceLike[] = [];
  cancelled = 0;
  autoEnd: 'end' | 'error' | 'none' = 'end';
  errorCode = 'synthesis-failed';
  private listeners: (() => void)[] = [];
  constructor(public voices: SystemVoice[] = VOICES) {}
  getVoices(): SystemVoice[] {
    return this.voices;
  }
  speak(u: UtteranceLike): void {
    this.spoken.push(u);
    if (this.autoEnd === 'end') queueMicrotask(() => u.onend?.());
    if (this.autoEnd === 'error') queueMicrotask(() => u.onerror?.({ error: this.errorCode }));
  }
  cancel(): void {
    this.cancelled++;
  }
  addEventListener(_t: 'voiceschanged', l: () => void): void {
    this.listeners.push(l);
  }
  removeEventListener(_t: 'voiceschanged', l: () => void): void {
    this.listeners = this.listeners.filter((x) => x !== l);
  }
  fireVoicesChanged(): void {
    [...this.listeners].forEach((l) => l());
  }
}

const utterance = (text: string): UtteranceLike => ({
  text,
  lang: '',
  rate: 1,
  voice: null,
  onend: null,
  onerror: null,
});
const make = (synthesis: SpeechSynthesisLike | undefined, extra = {}): WebSpeechEngine =>
  new WebSpeechEngine({ synthesis, createUtterance: utterance, ...extra });

speechEngineContract('WebSpeechEngine', () => make(new FakeSynthesis()));

describe('WebSpeechEngine', () => {
  it('kind es web-speech', () => {
    expect(make(new FakeSynthesis()).kind.value).toBe('web-speech');
  });

  it('habla el texto con la voz e idioma elegidos y entrega un fragmento al terminar', async () => {
    const s = new FakeSynthesis();
    const e = make(s, { rate: 1.2 });
    await e.prepare();
    const chunks: AudioChunk[] = [];
    for await (const c of e.synthesize('Hola.', e.voices()[0] as VoiceId)) chunks.push(c);
    expect(chunks).toHaveLength(1);
    expect(s.spoken[0]).toMatchObject({ text: 'Hola.', lang: 'es-MX', rate: 1.2 });
    expect(s.spoken[0]?.voice?.name).toBe('Sabina');
  });

  it('setRate aplica la nueva velocidad a la siguiente locución sin reiniciar', async () => {
    const s = new FakeSynthesis();
    const e = make(s, { rate: 1 });
    await e.prepare();
    const voice = e.voices()[0] as VoiceId;
    for await (const _ of e.synthesize('Uno.', voice)) void _;
    e.setRate(1.5);
    for await (const _ of e.synthesize('Dos.', voice)) void _;
    expect(s.spoken.map((u) => u.rate)).toEqual([1, 1.5]);
    expect(s.spoken[1]?.text).toBe('Dos.');
  });

  it('los ids de voz son válidos y únicos aunque se repitan nombres', async () => {
    const e = make(new FakeSynthesis([VOICES[0] as SystemVoice, VOICES[0] as SystemVoice]));
    await e.prepare();
    const ids = e.voices().map((v) => v.value);
    expect(new Set(ids).size).toBe(2);
  });

  it('prioriza las voces del idioma indicado', async () => {
    const e = make(new FakeSynthesis([...VOICES, localVoice('Paulina (Premium)')]), {
      language: 'en',
    });
    await e.prepare();
    expect(e.voices().map((v) => v.value)).toEqual(['zira-en-us']);
  });

  it('prioriza la variante mejorada sin cambiar los IDs de voces con nombres repetidos', async () => {
    const standard = localVoice('Paulina', { default: true });
    const premium = localVoice('Paulina', { voiceURI: 'com.example.premium.paulina' });
    const s = new FakeSynthesis([standard, premium]);
    const e = make(s, { language: 'es' });
    await e.prepare();
    expect(e.voices().map((v) => v.value)).toEqual(['paulina-es-mx-2', 'paulina-es-mx']);
    for await (const chunk of e.synthesize('Hola', VoiceId.of('paulina-es-mx'))) void chunk;
    expect(s.spoken[0]?.voice).toBe(standard);
  });

  it('si no hay una variante mejorada, usa primero la predeterminada del navegador', async () => {
    const e = make(
      new FakeSynthesis([localVoice('Sabina'), localVoice('Paulina', { default: true })]),
    );
    await e.prepare();
    expect(e.voices().map((v) => v.value)).toEqual(['paulina-es-mx', 'sabina-es-mx']);
  });

  it('conserva el respaldo en otro idioma cuando solo hay voces locales de otros idiomas', async () => {
    const s = new FakeSynthesis([
      localVoice('Paulina (Natural)', { localService: false }),
      localVoice('Zira', { lang: 'en-US' }),
    ]);
    const e = make(s, { language: 'es' });
    await e.prepare();
    expect(e.voices().map((v) => v.value)).toEqual(['zira-en-us']);
  });

  it('conserva el ID de una voz local aunque se oculte una voz remota con el mismo nombre', async () => {
    const s = new FakeSynthesis([
      localVoice('Paulina', { localService: false }),
      localVoice('Paulina'),
    ]);
    const e = make(s);
    await e.prepare();
    expect(e.voices().map((v) => v.value)).toEqual(['paulina-es-mx-2']);
  });

  it('sin speechSynthesis → AV_ENGINE_UNAVAILABLE', async () => {
    await expect(make(undefined).prepare()).rejects.toMatchObject({
      code: 'AV_ENGINE_UNAVAILABLE',
    });
  });

  it('espera a voiceschanged si no hay voces al inicio', async () => {
    const s = new FakeSynthesis([]);
    const e = make(s);
    const p = e.prepare();
    s.voices = VOICES;
    s.fireVoicesChanged();
    await p;
    expect(e.voices().length).toBe(2);
  });

  it('sin voces tras la espera → AV_ENGINE_UNAVAILABLE', async () => {
    const e = make(new FakeSynthesis([]), { voicesTimeoutMs: 5 });
    await expect(e.prepare()).rejects.toMatchObject({ code: 'AV_ENGINE_UNAVAILABLE' });
  });

  it('sigue esperando si el navegador solo ha cargado voces remotas', async () => {
    const remote = localVoice('Paulina (Natural)', { localService: false });
    const s = new FakeSynthesis([remote]);
    const e = make(s);
    const p = e.prepare();
    s.fireVoicesChanged();
    s.voices = [remote, localVoice('Sabina')];
    s.fireVoicesChanged();
    await p;
    expect(e.voices().map((v) => v.value)).toEqual(['sabina-es-mx']);
  });

  it('si solo hay voces remotas al vencer el plazo, emite AV_ENGINE_UNAVAILABLE', async () => {
    const s = new FakeSynthesis([localVoice('Paulina (Natural)', { localService: false })]);
    await expect(make(s, { voicesTimeoutMs: 5 }).prepare()).rejects.toMatchObject({
      code: 'AV_ENGINE_UNAVAILABLE',
    });
  });

  it('abortar mientras habla cancela la voz y rechaza con AV_ABORTED', async () => {
    const s = new FakeSynthesis();
    s.autoEnd = 'none';
    const e = make(s);
    await e.prepare();
    const ac = new AbortController();
    const run = (async (): Promise<void> => {
      for await (const _ of e.synthesize('Hola.', e.voices()[0] as VoiceId, ac.signal)) void _;
    })();
    ac.abort();
    await expect(run).rejects.toMatchObject({ code: 'AV_ABORTED' });
    expect(s.cancelled).toBe(1);
  });

  it('un error de la voz → AV_SYNTHESIS_FAILED; "interrupted" → AV_ABORTED', async () => {
    const s = new FakeSynthesis();
    s.autoEnd = 'error';
    const e = make(s);
    await e.prepare();
    const run = async (): Promise<void> => {
      for await (const _ of e.synthesize('x', e.voices()[0] as VoiceId)) void _;
    };
    await expect(run()).rejects.toMatchObject({ code: 'AV_SYNTHESIS_FAILED' });
    s.errorCode = 'interrupted';
    await expect(run()).rejects.toMatchObject({ code: 'AV_ABORTED' });
  });

  it('dispose cancela la voz en curso', async () => {
    const s = new FakeSynthesis();
    s.autoEnd = 'none';
    const e = make(s);
    await e.prepare();
    const chunks = e.synthesize('Hola.', VoiceId.of('sabina-es-mx'));
    const pending = chunks[Symbol.asyncIterator]().next();
    e.dispose();
    await expect(pending).rejects.toMatchObject({ code: 'AV_ABORTED' });
    expect(s.cancelled).toBe(1);
  });
});
