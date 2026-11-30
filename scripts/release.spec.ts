import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const workflow = readFileSync(resolve(__dirname, '../.github/workflows/release.yml'), 'utf8');

it('prepara el PR de versión y valida el tarball para publicación manual', () => {
  expect(workflow).toMatch(/^\s*version-script: pnpm changeset version$/m);
  expect(workflow).not.toMatch(/^\s*(?:publish-script|id-token):/m);
  expect(workflow).toContain('pnpm pack --out "$RUNNER_TEMP/article-voice.tgz"');
  expect(workflow).toContain('npm install "$RUNNER_TEMP/article-voice.tgz"');
  expect(workflow).toContain("await import('article-voice')");
  expect(workflow).toContain('path: ${{ runner.temp }}/article-voice.tgz');
});
