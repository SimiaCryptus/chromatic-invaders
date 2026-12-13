import { test, expect } from '@playwright/test';
import {
  demoClick,
  driveOrbitalBurst,
  installDemoCursor,
  setDemoGuard,
  setupEpisode,
  showIntroSplash,
  showOutroSplash,
  type EpisodeContext,
} from '../fixtures/demoHarness';

const NARRATION = {
  intro:
    'Press V or click the View button at any moment to drop onto the planet surface in First-Person Rotating-Sky View.',
  rotate:
    'As you orbit around the planet, the entire starfield, meridian sky grid, approaching invader shells, and gravitational lensing rings rotate smoothly overhead.',
  radar:
    'A compact 360-degree polar mini-radar in the lower right keeps track of rear-hemisphere threats so you are never blindsided.',
  classic:
    'Want pure retro nostalgia? Switch to Classic Arcade mode for a flat horizontal formation with the same live colors, audio, and deflectors.',
  closing:
    'Whether you command from orbit, defend beneath the rotating sky, or play Classic mode, the simulation stays seamlessly unified.',
} as const;

let ep: EpisodeContext | undefined;
let rawVideoPath: string | undefined;
let passed = false;

test.beforeAll(async () => {
  ep = await setupEpisode({
    slug: '03-first-person-sky',
    title: 'Episode 3 — 1st-Person Rotating-Sky View & Classic Mode',
    narrationLines: Object.values(NARRATION),
  });
});

test.beforeEach(({}, testInfo) => {
  ep?.demo.startSection(testInfo.title);
});

test.afterEach(async ({ page }, testInfo) => {
  const video = page.video();
  if (video) rawVideoPath = await video.path();
  passed = testInfo.status === 'passed';
  ep?.demo.endSection(passed ? 'passed' : 'failed', testInfo.duration);
});

test.afterAll(async () => {
  await ep?.stopAll(passed, rawVideoPath);
});

test('Episode 3: Seamless Orbital to 1st-Person Rotating Sky and Classic Arcade mode', async ({
  page,
}) => {
  if (!ep) throw new Error('Episode context not initialized');
  const { demo, narrator, appUrl } = ep;
  const paced = narrator.enabled;

  narrator.start();
  await installDemoCursor(page, paced);

  await showIntroSplash(page, narrator, {
    badge: 'Episode 3',
    title: '1st-Person Rotating-Sky View',
    subtitle: 'Watch the night sky, invaders, and gravity lenses rotate overhead as you orbit.',
    commands: ['Toggle View (V)', 'Rotating Sky Dome', '360° Mini-Radar', 'Classic Arcade Mode'],
  });

  await page.goto(`${appUrl}?level=6&aimGuide=1`);
  await demoClick(page, page.locator('#btn-primary'), paced, 350);
  await expect(page.locator('#hud-level')).toContainText('Zenith Watch');
  await setDemoGuard(page, true);

  await narrator.speakDuring(page, NARRATION.intro, async () => {
    await demoClick(page, page.locator('#btn-view'), paced, 400);
    await expect(page.locator('#pill-view')).toHaveText('1ST-PERSON SKY');
    await expect(page).toHaveURL(/view=fpv/);
  });

  await narrator.speakDuring(page, NARRATION.rotate, async () => {
    await driveOrbitalBurst(page, { key: 'KeyD', brake: false, fire: true, durationMs: 1800, paced });
  });
  await demo.capture(
    page,
    'fpv-rotating-sky',
    '1st-Person View: rotating meridian sky dome, horizon banking, and descending invaders.'
  );

  await narrator.speakDuring(page, NARRATION.radar, async () => {
    await driveOrbitalBurst(page, { key: 'KeyA', brake: false, fire: true, durationMs: 1400, paced });
  });
  await demo.capture(
    page,
    'fpv-radar-action',
    '1st-Person View with 360-degree polar mini-radar and glowing gravity pod overhead.'
  );

  await narrator.speakDuring(page, NARRATION.classic, async () => {
    await page.evaluate(() => {
      (window as unknown as { __CHROMATIC_INVADERS__: { setMode: (m: string) => void } })
        .__CHROMATIC_INVADERS__.setMode('classic');
    });
    await expect(page.locator('#hud-mode-badge')).toHaveText('CLASSIC');
    await driveOrbitalBurst(page, { key: 'KeyD', brake: false, fire: true, durationMs: 1200, paced });
  });
  await demo.capture(
    page,
    'classic-arcade-mode',
    'Classic Arcade mode with flat horizontal invader march and Chromatic styling.'
  );

  await narrator.say(page, NARRATION.closing);
  await showOutroSplash(page, narrator);
});
