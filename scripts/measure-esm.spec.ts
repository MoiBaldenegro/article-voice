import { createRequire } from 'node:module';
import { gzipSync } from 'node:zlib';

const loadScript = createRequire(__filename);
const { measureDistribution, measureEsm } = loadScript('./measure-esm.cjs');

it('comprime el ESM exacto y minifica ese mismo módulo antes de volver a comprimir', () => {
  const esm = Buffer.from(`// comentario\nexport const word = 'voz';\n`);
  const metafile = { outputs: { 'dist/index.js': { inputs: {} } } };

  expect(measureEsm(esm, metafile)).toMatchObject({
    gzip: gzipSync(esm).length,
    minGzip: gzipSync('const o="voz";export{o as word};\n').length,
  });
});

it('ordena las contribuciones del ESM y contabiliza los bytes restantes', () => {
  const esm = Buffer.from(`export const word = 'más';\n`);
  const metafile = {
    outputs: {
      'dist/index.js.map': { inputs: { 'map-only.ts': { bytesInOutput: 1000 } } },
      'dist/index.js': {
        inputs: { 'a.ts': { bytesInOutput: 4 }, 'b.ts': { bytesInOutput: 9 } },
      },
    },
  };

  expect(measureEsm(esm, metafile)).toMatchObject({
    raw: esm.length,
    unattributed: esm.length - 13,
    inputs: [
      { path: 'b.ts', bytes: 9 },
      { path: 'a.ts', bytes: 4 },
    ],
  });
});

it('falla si el metarchivo no contiene la salida distribuida', () => {
  expect(() => measureEsm(Buffer.from(''), { outputs: {} })).toThrow('dist/index.js');
});

it('suma los imports estáticos una vez y mide también los módulos diferidos', () => {
  const files: Record<string, string> = {
    'dist/index.js': 'import "./shared.js"; import("./playback.js");',
    'dist/shared.js': 'import "./index.js"; export const shared = 1;',
    'dist/playback.js': 'export const audio = 2;',
  };
  const metafile = {
    outputs: {
      'dist/index.js': {
        inputs: {},
        imports: [
          { path: 'dist/shared.js', kind: 'import-statement' },
          { path: 'dist/playback.js', kind: 'dynamic-import' },
        ],
      },
      'dist/shared.js': {
        inputs: {},
        imports: [{ path: './index.js', kind: 'import-statement', external: true }],
      },
      'dist/playback.js': { inputs: {} },
      'dist/index.js.map': { inputs: {} },
    },
  };
  const read = (path: string) => Buffer.from(files[path]!);
  const { initialMinGzip, totalMinGzip } = measureDistribution(metafile, read);
  const entry = measureEsm(read('dist/index.js'), metafile).minGzip;
  const shared = measureEsm(read('dist/shared.js'), metafile, 'dist/shared.js').minGzip;
  const playback = measureEsm(read('dist/playback.js'), metafile, 'dist/playback.js').minGzip;

  expect(initialMinGzip).toBe(entry + shared);
  expect(totalMinGzip).toBe(entry + shared + playback);
});
