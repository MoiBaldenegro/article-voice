import assert from 'node:assert/strict';

export const repetitions = 20;
export const playbackSeconds = 600;
export const firstAudioLimitMs = 2000;
export const startText = 'El texto se divide en frases cortas para que la voz arranque pronto.';
export const continuityText = [
  'Escuchar un artículo mientras haces otra cosa es cada vez más común.',
  'Basta con pulsar un botón y la página empieza a leerse en voz alta.',
  startText,
  'Mientras suena, la frase que se está leyendo queda resaltada en la página.',
  'Puedes pausar, reanudar o detener la lectura en cualquier momento.',
  'También puedes cambiar la velocidad para que se ajuste a tu ritmo.',
  'Si el servidor de voz no responde, el componente usa la voz del sistema y sigue funcionando.',
  'Este ejemplo reúne más de ciento veinte palabras para que el detector reconozca el artículo.',
  'Sustituye este texto por el contenido de tu propio sitio y apunta el atributo de servidor a tu dirección.',
  'Así cualquier persona podrá escuchar tus artículos sin instalar nada, directamente desde el navegador, con la comodidad de una lectura continua.',
];

// Se ejecuta en el AudioWorklet con el procesador del build. La prueba usa rate=1:
// cada muestra que el procesador puede consumir ocupa un frame de salida.
export function instrumentPlayback(Base, seconds) {
  return class extends Base {
    firstFrame;
    gap;
    pcmFrames = 0;
    complete = false;

    process(inputs, outputs) {
      const quantum = outputs[0]?.[0]?.length ?? 0;
      if (this.complete || this.paused || !quantum) return super.process(inputs, outputs);
      if (this.rate !== 1) throw new Error('La medición requiere rate=1');

      let available = -this.pos;
      for (const chunk of this.queue) {
        available += chunk.s.length;
        if (available >= quantum) break;
      }
      const frames = Math.min(quantum, available);
      const frame = currentFrame;
      if (frames > 0) {
        if (this.firstFrame === undefined) {
          this.firstFrame = frame;
          this.port.postMessage({ type: 'perf-first', frame, sampleRate });
        }
        if (this.gap) {
          this.port.postMessage({ type: 'perf-gap', ...this.gap, frames: frame - this.gap.frame });
          this.gap = undefined;
        }
      }

      const result = super.process(inputs, outputs);
      const target = seconds * sampleRate;
      const next = this.pcmFrames + frames;
      if (target && next >= target) {
        this.complete = true;
        this.port.postMessage({
          type: 'perf-complete',
          pcmFrames: target,
          elapsedFrames: frame - this.firstFrame + target - this.pcmFrames,
        });
      } else if (frames < quantum && this.firstFrame !== undefined && !this.gap) {
        this.gap = { frame: frame + frames, boundary: !this.midSegment };
      }
      this.pcmFrames = next;
      return result;
    }
  };
}

export function instrumentModule(source) {
  // El nombre local intercepta el registro del módulo sin cambiar el AudioWorklet distribuido.
  return `const registerProcessor = (name, Base) =>
    globalThis.registerProcessor(name, (${instrumentPlayback})(Base, ${playbackSeconds}));
${source}`;
}

export function summarizeStarts(times) {
  assert.equal(times.length, repetitions);
  assert(
    times.every((ms) => Number.isFinite(ms) && ms > 0),
    'TTFA inválido',
  );
  const sorted = [...times].sort((a, b) => a - b);
  const p95Ms = sorted[Math.ceil(0.95 * sorted.length) - 1];
  return {
    samplesMs: times,
    p95Ms,
    limitMs: firstAudioLimitMs,
    meetsLimit: p95Ms <= firstAudioLimitMs,
  };
}

export function summarizePlayback({ complete, gaps, firstFrame, sampleRate, ends, underruns }) {
  assert.equal(complete.pcmFrames, playbackSeconds * sampleRate);
  assert(ends.length > 1, 'La prueba no cruzó los límites de segmento');
  const cuts = gaps.map(({ frame, frames, boundary }) => ({
    atMs: ((frame - firstFrame) * 1000) / sampleRate,
    durationMs: (frames * 1000) / sampleRate,
    boundary,
  }));
  const boundaryCuts = cuts.filter((gap) => gap.boundary).length;
  assert.equal(
    complete.elapsedFrames - complete.pcmFrames,
    gaps.reduce((sum, gap) => sum + gap.frames, 0),
  );
  return {
    sampleRate,
    pcmSeconds: complete.pcmFrames / sampleRate,
    elapsedSeconds: complete.elapsedFrames / sampleRate,
    segmentsCompleted: ends.length,
    boundaryCuts,
    withinSegmentCuts: cuts.length - boundaryCuts,
    cuts,
    workletUnderruns: underruns,
    limit: 0,
    meetsLimit: cuts.length === 0,
  };
}

