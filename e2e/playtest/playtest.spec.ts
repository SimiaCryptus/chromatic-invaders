import path from "node:path";
import { expect, test, type Page } from "@playwright/test";
import {
  DEFAULT_CALIBRATION_TIERS,
  DemoNarrator,
  DemoReport,
  DemoTimeline,
  SKILL_PROFILES,
  buildPlaytestConfigUrl,
  createSeededRng,
  createStagnationWatchdog,
  getDifficultyMeta,
  installDemoCursor,
  startStaticServer,
  summarizePlaytestTrials,
  writePlaytestArtifacts,
  type PlaytestConfigSnapshot,
  type PlaytestLiveMetrics,
  type PlaytestTrialRecord,
  type SkillProfileName,
  type TrialOutcome,
} from "@cognotik/e2e-demo-kit";
import { DEMO_ROOT, harness, showIntroSplash, showOutroSplash } from "../fixtures/demoHarness.ts";

const PLAYTEST_DIR = path.join(DEMO_ROOT, "playtest");
const TRIALS_PER_TIER = Math.max(
  1,
  Number.parseInt(process.env.PLAYTEST_TRIALS ?? "3", 10) || 3,
);
const TIERS = (process.env.PLAYTEST_TIERS ?? DEFAULT_CALIBRATION_TIERS.join(","))
  .split(",")
  .map((s) => s.trim())
  .filter(Boolean);
const MAX_TRIAL_MS = Math.max(
  6_000,
  Number.parseInt(process.env.PLAYTEST_MAX_TRIAL_MS ?? "14000", 10) || 14_000,
);

const NARRATION = {
  intro:
    "Welcome to the Chromatic Invaders difficulty calibration report. A fair Playwright bot defends the planet using real keyboard strafing and firing, reaction latency, and angular jitter.",
  grade3:
    "At Grade 3, five lives, a starting shield, slower invader march, and full curved aim preview give an average player strong orbital control.",
  normal:
    "At Grade 10 Normal, three lives, full tangential shot physics, and standard invader tempo form the arcade baseline.",
  insane:
    "At Insane difficulty, a single life, rapid enemy volleys, and fast descent punish any missed dodge.",
  outro:
    "All trial statistics, difficulty curves, and clickable configuration links are captured in the companion HTML report.",
} as const;

interface InvadersVisibleState {
  mode: string;
  view: string;
  ship: { theta: number; omega: number; x: number; y: number; shieldActive: boolean };
  invaders: Array<{ theta: number; r: number; x: number; y: number; type: string }>;
  enemyBolts: Array<{ theta: number; r: number; x: number; y: number; vx: number; vy: number }>;
  drops: Array<{ x: number; y: number }>;
}

function shortestAngleDiff(from: number, to: number): number {
  let d = (to - from) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}

/**
 * Fair human-like Chromatic Invaders player:
 * - Reads ONLY visible ship, invader, and enemy bolt coordinates via window.__cognotikPlaytest.
 * - Buffers state by SKILL_PROFILES[skill].reactionMs so it reacts with human latency.
 * - Adds deterministic angular aim jitter scaled by SKILL_PROFILES[skill].jitter.
 * - Controls orbital movement and firing strictly via real Playwright keyboard KeyA / KeyD / Space.
 */
