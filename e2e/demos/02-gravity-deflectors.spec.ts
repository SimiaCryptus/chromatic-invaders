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
    'From Wave 3 onward, Grav-Weaver invaders deploy destroyable gravitational deflectors right into mid-orbit to bend your shots off target.',
  singularity:
    'Singularity Pods act as glowing gravity wells that pull passing bolts inward. Curve a shot around one into an invader for a double-point Gravity Slingshot bonus, or crack its core for a collapse shockwave.',
  antigrav:
    'Wave 4 introduces Antigrav Lenses — repulsive push fields that deflect straight shots away from Nova Core clusters.',
  prism:
    'In Wave 7, Prism Polarity, shattering a Prism Carrier flips every reactive Prism Well from pull to push while shifting the live color palette.',
  closing:
    'Every gravitational deflector is both a hazard and a tactical weapon waiting to be exploited or shattered.',
} as const;

let ep: EpisodeContext | undefined;
let rawVideoPath: string | undefined;
let passed = false;

test.beforeAll(async () => {
  ep = await setupEpisode({
    slug: '02-gravity-deflectors',
    title: 'Episode 2 — Gravitational Deflectors & Slingshots',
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

test('Episode 2: Singularity Pods, Antigrav Lenses, and Prism Polarity wells', async ({ page }) => {
  if (!ep) throw new Error('Episode context not initialized');
  const { demo, narrator, appUrl } = ep;
  const paced = narrator.enabled;

  narrator.start();
  await installDemoCursor(page, paced);

  await showIntroSplash(page, narrator, {
    badge: 'Episode 2',
    title: 'Gravitational Deflectors & Slingshots',
    subtitle: 'Shatter pull/push gravity pods or curve shots around them for 2x Slingshot kills.',
    commands: ['Singularity Pods (+)', 'Antigrav Lenses (-)', 'Prism Polarity Flip'],
  });

  await page.goto(`${appUrl}?level=3&aimGuide=1`);
  await demoClick(page, page.locator('#btn-primary'), paced, 350);
  await expect(page.locator('#hud-level')).toContainText('Gravity Wells');
  await setDemoGuard(page, true);

  await narrator.say(page, NARRATION.intro);

  await narrator.speakDuring(page, NARRATION.singularity, async () => {
    await driveOrbitalBurst(page, { key: 'KeyA', brake: false, fire: true, durationMs: 1800, paced });
  });
  await demo.capture(
    page,
    'wave-3-singularity',
    'Wave 3: Singularity Pods bending curved trajectories and laser trails.'
  );

  await narrator.speakDuring(page, NARRATION.antigrav, async () => {
    await page.evaluate(() => {
      (window as unknown as { __CHROMATIC_INVADERS__: { startLevel: (n: number) => void } })
        .__CHROMATIC_INVADERS__.startLevel(4);
    });
    await expect(page.locator('#hud-level')).toContainText('Repulsor Canopy');
    await driveOrbitalBurst(page, { key: 'KeyD', brake: false, fire: true, durationMs: 1600, paced });
  });
  await demo.capture(
    page,
    'wave-4-antigrav',
    'Wave 4: Repulsor Canopy with Antigrav Lenses shielding Nova Core clusters.'
  );

  await narrator.speakDuring(page, NARRATION.prism, async () => {
    await page.evaluate(() => {
      (window as unknown as { __CHROMATIC_INVADERS__: { startLevel: (n: number) => void } })
        .__CHROMATIC_INVADERS__.startLevel(7);
    });
    await expect(page.locator('#hud-level')).toContainText('Prism Polarity');
    await driveOrbitalBurst(page, { key: 'KeyA', brake: false, fire: true, durationMs: 1600, paced });
  });
  await demo.capture(
    page,
    'wave-7-prism-polarity',
    'Wave 7: Prism Polarity with reactive gravity wells that flip on Prism breaks.'
  );

  await narrator.say(page, NARRATION.closing);
  await showOutroSplash(page, narrator);
});