function observePlayback() {
  const stats = (window.mossPerformance = { gaps: [], ends: [], underruns: 0, errors: [] });
  document.addEventListener(
    'click',
    (event) => {
      if (event.composedPath().some((node) => node.getAttribute?.('part') === 'play')) {
        stats.clickedAt = performance.now();
      }
    },
    true,
  );
  for (const type of ['error', 'fallback', 'ended']) {
    document.addEventListener(`article-voice:${type}`, (event) => {
      if (type === 'ended') stats.ended = true;
      else stats.errors.push({ type, detail: event.detail });
    });
  }
  const WorkletNode = window.AudioWorkletNode;
  window.AudioWorkletNode = class extends WorkletNode {
    constructor(context, name, options) {
      super(context, name, options);
      window.mossContext = context;
      this.addEventListener('processorerror', () => stats.errors.push('processorerror'));
      this.port.addEventListener('message', ({ data }) => {
        if (data.type === 'perf-first') {
          stats.firstFrame = data.frame;
          stats.sampleRate = data.sampleRate;
        } else if (data.type === 'perf-gap') stats.gaps.push(data);
        else if (data.type === 'perf-complete') stats.complete = data;
        else if (data.type === 'ended') stats.ends.push(data.segmentIndex);
        else if (data.type === 'underrun') stats.underruns++;
      });
    }
  };
}

async function measure(browser, url, long = false) {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  try {
    await page.addInitScript(observePlayback);
    await page.goto(url);
    await page.waitForFunction(() => {
      const stats = window.mossPerformance;
      if (stats.errors.length) throw new Error(JSON.stringify(stats.errors));
      return Boolean(document.querySelector('article-voice')?.article);
    });
    await page.locator('article-voice button[part="play"]').click();
    await page.waitForFunction(
      () => {
        const stats = window.mossPerformance;
        if (stats.errors.length) throw new Error(JSON.stringify(stats.errors));
        if (stats.firstFrame === undefined) return false;
        const stamp = window.mossContext.getOutputTimestamp();
        if (!(stamp.contextTime > 0 && stamp.performanceTime > 0)) return false;
        stats.firstAudioMs =
          stamp.performanceTime +
          1000 * (stats.firstFrame / stats.sampleRate - stamp.contextTime) -
          stats.clickedAt;
        return true;
      },
      null,
      { timeout: 20_000 },
    );
    if (long) {
      let previous = -1;
      const deadline = performance.now() + 900_000;
      while (performance.now() < deadline) {
        const progress = await page.waitForFunction(
          (n) => {
            const stats = window.mossPerformance;
            if (stats.errors.length) throw new Error(JSON.stringify(stats.errors));
            if (stats.ended && !stats.complete)
              throw new Error('El artículo terminó antes de 600 s');
            return stats.complete || stats.ends.length >= n + 10
              ? { done: Boolean(stats.complete), segments: stats.ends.length }
              : false;
          },
          previous,
          { timeout: Math.max(1, Math.min(180_000, deadline - performance.now())), polling: 250 },
        );
        const { done, segments } = await progress.jsonValue();
        await progress.dispose();
        console.log(`[continuidad] ${segments} segmentos completados`);
        if (done) break;
        previous = segments;
      }
    }
    const stats = await page.evaluate(() => window.mossPerformance);
    assert.deepEqual([...errors, ...stats.errors], []);
    if (long) assert(stats.complete, 'La narración superó el plazo de 15 minutos');
    return stats;
  } finally {
    await page.close();
  }
}

export async function checkPerformance(browser, base, report) {
  report.firstAudio = { samplesMs: [] };
  for (let i = 0; i < repetitions; i++) {
    const { firstAudioMs } = await measure(browser, `${base}/start`);
    report.firstAudio.samplesMs.push(firstAudioMs);
    console.log(`[primer audio ${i + 1}/${repetitions}] ${firstAudioMs.toFixed(1)} ms`);
  }
  report.firstAudio = summarizeStarts(report.firstAudio.samplesMs);
  report.playback = summarizePlayback(await measure(browser, `${base}/continuity`, true));
}