async function runInvadersTrial(
  page: Page,
  appUrl: string,
  difficultyId: string,
  seed: string,
  skill: SkillProfileName,
  options?: { maxMs?: number; captureMid?: (label: string) => Promise<void> },
): Promise<PlaytestTrialRecord> {
  const profile = SKILL_PROFILES[skill];
  const rng = createSeededRng(`${difficultyId}:${seed}:${skill}`);
  const maxMs = options?.maxMs ?? MAX_TRIAL_MS;
  const queryUrl = buildPlaytestConfigUrl(appUrl, {
    difficultyId,
    seed,
    extraParams: { mode: "planetary", level: 1 },
  });

  await page.goto(queryUrl, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => Boolean((window as any).__cognotikPlaytest), { timeout: 20_000 });

  const startBtn = page.locator("#btn-primary");
  if (await startBtn.isVisible().catch(() => false)) {
    await startBtn.click().catch(() => {});
  } else {
    await page.keyboard.press("Space");
  }
  await page.waitForTimeout(160);

  const watchdog = createStagnationWatchdog({
    maxStagnantMs: 8_000,
    maxTotalMs: maxMs,
  });

  const history: Array<{ at: number; state: InvadersVisibleState }> = [];
  let outcome: TrialOutcome = "timeout";
  let capturedMid = false;
  let heldDir: "left" | "right" | null = null;
  let holdingFire = false;

  try {
    while (true) {
      const snap = await page.evaluate(() => {
        const pt = (window as any).__cognotikPlaytest;
        if (!pt) return null;
        return {
          phase: pt.getPhase() as string,
          metrics: pt.getMetrics() as PlaytestLiveMetrics,
          visible: pt.getVisibleState() as InvadersVisibleState,
        };
      });
      if (!snap) break;

      if (snap.phase === "won") {
        outcome = "won";
        break;
      }
      if (snap.phase === "lost") {
        outcome = "lost";
        break;
      }

      const now = Date.now();
      history.push({ at: now, state: snap.visible });
      while (history.length > 24 && now - history[0].at > profile.reactionMs + 400) {
        history.shift();
      }

      let perceived = history[0].state;
      for (let i = history.length - 1; i >= 0; i -= 1) {
        if (now - history[i].at >= profile.reactionMs) {
          perceived = history[i].state;
          break;
        }
      }

      let desiredDir: "left" | "right" | null = null;
      // Check for nearby incoming enemy bolts to dodge
      const threat = perceived.enemyBolts.find(
        (b) => b.r < 210 && Math.abs(shortestAngleDiff(perceived.ship.theta, b.theta)) < 0.24,
      );
      if (threat) {
        const diff = shortestAngleDiff(perceived.ship.theta, threat.theta);
        desiredDir = diff >= 0 ? "left" : "right";
      } else if (perceived.invaders.length > 0) {
        // Track nearest-angle / lowest-radius invader with human angular jitter
        let best = perceived.invaders[0];
        let bestScore = Infinity;
        for (const inv of perceived.invaders) {
          const ad = Math.abs(shortestAngleDiff(perceived.ship.theta, inv.theta));
          const s = ad * 220 + inv.r * 0.4;
          if (s < bestScore) {
            bestScore = s;
            best = inv;
          }
        }
        const jitterRad = (rng() - 0.5) * 2 * 0.35 * profile.jitter;
        const diff = shortestAngleDiff(perceived.ship.theta, best.theta + jitterRad);
        if (diff > 0.08) desiredDir = "right";
        else if (diff < -0.08) desiredDir = "left";
      }

      if (desiredDir !== heldDir) {
        if (heldDir === "left") await page.keyboard.up("KeyA");
        if (heldDir === "right") await page.keyboard.up("KeyD");
        if (desiredDir === "left") await page.keyboard.down("KeyA");
        if (desiredDir === "right") await page.keyboard.down("KeyD");
        heldDir = desiredDir;
      }

      if (!holdingFire) {
        await page.keyboard.down("Space");
        holdingFire = true;
      }

      if (!capturedMid && options?.captureMid && watchdog.elapsedMs() >= Math.min(3000, maxMs * 0.45)) {
        capturedMid = true;
        await options.captureMid(`${difficultyId} (${seed})`);
      }

      const fp = `${snap.metrics.score}:${snap.metrics.lives}:${snap.visible.invaders.length}:${Math.round(snap.visible.ship.theta * 10)}`;
      const status = watchdog.tick(fp);
      if (status !== "ok") {
        outcome = status;
        break;
      }

      await page.waitForTimeout(55);
    }
  } finally {
    if (heldDir === "left") await page.keyboard.up("KeyA").catch(() => {});
    if (heldDir === "right") await page.keyboard.up("KeyD").catch(() => {});
    if (holdingFire) await page.keyboard.up("Space").catch(() => {});
  }

  const finalSnap = await page.evaluate(() => {
    const pt = (window as any).__cognotikPlaytest;
    return {
      cfg: pt.getConfig() as PlaytestConfigSnapshot,
      metrics: pt.getMetrics() as PlaytestLiveMetrics,
    };
  });

  return {
    gameId: "chromatic-invaders",
    difficultyId,
    difficultyRank: getDifficultyMeta(difficultyId).rank,
    levelOrMode: finalSnap.cfg.levelOrMode ?? "planetary-W1",
    seed,
    skillProfile: skill,
    outcome,
    score: finalSnap.metrics.score,
    elapsedMs: Math.max(finalSnap.metrics.elapsedMs, watchdog.elapsedMs()),
    moves: finalSnap.metrics.moves ?? 0,
    progress: finalSnap.metrics.progress ?? 0,
    mistakes: finalSnap.metrics.mistakes ?? 0,
    configUrl: buildPlaytestConfigUrl("../../index.html", {
      difficultyId,
      seed,
    }),
    params: finalSnap.cfg.params,
    custom: finalSnap.metrics.custom,
    timestamp: new Date().toISOString(),
  };
}

