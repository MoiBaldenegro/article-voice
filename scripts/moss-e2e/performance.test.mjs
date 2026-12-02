import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';
import { instrumentModule, summarizePlayback, summarizeStarts } from './performance.mjs';

test('el p95 de 20 repeticiones usa la posición 19 y acepta 2000 ms', () => {
  const times = [2100, ...Array(18).fill(1900), 2000];
  const result = summarizeStarts(times);
  assert.equal(result.p95Ms, 2000);
  assert.equal(result.meetsLimit, true);
  times[19]++;
  assert.equal(summarizeStarts(times).meetsLimit, false);
  assert.throws(() => summarizeStarts(times.slice(1)));
});

test('mide el primer PCM y los vacíos a mitad y entre segmentos en frames de salida', () => {
  const messages = [];
  let playback;
  const context = {
    sampleRate: 1,
    currentFrame: 0,
    AudioWorkletProcessor: class {
      port = { postMessage: (data) => messages.push(data) };
    },
    registerProcessor: (_name, Processor) => (playback = new Processor()),
  };
  const source = readFileSync(
    new URL('../../src/infrastructure/audio/playbackProcessor.js', import.meta.url),
    'utf8',
  );
  runInNewContext(instrumentModule(source), context);
  const render = (frames) => {
    playback.process([], [[new Float32Array(frames)]]);
    context.currentFrame += frames;
  };
  const enqueue = (segmentIndex, frames, last) =>
    playback.port.onmessage({
      data: { type: 'chunk', segmentIndex, samples: new Float32Array(frames), last },
    });

  render(8);
  enqueue(0, 2, false);
  render(8);
  enqueue(0, 3, true);
  render(8);
  enqueue(1, 1, true);
  enqueue(2, 594, true);
  render(596);
  render(8);

  const select = (type) => messages.filter((m) => m.type === type);
  const [first] = select('perf-first');
  assert.equal(first.frame, 8);
  const result = summarizePlayback({
    complete: select('perf-complete')[0],
    gaps: select('perf-gap'),
    firstFrame: first.frame,
    sampleRate: first.sampleRate,
    ends: select('ended'),
    underruns: select('underrun').length,
  });
  assert.equal(result.elapsedSeconds, 611);
  assert.deepEqual(result.cuts, [
    { atMs: 2000, durationMs: 6000, boundary: false },
    { atMs: 11000, durationMs: 5000, boundary: true },
  ]);
  assert.equal(result.withinSegmentCuts, 1);
  assert.equal(result.boundaryCuts, 1);
  assert.equal(result.workletUnderruns, 1);
  assert.equal(result.meetsLimit, false);
});
