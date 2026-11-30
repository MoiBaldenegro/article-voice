import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve, sep } from 'node:path';

it('excluye las copias en temp del descubrimiento de suites y paquetes', () => {
  const root = resolve(__dirname, '..');
  const temp = join(root, 'temp');
  mkdirSync(temp, { recursive: true });
  const copy = mkdtempSync(join(temp, 'jest-discovery-'));

  try {
    writeFileSync(join(copy, 'package.json'), JSON.stringify({ name: 'article-voice' }));
    writeFileSync(join(copy, 'failing.spec.ts'), "it('falla', () => expect(true).toBe(false));\n");

    const { error, status, stdout, stderr } = spawnSync(
      process.execPath,
      [
        require.resolve('jest/bin/jest'),
        '--listTests',
        '--json',
        '--runInBand',
        '--no-cache',
        '--cacheDirectory',
        join(copy, 'cache'),
      ],
      { cwd: root, encoding: 'utf8', timeout: 30_000 },
    );

    if (error) throw error;
    expect(status).toBe(0);
    expect(stderr).not.toMatch(/Haste module naming collision/i);
    const tests: string[] = JSON.parse(stdout);
    expect(tests.some((file) => file.startsWith(temp + sep))).toBe(false);
    expect(tests).toContain(join(root, 'scripts', 'release.spec.ts'));
    for (const directory of ['src', 'libs', 'examples']) {
      expect(tests.some((file) => file.startsWith(join(root, directory) + sep))).toBe(true);
    }
  } finally {
    rmSync(copy, { recursive: true, force: true });
  }
}, 35_000);
