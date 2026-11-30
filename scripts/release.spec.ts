import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const workflow = readFileSync(resolve(__dirname, '../.github/workflows/release.yml'), 'utf8');

it('valida el paquete y publica desde main mediante npm Trusted Publishing', () => {
  expect(workflow).toMatch(/^\s*version-script: pnpm changeset version$/m);
  expect(workflow).toMatch(/^\s*publish-script: pnpm changeset publish$/m);
  expect(workflow).toMatch(/^\s*id-token: write/m);
  expect(workflow).toContain('environment: npm-publish');
  expect(workflow).toContain("if: github.ref == 'refs/heads/main'");
  expect(workflow).toContain('workflow_dispatch:');
  expect(workflow).toContain('npm install -g npm@^11.5.1');
  expect(workflow).toContain('npm_config_npm_path=$(npm root -g)/npm/bin/npm-cli.js');
  expect(workflow).not.toContain('vars.NPM_PUBLISH_ENABLED');
  expect(workflow).not.toContain('registry-url:');
  expect(workflow).toContain('pnpm pack --out "$RUNNER_TEMP/article-voice.tgz"');
  expect(workflow).toContain('npm install "$RUNNER_TEMP/article-voice.tgz"');
  expect(workflow).toContain("await import('article-voice')");
  expect(workflow).toContain('path: ${{ runner.temp }}/article-voice.tgz');
});
