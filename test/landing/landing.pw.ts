/* eslint-disable @typescript-eslint/no-explicit-any -- el código de la página se evalúa en el navegador (window.__avDemo) */
import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

const root = resolve(import.meta.dirname, '../..');
const site = resolve(root, '_site');
const deployedUrl = process.env.LANDING_URL;
const url = deployedUrl || pathToFileURL(resolve(site, 'index.html')).href;

test.beforeAll(() => {
  if (!deployedUrl) execFileSync('sh', ['scripts/build-landing.sh', '_site'], { cwd: root });
});

test('el audio de la demo pesa menos de 2 MB y tiene una frase por archivo', () => {
  test.skip(Boolean(deployedUrl), 'Verifica los archivos del artefacto local');
  const dir = resolve(site, 'audio');
  const oggs = readdirSync(dir).filter((f) => f.endsWith('.ogg'));
  const bytes = oggs.reduce((n, f) => n + statSync(resolve(dir, f)).size, 0);
  expect(bytes).toBeLessThan(2 * 1024 * 1024);
  const manifest = JSON.parse(readFileSync(resolve(dir, 'manifest.json'), 'utf8')) as {
    sentences: { file: string }[];
  };
  expect(manifest.sentences.map((s) => s.file)).toEqual(oggs.sort());
});

test('cada archivo de audio carga y coincide con una frase del artículo', async ({ page }) => {
  await page.goto(url);
  const sentences = await page.locator('#art-text .s').count();
  await page.waitForFunction(() => (window as any).__avDemo.durations.every((d: number) => d > 0));
  const d = await page.evaluate(() => (window as any).__avDemo.durations as number[]);
  expect(d).toHaveLength(sentences);
  d.forEach((x) => expect(x).toBeGreaterThan(1));
});

test('play hace avanzar el audio real y el resaltado lo sigue; pausa y velocidad lo controlan', async ({
  page,
}) => {
  await page.goto(url);
  await expect(page.locator('.demo-note').last()).toContainText('Audio generado con MOSS-TTS-Nano');
  await page.waitForFunction(() => (window as any).__avDemo.durations.every((d: number) => d > 0));
  await page.click('#av-play');
  await page.waitForFunction(() => (window as any).__avDemo.audio.currentTime > 0.5, undefined, {
    timeout: 15000,
  });
  const demo = () =>
    page.evaluate(() => {
      const a = (window as any).__avDemo;
      return {
        mode: a.mode,
        state: a.state,
        t: a.audio.currentTime as number,
        paused: a.audio.paused as boolean,
      };
    });
  const a = await demo();
  expect(a.mode).toBe('moss');
  expect(a.state).toBe('playing');
  await expect(page.locator('#art-text .s.now')).toHaveCount(1);
  expect(Number(await page.locator('#av-progress').getAttribute('data-elapsed'))).toBeGreaterThan(
    0,
  );

  await page.click('#av-play'); // pausa
  const p1 = await demo();
  expect(p1.paused).toBe(true);
  await page.waitForTimeout(400);
  expect((await demo()).t).toBeCloseTo(p1.t, 1);

  await page.click('#av-rate');
  expect(await page.evaluate(() => (window as any).__avDemo.audio.playbackRate)).toBe(1.25);
  await page.click('#av-play'); // continúa
  await page.waitForFunction((t) => (window as any).__avDemo.audio.currentTime > t + 0.3, p1.t, {
    timeout: 10000,
  });
});

test('si el audio no carga, la demo lo indica y cae a web-speech', async ({ page }) => {
  await page.addInitScript(() => {
    (window as any).__spoken = [];
    const synth = {
      speak: (u: { text: string }) => (window as any).__spoken.push(u.text),
      cancel: () => undefined,
      pause: () => undefined,
      resume: () => undefined,
    };
    Object.defineProperty(window, 'speechSynthesis', { value: synth, configurable: true });
    (window as any).SpeechSynthesisUtterance = function (this: any, text: string) {
      this.text = text;
    };
  });
  await page.route('**/audio/*.ogg', (r) => r.abort());
  await page.goto(url);
  await page.click('#av-play');
  await expect(page.locator('#av-engine')).toHaveText('web-speech', { timeout: 10000 });
  await expect(page.locator('#av-notice')).toBeVisible();
  await expect(page.locator('#av-notice')).toContainText('web-speech');
  await page.waitForFunction(() => (window as any).__spoken.length > 0);
});

test('la landing enlaza la versión publicada y presenta las novedades de la 0.2.0', async ({
  page,
}) => {
  await page.goto(url);
  const cdnSource = 'src="https://cdn.jsdelivr.net/npm/article-voice@0.2.0/dist/index.js"';
  const npmRelease = 'https://www.npmjs.com/package/article-voice/v/0.2.0';
  const readme = readFileSync(resolve(root, 'README.md'), 'utf8');
  expect(readme).toContain(cdnSource);
  expect(readme).not.toContain('pendiente de publicación en npm');
  await expect(page.locator('#snippet-code')).toContainText(cdnSource);
  const hero = page.locator('.hero');
  await expect(hero.getByRole('link', { name: 'npm 0.2.0', exact: true })).toHaveAttribute(
    'href',
    npmRelease,
  );
  await expect(page.getByRole('heading', { name: 'Empieza en 1 minuto' })).toBeVisible();
  const release = page.locator('#incluye');
  await expect(release.getByRole('heading', { name: 'Qué trae la 0.2.0' })).toBeVisible();
  await expect(release).toContainText('La versión 0.2.0 ya está disponible en npm.');
  await expect(release.getByRole('link', { name: 'versión 0.2.0' })).toHaveAttribute(
    'href',
    npmRelease,
  );
  await expect(page.locator('main')).not.toContainText('pendiente de publicación en npm');
  await expect(release.getByText('GET /v1/audio/voices', { exact: true })).toBeVisible();
  await expect(release.getByRole('heading', { name: 'Voces locales mejoradas' })).toBeVisible();
  await expect(release).toContainText('del idioma del artículo');
  const webSpeech = page.getByRole('row').filter({ hasText: 'web-speech' });
  await expect(webSpeech).toContainText('Voces locales del navegador o del sistema');
  await expect(webSpeech).toContainText('El dispositivo del visitante');
});

