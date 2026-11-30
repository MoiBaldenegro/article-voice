import { readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { expect, test } from '@playwright/test';

const require = createRequire(import.meta.url);
const {
  budget,
  minGzipSize,
}: {
  budget: number;
  minGzipSize: (esm: Buffer, path: string) => number;
} = require('../../scripts/measure-esm.cjs');

const expected = { core: 'object', hasError: 'function', registered: 'function' };

for (const page of ['vite.html', 'plain.html']) {
  test(`dist/ funciona desde ${page}`, async ({ page: p }) => {
    const errors: string[] = [];
    const modules: string[] = [];
    p.on('pageerror', (e) => errors.push(String(e)));
    p.on('request', (request) => {
      const path = new URL(request.url()).pathname;
      if (path.startsWith('/dist/') && path.endsWith('.js')) modules.push(path);
    });
    await p.goto(`/${page}`);
    await p.waitForFunction(() => '__result' in window);
    expect(await p.evaluate(() => (window as unknown as { __result: unknown }).__result)).toEqual(
      expected,
    );
    expect(errors).toEqual([]);
    if (page === 'plain.html') expect(modules).toEqual(['/dist/index.js']);
  });
}

test('el snippet del README monta el lector con un máximo de 15 kB min+gzip hasta ready', async ({
  page,
  baseURL,
}, testInfo) => {
  const errors: string[] = [];
  const modules = new Set<string>();
  const origin = new URL(baseURL!).origin;
  page.on('pageerror', (error) => errors.push(String(error)));
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (
      url.origin === origin &&
      url.pathname.startsWith('/dist/') &&
      url.pathname.endsWith('.js')
    ) {
      modules.add(url.pathname);
    }
  });
  await page.addInitScript(() => {
    document.addEventListener('article-voice:ready', (event) => {
      (event.target as HTMLElement).setAttribute('data-test-ready', '');
    });
  });

  await page.goto('/snippet.html');
  const reader = page.locator('article-voice[data-test-ready]');
  await expect(reader).toBeAttached();
  expect(await reader.evaluate((el) => el instanceof customElements.get('article-voice')!)).toBe(
    true,
  );
  expect(errors).toEqual([]);
  expect(modules.has('/dist/index.js')).toBe(true);

  const files = await Promise.all(
    [...modules].sort().map(async (path) => {
      const file = new URL(`../..${path}`, import.meta.url);
      return { path, minGzip: minGzipSize(await readFile(file), path.slice(1)) };
    }),
  );
  const minGzip = files.reduce((total, file) => total + file.minGzip, 0);
  const report = { files, minGzip, budget };
  const json = JSON.stringify(report, null, 2);
  const reportPath = testInfo.outputPath('esm-hasta-ready.json');
  await writeFile(reportPath, json);
  await testInfo.attach('esm-hasta-ready.json', {
    path: reportPath,
    contentType: 'application/json',
  });
  expect(minGzip, json).toBeLessThanOrEqual(budget);
});
