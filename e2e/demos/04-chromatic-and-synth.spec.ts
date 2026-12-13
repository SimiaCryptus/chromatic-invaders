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
    'Like every title in the Chromatic family, Chromatic Invaders pairs eleven OKLab ThemeCAD palettes with a live procedural Tartlet synthesizer.',
  spectrum:
    'Open Spectrum in the top bar to jump between palettes such as Amber CRT, Rosewood, or Hardcore Mode, or lock a favorite theme to disable live drift.',
  synth:
    'Click Synth to open the live Tartlet player and watch the accelerating four-note heartbeat bassline, sky pad, and gravity hum respond in real time.',
  help:
    'Press question mark anytime for the quick-reference controls modal, and share your exact mode, view, and starting wave right from the page URL.',
  closing:
    'Open Chromatic Invaders in any browser — no installs, no accounts, just orbit, curve, and defend.',
} as const;

let ep: EpisodeContext | undefined;
let rawVideoPath: string | undefined;
let passed = false;

test.beforeAll(async () => {
  ep = await setupEpisode({
    slug: '04-chromatic-and-synth',
    title: 'Episode 4 — Live Chromatic Spectrum & Adaptive Synth',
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

test('Episode 4: Spectrum palette switching, Lock Theme, live Tartlet Synth drawer, and Help', async ({
  page,
}) => {
  if (!ep) throw new Error('Episode context not initialized');
  const { demo, narrator, appUrl } = ep;
  const paced = narrator.enabled;

  narrator.start();
  await installDemoCursor(page, paced);

  await showIntroSplash(page, narrator, {
    badge: 'Episode 4',
    title: 'Chromatic Spectrum & Adaptive Synth',
    subtitle: 'Explore 11 OKLab ThemeCAD palettes, Lock Theme, and live Tartlet procedural music.',
    commands: ['Spectrum Palettes', 'Lock Theme', 'Live Tartlet Synth', 'Help & URL Sync'],
  });

  await page.goto(`${appUrl}?level=5`);
  await demoClick(page, page.locator('#btn-primary'), paced, 350);
  await setDemoGuard(page, true);
  await driveOrbitalBurst(page, { key: 'KeyD', brake: false, fire: true, durationMs: 900, paced });

  await narrator.say(page, NARRATION.intro);

  await narrator.speakDuring(page, NARRATION.spectrum, async () => {
    await demoClick(page, page.locator('.theme-dropdown > summary'), paced, 350);
    const amberBtn = page.locator('.theme-option', { hasText: 'Amber CRT' });
    if (await amberBtn.count()) {
      await demoClick(page, amberBtn.first(), paced, 350);
    }
    await demoClick(page, page.locator('#toggle-lock-theme'), paced, 300);
    await expect(page).toHaveURL(/lockTheme=1/);
  });
  await demo.capture(
    page,
    'spectrum-amber-crt',
    'Spectrum dropdown with Amber CRT palette selected and Lock Theme enabled.'
  );
  await demoClick(page, page.locator('.theme-dropdown > summary'), paced, 250);

  await narrator.speakDuring(page, NARRATION.synth, async () => {
    await demoClick(page, page.locator('#btn-audio-drawer'), paced, 350);
    await expect(page.locator('#audio-drawer')).toBeVisible();
    if (paced) await page.waitForTimeout(1000);
  });
  await demo.capture(page, 'live-tartlet-synth', 'Live Tartlet procedural soundtrack drawer.');
  await demoClick(page, page.locator('#btn-close-audio'), paced, 250);

  await narrator.speakDuring(page, NARRATION.help, async () => {
    await demoClick(page, page.locator('#btn-help'), paced, 350);
    await expect(page.locator('#help-modal')).toBeVisible();
    if (paced) await page.waitForTimeout(900);
  });
  await demo.capture(page, 'help-modal', 'Controls and orbital tactics reference modal.');
  await demoClick(page, page.locator('#btn-close-help'), paced, 250);

  await narrator.say(page, NARRATION.closing);
  await showOutroSplash(page, narrator);
});
