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
    'Welcome to Chromatic Invaders — a planetary Space Invaders remix where you orbit a circular world while concentric invader shells close in from every angle.',
  launch:
    'Click Launch Defense to enter Wave 1, First Orbit. Five segmented orbital shield arcs guard your planet against descending fire.',
  curveballs:
    'As you sprint around the planet, your ship imparts tangential momentum to each bolt — creating sweeping orbital curveballs that bend across polar space.',
  anchor:
    'Hold Shift to engage the Anchor Brake, snapping your angular velocity to zero and tightening your aim cone for pinpoint outer-ring snipes.',
  pause:
    'Press P or click Pause at any time to inspect your wave status, switch modes, or resume right where you left off.',
  closing:
    'Mastering the rhythm between high-speed orbital strafing and anchored precision sets the foundation for the ten-stage campaign.',
} as const;

let ep: EpisodeContext | undefined;
let rawVideoPath: string | undefined;
let passed = false;

test.beforeAll(async () => {
  ep = await setupEpisode({
    slug: '01-first-orbit',
    title: 'Episode 1 — First Orbit & Orbital Curveballs',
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

test('Episode 1: Title screen, orbital curveballs, anchor brake sniping, and pause flow', async ({
  page,
}) => {
  if (!ep) throw new Error('Episode context not initialized');
  const { demo, narrator, appUrl } = ep;
  const paced = narrator.enabled;

  narrator.start();
  await installDemoCursor(page, paced);

  await showIntroSplash(page, narrator, {
    badge: 'Episode 1',
    title: 'First Orbit & Orbital Curveballs',
    subtitle: 'Defend a 360-degree planet with tangential shot physics and anchor braking.',
    commands: ['Launch Defense', 'Orbital Curveballs', 'Anchor Brake', 'Pause & Resume'],
  });

  await page.goto(appUrl);
  await expect(page.locator('#overlay-title')).toHaveText('Chromatic Invaders');
  await expect(page.locator('#game-canvas')).toBeVisible();

  await narrator.say(page, NARRATION.intro);
  await demo.capture(page, 'title-screen', 'Title overlay with live orbital planet and top HUD.');

  await narrator.speakDuring(page, NARRATION.launch, async () => {
    await demoClick(page, page.locator('#btn-primary'), paced, 400);
    await expect(page.locator('#overlay')).toBeHidden();
    await expect(page.locator('#hud-level')).toContainText('First Orbit');
    await setDemoGuard(page, true);
  });
  await demo.capture(page, 'wave-1-start', 'Wave 1: First Orbit with five planetary bunker arcs.');

  await narrator.speakDuring(page, NARRATION.curveballs, async () => {
    await driveOrbitalBurst(page, { key: 'KeyD', brake: false, fire: true, durationMs: 1600, paced });
  });
  await demo.capture(
    page,
    'orbital-curveballs',
    'High-speed orbital strafing curving laser bolts tangentially across the sky.'
  );

  await narrator.speakDuring(page, NARRATION.anchor, async () => {
    await driveOrbitalBurst(page, { key: '', brake: true, fire: true, durationMs: 1100, paced });
  });
  await demo.capture(page, 'anchor-snipe', 'Anchor Brake tightening the dispersion cone for pinpoint shots.');

  await narrator.speakDuring(page, NARRATION.pause, async () => {
    await demoClick(page, page.locator('#btn-pause'), paced, 350);
    await expect(page.locator('#overlay-kicker')).toHaveText('PAUSED');
    if (paced) await page.waitForTimeout(700);
  });
  await demo.capture(page, 'paused-overlay', 'Paused overlay with mode and camera view selectors.');

  await demoClick(page, page.locator('#btn-primary'), paced, 300);
  await expect(page.locator('#overlay')).toBeHidden();

  await narrator.say(page, NARRATION.closing);
  await showOutroSplash(page, narrator);
});
