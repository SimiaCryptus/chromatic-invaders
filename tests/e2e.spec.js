import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { test, expect } from '@playwright/test';

async function captureWebp(page, outPath, maxWidth = 1280, quality = 82) {
  mkdirSync(path.dirname(outPath), { recursive: true });
  const png = await page.screenshot();
  execFileSync(
    'ffmpeg',
    [
      '-y',
      '-hide_banner',
      '-loglevel',
      'error',
      '-f',
      'image2pipe',
      '-vcodec',
      'png',
      '-i',
      'pipe:0',
      '-vf',
      `scale='min(${maxWidth},iw)':-1:flags=lanczos`,
      '-c:v',
      'libwebp',
      '-quality',
      String(quality),
      '-frames:v',
      '1',
      outPath,
    ],
    { input: png, stdio: ['pipe', 'ignore', 'pipe'] },
  );
}

test.describe('Chromatic Invaders E2E', () => {
  test('boots cleanly, plays Orbital & 1st-Person Rotating Sky, and persists URL settings', async ({
    page,
  }) => {
    const errors = [];
    page.on('pageerror', (err) => {
      console.error('PAGEERROR:', err.message);
      errors.push(err.message);
    });
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        const txt = msg.text();
        if (txt.includes('404') || txt.includes('game-bar.js')) return;
        console.error('CONSOLE_ERROR:', txt);
        errors.push(txt);
      }
    });

    await page.goto('/');
    await expect(page.locator('#overlay-title')).toHaveText('Chromatic Invaders');

    // Start Planetary Defender mode
    await page.click('#btn-primary');
    await expect(page.locator('#overlay')).toBeHidden();

    // Orbit and fire to generate curved shots
    await page.keyboard.down('KeyD');
    await page.keyboard.down('Space');
    await page.waitForTimeout(450);
    await page.keyboard.up('KeyD');
    await page.keyboard.up('Space');

    // Capture Stage 1 Orbital Defense screenshot
    await captureWebp(page, 'demo/01-orbital-defense.webp');

    // Jump to Stage 3 (Gravity Wells) and fire curved shots past deflectors
    await page.evaluate(() => {
      window.__CHROMATIC_INVADERS__.startLevel(3);
    });
    await page.keyboard.down('KeyA');
    await page.keyboard.down('Space');
    await page.waitForTimeout(550);
    await page.keyboard.up('KeyA');
    await page.keyboard.up('Space');
    await captureWebp(page, 'demo/02-gravity-deflectors.webp');

    // Toggle 1st-Person Rotating-Sky View with V
    await page.keyboard.press('KeyV');
    await expect(page.locator('#pill-view')).toHaveText('1ST-PERSON SKY');
    await expect(page).toHaveURL(/view=fpv/);

    // Orbit in 1st-person view so sky rotates overhead
    await page.keyboard.down('KeyD');
    await page.keyboard.down('Space');
    await page.waitForTimeout(650);
    await page.keyboard.up('KeyD');
    await page.keyboard.up('Space');
    await captureWebp(page, 'demo/03-first-person-sky.webp');

    // Reload and confirm URL settings (?view=fpv&level=3) restored
    await page.reload();
    await expect(page.locator('#pill-view')).toHaveText('1ST-PERSON SKY');
    await expect(page.locator('#hud-level')).toContainText('3 · Gravity Wells');

    expect(errors, `Unexpected page/console errors: ${errors.join('; ')}`).toEqual([]);
  });
});