test.describe("Chromatic Invaders — Fair Playtest & Difficulty Calibration", () => {
  test("runs multi-seed difficulty benchmark and builds narrated HTML analysis report", async ({
    page,
  }) => {
    test.setTimeout(300_000);
    const server = await (harness.config.startServer
      ? harness.config.startServer()
      : startStaticServer({
          rootDir: harness.config.repoRoot,
          ...(harness.config.server ?? {}),
        }));

    const timeline = new DemoTimeline({
      slug: "playtest",
      title: "Chromatic Invaders — Difficulty Playtest & Calibration",
    });
    const report = new DemoReport({
      demoDir: PLAYTEST_DIR,
      demoRoot: DEMO_ROOT,
      slug: "playtest",
      title: "Chromatic Invaders — Difficulty Playtest & Calibration Report",
      projectName: "Chromatic Invaders",
      tokensCssPath: harness.config.tokensCssPath,
      timeline,
    });
    const narrator = new DemoNarrator({
      demoDir: PLAYTEST_DIR,
      ...(harness.config.narrator ?? {}),
    });

    report.init();
    await installDemoCursor(page);
    await narrator.prerender(Object.values(NARRATION));
    narrator.start();

    const trials: PlaytestTrialRecord[] = [];

    try {
      await showIntroSplash(page, narrator, {
        badge: "Playtest Analysis",
        title: "Chromatic Invaders",
        subtitle: "Fair Orbital Defender Bot · Empirical Difficulty Calibration",
        commands: ["playtest:bench", "playtest:report"],
      });

      report.startSection("Empirical Benchmark Sweep");
      report.logNarration(NARRATION.intro);

      const showcaseTiers = new Set(["grade-3", "grade-10", "insane"]);
      for (const tier of TIERS) {
        for (let i = 0; i < TRIALS_PER_TIER; i += 1) {
          const seed = `cal-${String(i + 1).padStart(2, "0")}`;
          const isShowcase = i === 0 && showcaseTiers.has(tier);
          const rec = await runInvadersTrial(page, server.url, tier, seed, "average", {
            captureMid: isShowcase
              ? async (label) => {
                  await report.capture(
                    page,
                    `mid-${tier}`,
                    `Live fair-bot orbital defense at ${label}.`,
                  );
                }
              : undefined,
          });
          trials.push(rec);
        }
      }
      report.endSection("passed");

      report.startSection("Difficulty Contrast Showcase");
      for (const [tier, line] of [
        ["grade-3", NARRATION.grade3],
        ["grade-10", NARRATION.normal],
        ["insane", NARRATION.insane],
      ] as const) {
        report.logNarration(line);
        await narrator.speakDuring(page, line, async () => {
          await runInvadersTrial(page, server.url, tier, "showcase-01", "average", {
            maxMs: narrator.enabled ? 7000 : 2500,
          });
        });
        await report.capture(
          page,
          `showcase-${tier}`,
          `End-of-clip state at ${getDifficultyMeta(tier).label}.`,
        );
      }
      report.endSection("passed");

      const summary = summarizePlaytestTrials(trials, {
        gameId: "chromatic-invaders",
        gameTitle: "Chromatic Invaders",
        archetype: "Real-Time Arcade / Physics",
        scoringMode: "endless-score",
        notes: [
          `Fair keyboard-driven orbital defender bot (average profile: ${SKILL_PROFILES.average.reactionMs}ms reaction latency, ${Math.round(SKILL_PROFILES.average.jitter * 100)}% angular aim jitter).`,
          `Tested ${TRIALS_PER_TIER} seeded trials across ${TIERS.length} difficulty tiers.`,
        ],
      });
      writePlaytestArtifacts(PLAYTEST_DIR, trials, summary);
      report.attachPlaytestSummary(summary);

      report.startSection("Calibration Summary");
      report.logNarration(NARRATION.outro);
      await narrator.say(page, NARRATION.outro);
      await showOutroSplash(page, narrator);
      report.endSection("passed");

      expect(trials.length).toBeGreaterThan(0);
    } finally {
      const video = page.video();
      await page.close().catch(() => {});
      const rawVideoPath = video ? await video.path().catch(() => undefined) : undefined;
      if (narrator.enabled && rawVideoPath) {
        const composed = narrator.composeVideo(rawVideoPath);
        if (composed) {
          report.setVideo(composed);
        }
      }
      report.write();
      await server.stop();
    }
  });
});
