const { readFileSync, unlinkSync } = require('node:fs');
const { resolve } = require('node:path');
const { gzipSync } = require('node:zlib');
const { transformSync } = require('esbuild');

const esmPath = 'dist/index.js';

function measureEsm(esm, metafile) {
  const entry = metafile.outputs[esmPath];
  if (!entry) {
    throw new Error(`Falta la salida ${esmPath} en el metarchivo del build.`);
  }

  const { code } = transformSync(esm.toString('utf8'), {
    minify: true,
    format: 'esm',
    target: 'es2022',
    sourcefile: esmPath,
  });
  const inputs = Object.entries(entry.inputs)
    .map(([path, { bytesInOutput }]) => ({ path, bytes: bytesInOutput }))
    .sort((a, b) => b.bytes - a.bytes);

  return {
    gzip: gzipSync(esm).length,
    minGzip: gzipSync(code).length,
    raw: esm.length,
    unattributed: esm.length - inputs.reduce((total, input) => total + input.bytes, 0),
    inputs,
  };
}

if (require.main === module) {
  const root = resolve(__dirname, '..');
  const esm = readFileSync(resolve(root, esmPath));
  const metafilePath = resolve(root, 'dist/metafile-esm.json');
  const metafile = JSON.parse(readFileSync(metafilePath, 'utf8'));
  unlinkSync(metafilePath);
  const { gzip, minGzip, raw, unattributed, inputs } = measureEsm(esm, metafile);

  process.stdout.write(
    [
      `${esmPath} gzip: ${gzip} bytes`,
      `${esmPath} min+gzip: ${minGzip} bytes`,
      '',
      `Desglose por módulo (bytes sin minificar ni comprimir, ${raw} en total):`,
      ...inputs.map(({ path, bytes }) => `${bytes}\t${path}`),
      `${unattributed}\tCódigo generado sin atribución a un módulo`,
      '',
    ].join('\n'),
  );
}

module.exports = { measureEsm };
