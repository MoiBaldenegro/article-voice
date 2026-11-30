const { readFileSync, unlinkSync } = require('node:fs');
const { posix, resolve } = require('node:path');
const { gzipSync } = require('node:zlib');
const { transformSync } = require('esbuild');

const esmPath = 'dist/index.js';
const budget = 15_000;

function minGzipSize(esm, path) {
  const { code } = transformSync(esm.toString('utf8'), {
    minify: true,
    format: 'esm',
    target: 'es2022',
    sourcefile: path,
  });
  return gzipSync(code).length;
}

function measureEsm(esm, metafile, path = esmPath) {
  const entry = metafile.outputs[path];
  if (!entry) {
    throw new Error(`Falta la salida ${path} en el metarchivo del build.`);
  }

  const inputs = Object.entries(entry.inputs)
    .map(([path, { bytesInOutput }]) => ({ path, bytes: bytesInOutput }))
    .sort((a, b) => b.bytes - a.bytes);

  return {
    gzip: gzipSync(esm).length,
    minGzip: minGzipSize(esm, path),
    raw: esm.length,
    unattributed: esm.length - inputs.reduce((total, input) => total + input.bytes, 0),
    inputs,
  };
}

function measureDistribution(metafile, read) {
  const initial = new Set();
  function visit(path) {
    if (initial.has(path)) return;
    const output = metafile.outputs[path];
    if (!output) throw new Error(`Falta la salida ${path} en el metarchivo del build.`);

    initial.add(path);
    for (const dependency of output.imports ?? []) {
      if (dependency.kind !== 'import-statement') continue;
      if (!dependency.external) visit(dependency.path);
      else if (dependency.path.startsWith('.'))
        visit(posix.join(posix.dirname(path), dependency.path));
    }
  }
  visit(esmPath);

  const modules = Object.keys(metafile.outputs)
    .filter((path) => path.endsWith('.js'))
    .map((path) => ({ path, ...measureEsm(read(path), metafile, path) }));
  const sum = (files) => files.reduce((bytes, file) => bytes + file.minGzip, 0);
  return {
    modules,
    initialMinGzip: sum(modules.filter(({ path }) => initial.has(path))),
    totalMinGzip: sum(modules),
  };
}

if (require.main === module) {
  const root = resolve(__dirname, '..');
  const metafilePath = resolve(root, 'dist/metafile-esm.json');
  const metafile = JSON.parse(readFileSync(metafilePath, 'utf8'));
  unlinkSync(metafilePath);
  const { modules, initialMinGzip, totalMinGzip } = measureDistribution(metafile, (path) =>
    readFileSync(resolve(root, path)),
  );
  const { gzip, minGzip, raw, unattributed, inputs } = modules.find(({ path }) => path === esmPath);

  process.stdout.write(
    [
      `${esmPath} gzip: ${gzip} bytes`,
      `${esmPath} min+gzip: ${minGzip} bytes`,
      `ESM de entrada con imports estaticos min+gzip: ${initialMinGzip} bytes (limite ${budget})`,
      `ESM distribuido, todos los modulos min+gzip: ${totalMinGzip} bytes`,
      ...modules
        .filter(({ path }) => path !== esmPath)
        .map((file) => `${file.path} min+gzip: ${file.minGzip} bytes`),
      '',
      `Desglose por módulo (bytes sin minificar ni comprimir, ${raw} en total):`,
      ...inputs.map(({ path, bytes }) => `${bytes}\t${path}`),
      `${unattributed}\tCódigo generado sin atribución a un módulo`,
      '',
    ].join('\n'),
  );
  if (initialMinGzip > budget) process.exitCode = 1;
}

module.exports = { measureDistribution, measureEsm, minGzipSize, budget };
