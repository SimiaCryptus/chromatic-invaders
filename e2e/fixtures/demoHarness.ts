import path from 'node:path';
import type { Page } from '@playwright/test';
import {
  createDemoHarness,
  demoClick,
  demoClickCanvas,
  demoClickPoint,
  demoDragCanvas,
  demoHoverPoint,
  demoPressKey,
  demoSelect,
  demoSetRange,
  demoType,
  installDemoCursor,
  type EpisodeContext,
} from '@cognotik/e2e-demo-kit';

export {
  demoClick,
  demoClickCanvas,
  demoClickPoint,
  demoDragCanvas,
  demoHoverPoint,
  demoPressKey,
  demoSelect,
  demoSetRange,
  demoType,
  installDemoCursor,
  type EpisodeContext,
};

const E2E_ROOT = path.resolve(import.meta.dirname, '..');
const REPO_ROOT = path.resolve(E2E_ROOT, '..');

export const harness = createDemoHarness({
  projectName: 'Chromatic Invaders',
  brandLabel: 'Chromatic Invaders',
  repoRoot: REPO_ROOT,
  repoUrl: 'https://games.cognotik.com/games/chromatic-invaders/',
  installCmd: 'python3 -m http.server 8766',
  tokensCssPath: path.join(REPO_ROOT, 'tokens.css'),
});

export const {
  DEMO_ROOT,
  SERIES_DIR,
  setupEpisode,
  defineEpisode,
  showIntroSplash,
  showOutroSplash,
  buildSeriesIndex,
} = harness;

/**
 * Keeps the player alive during narrated demo recordings so enemy bolts never
 * interrupt a scripted walkthrough with an accidental Game Over.
 */
export async function setDemoGuard(page: Page, enabled: boolean): Promise<void> {
  await page.evaluate((on) => {
    const win = window as unknown as {
      __CHROMATIC_INVADERS__?: { state: { lives: number; invulnerableTimer: number } };
      __demoGuardInterval?: number;
    };
    if (win.__demoGuardInterval) {
      clearInterval(win.__demoGuardInterval);
      win.__demoGuardInterval = undefined;
    }
    if (!on) return;
    win.__demoGuardInterval = window.setInterval(() => {
      const st = win.__CHROMATIC_INVADERS__?.state as
        | {
            lives: number;
            invulnerableTimer: number;
            formation?: { invaders: Array<{ alive: boolean; r: number }> };
          }
        | undefined;
      if (!st) return;
      if (st.lives < 3) st.lives = 3;
      st.invulnerableTimer = Math.max(st.invulnerableTimer, 0.4);
      if (st.formation?.invaders) {
        for (const inv of st.formation.invaders) {
          if (inv.alive && inv.r > 0 && inv.r < 175) {
            inv.r = 215;
          }
        }
      }
    }, 200);
  }, enabled);
}

/**
 * Step the game simulation deterministically or drive live keyboard strafing/firing
 * for crisp, action-packed narrated gameplay demonstrations.
 */
export async function driveOrbitalBurst(
  page: Page,
  {
    key = 'KeyD',
    brake = false,
    fire = true,
    durationMs = 1200,
    paced = true,
  }: { key?: string; brake?: boolean; fire?: boolean; durationMs?: number; paced?: boolean } = {}
): Promise<void> {
  if (!paced) {
    await page.evaluate(
      ({ dir, isBraking, shouldFire }) => {
        const win = window as unknown as {
          __CHROMATIC_INVADERS__?: {
            state: {
              update: (dt: number, input: Record<string, unknown>) => void;
            };
          };
        };
        const st = win.__CHROMATIC_INVADERS__?.state;
        if (!st) return;
        for (let i = 0; i < 45; i++) {
          st.update(1 / 60, { moveDir: dir, braking: isBraking, fire: shouldFire });
        }
      },
      {
        dir: key === 'KeyA' ? -1 : key === 'KeyD' ? 1 : 0,
        isBraking: brake,
        shouldFire: fire,
      }
    );
    return;
  }

  if (key) await page.keyboard.down(key);
  if (brake) await page.keyboard.down('ShiftLeft');
  if (fire) await page.keyboard.down('Space');
  await page.waitForTimeout(durationMs);
  if (fire) await page.keyboard.up('Space');
  if (brake) await page.keyboard.up('ShiftLeft');
  if (key) await page.keyboard.up(key);
}
