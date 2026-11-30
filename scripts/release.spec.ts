import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const workflow = readFileSync(resolve(__dirname, '../.github/workflows/release.yml'), 'utf8');

it('configura Release para publicar con npm Trusted Publishing sin autenticación por token', () => {
  expect(workflow).toMatch(/^ {4}environment: npm-publish$/m);
  expect(workflow).toMatch(/^ {6}id-token: write\b/m);
  expect(workflow).not.toMatch(/^\s*registry-url:/m);
  expect(workflow).not.toMatch(/^\s*(?:NODE_AUTH_TOKEN|NPM_TOKEN):/m);
  expect(workflow).toMatch(/^\s*publish-script: pnpm release$/m);
});