test('el módulo del snippet está disponible en el CDN antes del despliegue', async ({
  page,
  request,
}) => {
  test.skip(process.env.LANDING_CHECK_CDN !== '1', 'Se comprueba en el workflow de Pages');
  test.setTimeout(150_000);
  await page.goto(url);
  const snippet = await page.locator('#snippet-code').innerText();
  const cdnUrl = snippet.match(/src="([^"]+)"/)?.[1];
  expect(cdnUrl, 'El snippet debe incluir la URL del módulo').toBeDefined();
  await expect
    .poll(
      async () => {
        const response = await request.get(cdnUrl!, { timeout: 5000 });
        try {
          return response.status();
        } finally {
          await response.dispose();
        }
      },
      {
        message: `El módulo debe estar publicado en ${cdnUrl}`,
        timeout: 120_000,
        intervals: [5000],
      },
    )
    .toBe(200);
});

for (const width of [320, 360, 390, 768, 1280]) {
  test.describe(`viewport de ${width} px`, () => {
    const mobile = width <= 768;
    test.use({ viewport: { width, height: 844 }, isMobile: mobile, hasTouch: mobile });

    test('sin desbordamiento horizontal ni zoom automático', async ({ page }, testInfo) => {
      await page.goto(url);
      await page.getByRole('heading', { name: 'Empieza en 1 minuto' }).waitFor();
      await page.evaluate(() => document.fonts.ready.then(() => undefined));
      await page.screenshot({ path: testInfo.outputPath(`landing-${width}.png`), fullPage: true });

      const layout = await page.evaluate(() => ({
        client: document.documentElement.clientWidth,
        scroll: document.documentElement.scrollWidth,
        body: document.body.scrollWidth,
        scale: window.visualViewport?.scale,
        text: Number.parseFloat(getComputedStyle(document.body).fontSize),
      }));
      expect(layout).toMatchObject({ client: width, scroll: width, body: width, scale: 1 });
      expect(layout.text).toBeGreaterThanOrEqual(16);
      await expect(page.locator('.engines tbody tr').first()).toHaveCSS(
        'display',
        mobile ? 'grid' : 'table-row',
      );
      await expect(page.locator('.cell-label').first()).toHaveCSS(
        'display',
        mobile ? 'block' : 'none',
      );
      if (mobile && width <= 390) {
        const snippet = page.locator('#snippet-code');
        await expect(snippet).toHaveCSS('overflow-x', 'auto');
        expect(await snippet.evaluate((pre) => pre.scrollWidth)).toBeGreaterThan(
          await snippet.evaluate((pre) => pre.clientWidth),
        );
      }
      await page.getByRole('button', { name: 'Confirmar descarga' }).click();
      const targets = await page.locator('button:visible, .btn:visible').evaluateAll((buttons) =>
        buttons.map((button) => {
          const { width, height } = button.getBoundingClientRect();
          return {
            name: button.getAttribute('aria-label') || button.textContent?.trim(),
            width,
            height,
          };
        }),
      );
      expect(targets.filter(({ width, height }) => width < 44 || height < 44)).toEqual([]);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    });
  });
}

test('los ejemplos tienen enlaces y se pueden recorrer con el teclado', async ({ page }) => {
  await page.goto(url);
  const html = page.getByRole('tab', { name: 'HTML' });
  await expect(page.getByRole('tabpanel', { name: 'HTML' }).getByRole('link')).toHaveAttribute(
    'href',
    /\/examples\/html$/,
  );
  await html.focus();
  await page.keyboard.press('ArrowRight');
  await expect(page.getByRole('tab', { name: 'Astro' })).toBeFocused();
  await expect(page.getByRole('tabpanel', { name: 'Astro' }).getByRole('link')).toHaveAttribute(
    'href',
    /\/examples\/astro$/,
  );
  await page.keyboard.press('End');
  await expect(page.getByRole('tab', { name: 'React' })).toBeFocused();
  await expect(page.getByRole('tabpanel', { name: 'React' }).getByRole('link')).toHaveAttribute(
    'href',
    /\/examples\/react$/,
  );
});

test('contraste WCAG AA, foco visible y movimiento reducido', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(url);
  const brand = page.getByRole('link', { name: 'article-voice, inicio' });
  await page.keyboard.press('Tab');
  await expect(brand).toBeFocused();
  await expect(brand).toHaveCSS('outline-style', 'solid');
  await expect(page.locator('html')).toHaveCSS('scroll-behavior', 'auto');
  await expect(page.locator('.av-play')).toHaveCSS('transition-duration', '0s');
  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze();
  expect(violations).toEqual([]);
});
