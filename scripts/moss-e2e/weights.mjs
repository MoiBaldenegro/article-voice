import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

export const revisions = {
  tts: 'f52645cb467506d8e18e746ddd59482685b74e58',
  codec: 'ceff0d0749bfb3fa2d61149794ec6feef0d1e1ae',
  runtime: 'dc75ef90620157bc73cd2950614c79b4eba3ee01',
};

const specs = {
  'OpenMOSS-Team/MOSS-TTS-Nano-100M-ONNX': revisions.tts,
  'OpenMOSS-Team/MOSS-Audio-Tokenizer-Nano-ONNX': revisions.codec,
};

function hasWeights(models) {
  const manifest = join(models, 'manifest.json');
  if (!existsSync(manifest)) return false;
  const files = JSON.parse(readFileSync(manifest, 'utf8'));
  return Object.entries(specs).every(([repo, commit]) => {
    const entries = files.filter((file) => file.repo === repo);
    return (
      entries.length > 0 &&
      entries.every(
        (file) =>
          file.commit === commit &&
          statSync(join(models, repo.replace('/', '__'), file.path), { throwIfNoEntry: false })
            ?.size === file.size,
      )
    );
  });
}

export async function ensureWeights(spike, models) {
  if (!hasWeights(models)) {
    console.log('Descargando pesos públicos de Hugging Face…');
    const result = spawnSync(
      process.execPath,
      [
        join(spike, 'scripts/download-models.mjs'),
        ...Object.entries(specs).map(([repo, commit]) => `${repo}@${commit}`),
        '--out',
        models,
      ],
      { stdio: 'inherit', timeout: 600_000 },
    );
    if (result.status !== 0) {
      throw new Error(`Descarga de pesos: ${result.error?.message ?? `código ${result.status}`}`);
    }
  }

  const dir = join(models, 'ref-runtime', revisions.runtime);
  const filename = join(dir, 'ort_cpu_runtime.py');
  if (!existsSync(filename)) {
    const res = await fetch(
      `https://raw.githubusercontent.com/OpenMOSS/MOSS-TTS-Nano/${revisions.runtime}/ort_cpu_runtime.py`,
      { signal: AbortSignal.timeout(30_000) },
    );
    if (!res.ok) throw new Error(`Descarga del runtime de MOSS: HTTP ${res.status}`);
    mkdirSync(dir, { recursive: true });
    writeFileSync(filename, await res.text());
  }
  return dir;
}
