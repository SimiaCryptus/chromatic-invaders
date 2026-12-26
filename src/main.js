import { GameLoop } from './engine/loop.js';
import { GameState, CLASSIC_WIDTH } from './game/state.js';
import { ChromaticGraph } from './color/chromaticGraph.js';
import { createThemeSync } from './color/themeSync.js';
import { AudioManager } from './audio/audioManager.js';
import { createAudioSync } from './audio/audioSync.js';
import { createDifficultySync } from './difficultySync.js';
import { createUrlSettings } from './urlSettings.js';
import { EffectsManager } from './render/effects.js';
import { Renderer } from './render/renderer.js';
import { themes } from '../themes.js';

const PALETTE_KEYS = [
  'canvas',
  'surface1',
  'surface2',
  'text',
  'textMuted',
  'border',
  'brand',
  'brandHover',
  'link',
  'accent',
  'onAccent',
  'paddle',
  'ball',
  'brick1',
  'brick2',
  'brick3',
  'brick4',
  'brick5',
  'brick6',
  'gravity',
  'portal',
  'danger',
  'warning',
  'success',
];

function sampleCssPalette(chromatic) {
  const out = {};
  for (const key of PALETTE_KEYS) {
    out[key] = chromatic.get(key);
  }
  return out;
}

const urlSettings = createUrlSettings({
  schema: {
    mode: {
      default: 'planetary',
      parse: (raw) => (raw === 'classic' ? 'classic' : 'planetary'),
    },
    view: {
      default: 'orbital',
      parse: (raw) => (raw === 'fpv' ? 'fpv' : 'orbital'),
    },
    level: {
      default: 1,
      parse: (raw) => {
        const n = Number.parseInt(raw, 10);
        return Number.isFinite(n) && n >= 1 ? Math.min(99, n) : 1;
      },
    },
    lockTheme: {
      default: false,
      parse: (raw) => raw === '1' || raw === 'true',
      serialize: (v) => (v ? '1' : null),
    },
    aimGuide: {
      default: false,
      parse: (raw) => raw === '1' || raw === 'true',
      serialize: (v) => (v ? '1' : null),
    },
  },
});

const initialUrl = urlSettings.read();

// DOM elements
const canvas = document.getElementById('game-canvas');
const hudLevel = document.getElementById('hud-level');
const hudModeBadge = document.getElementById('hud-mode-badge');
const hudDifficultyBadge = document.getElementById('hud-difficulty-badge');
const hudScore = document.getElementById('hud-score');
const hudHigh = document.getElementById('hud-high');
const hudCombo = document.getElementById('hud-combo');
const hudLives = document.getElementById('hud-lives');

const pillGravity = document.getElementById('pill-gravity');
const pillFormation = document.getElementById('pill-formation');
const pillView = document.getElementById('pill-view');
const pillSpectrum = document.getElementById('pill-spectrum');

const btnView = document.getElementById('btn-view');
const btnPause = document.getElementById('btn-pause');
const btnMute = document.getElementById('btn-mute');
const btnAudioDrawer = document.getElementById('btn-audio-drawer');
const btnCloseAudio = document.getElementById('btn-close-audio');
const audioDrawer = document.getElementById('audio-drawer');
const tartletPlayer = document.getElementById('tartlet-player');

const toggleLockTheme = document.getElementById('toggle-lock-theme');
const themeListEl = document.getElementById('theme-list');

const overlay = document.getElementById('overlay');
const overlayKicker = document.getElementById('overlay-kicker');
const overlayTitle = document.getElementById('overlay-title');
const overlayBody = document.getElementById('overlay-body');
const selectMode = document.getElementById('select-mode');
const selectView = document.getElementById('select-view');
const btnPrimary = document.getElementById('btn-primary');
const btnSecondary = document.getElementById('btn-secondary');

const btnHelp = document.getElementById('btn-help');
const helpModal = document.getElementById('help-modal');
const btnCloseHelp = document.getElementById('btn-close-help');

const touchLeft = document.getElementById('touch-left');
const touchRight = document.getElementById('touch-right');
const touchBrake = document.getElementById('touch-brake');
const touchFire = document.getElementById('touch-fire');

// Subsystems
const chromatic = new ChromaticGraph();
const effects = new EffectsManager();
const renderer = new Renderer(canvas, effects);
const audio = new AudioManager(tartletPlayer);

const reducedMotionQuery = window.matchMedia?.('(prefers-reduced-motion: reduce)');
let reducedMotion = Boolean(reducedMotionQuery?.matches);
renderer.setReducedMotion(reducedMotion);
if (reducedMotionQuery) {
  reducedMotionQuery.addEventListener?.('change', (ev) => {
    reducedMotion = ev.matches;
    renderer.setReducedMotion(reducedMotion);
  });
}

let stateRef = null;

const difficultySync = createDifficultySync({
  gameId: 'chromatic-invaders',
  onApply: (info) => {
    if (stateRef) {
      stateRef.setDifficulty(info.id);
      updateHud();
    }
  },
});

const state = new GameState({
  mode: initialUrl.mode,
  view: initialUrl.view,
  level: initialUrl.level,
  difficulty: difficultySync.get(),
  aimGuideOverride: initialUrl.aimGuide,
  onEvent: handleGameEvent,
});
stateRef = state;
chromatic.setBiome(state.levelConfig.biome || ['synthwave', 'hydroZone']);

if (initialUrl.lockTheme) {
  toggleLockTheme.checked = true;
  chromatic.setLocked(true);
}

selectMode.value = state.mode;
selectView.value = state.view;

const themeSync = createThemeSync({
  gameId: 'chromatic-invaders',
  themes,
  onApply: (themeId) => {
    chromatic.selectTheme(themeId);
    renderThemeMenu();
  },
});

const audioSync = createAudioSync({
  onApply: ({ muted, volume }) => {
    audio.setMuted(muted);
    if (typeof volume === 'number') audio.setVolume(volume);
    syncMuteButton();
  },
});

// Input state
const keys = new Set();
const touchState = { left: false, right: false, brake: false, fire: false };
let pointerActive = false;
let pointerFiring = false;
let pointerAngle = null;
let pointerClassicX = null;

function unlockAudioOnce() {
  audio.unlock();
}

function syncUrl() {
  urlSettings.write({
    mode: state.mode,
    view: state.view,
    level: state.levelNumber,
    lockTheme: chromatic.locked,
    aimGuide: state.aimGuideOverride,
  });
}

function syncMuteButton() {
  btnMute.textContent = audio.muted ? 'Sound: Off' : 'Sound: On';
  btnMute.setAttribute('aria-pressed', String(audio.muted));
}

function renderThemeMenu() {
  themeListEl.innerHTML = '';
  for (const node of chromatic.nodes.values()) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `theme-option${chromatic.activeVertex === node.id ? ' active' : ''}`;
    btn.textContent = node.label;
    btn.addEventListener('click', () => {
      chromatic.selectTheme(node.id);
      themeSync.select(node.id);
      renderThemeMenu();
    });
    themeListEl.appendChild(btn);
  }
}

function updateHud() {
  hudLevel.textContent = `${state.levelNumber} · ${state.levelConfig.name}`;
  hudModeBadge.textContent = state.mode === 'classic' ? 'CLASSIC' : 'PLANETARY';
  hudDifficultyBadge.textContent = state.difficulty.shortLabel;
  hudDifficultyBadge.hidden = state.difficulty.id === 'grade-10';

  hudScore.textContent = state.score.toLocaleString();
  hudHigh.textContent = state.highScore.toLocaleString();
  hudCombo.textContent = state.combo >= 2 ? `${state.combo}×` : '—';
  hudLives.textContent = '●'.repeat(Math.max(0, state.lives)) || '—';

  pillGravity.textContent = state.levelConfig.ruleTags?.gravity || 'CLEAR ORBIT';
  pillFormation.textContent = state.levelConfig.ruleTags?.formation || 'RADIAL MARCH';
  pillView.textContent =
    state.mode === 'classic'
      ? 'CLASSIC 2D'
      : state.view === 'fpv'
        ? '1ST-PERSON SKY'
        : 'ORBITAL VIEW';

  btnView.textContent = state.view === 'fpv' ? 'View: 1st-Person' : 'View: Orbital';
  btnView.disabled = state.mode === 'classic';
  btnPause.textContent = state.phase === 'paused' ? 'Resume' : 'Pause';
}

function syncOverlay() {
  if (state.phase === 'playing') {
    overlay.hidden = true;
    return;
  }
  overlay.hidden = false;
  selectMode.value = state.mode;
  selectView.value = state.view;

  if (state.phase === 'title') {
    overlayKicker.textContent = 'PLANETARY DEFENDER';
    overlayTitle.textContent = 'Chromatic Invaders';
    overlayBody.textContent =
      'Orbit your planet, curve shots with angular velocity, shatter invader-deployed gravitational deflectors, and press V for 1st-Person Rotating-Sky View.';
    btnPrimary.textContent = 'Launch Defense';
    btnSecondary.hidden = true;
  } else if (state.phase === 'paused') {
    overlayKicker.textContent = 'PAUSED';
    overlayTitle.textContent = `Wave ${state.levelNumber} · ${state.levelConfig.name}`;
    overlayBody.textContent = 'Adjust mode or camera view, or resume your orbital defense.';
    btnPrimary.textContent = 'Resume';
    btnSecondary.textContent = 'Restart';
    btnSecondary.hidden = false;
  } else if (state.phase === 'stage-clear') {
    overlayKicker.textContent = 'WAVE CLEARED';
    overlayTitle.textContent = `Wave ${state.levelNumber} Complete!`;
    overlayBody.textContent = `Score: ${state.score.toLocaleString()} · Preparing next orbital shell...`;
    btnPrimary.textContent = 'Next Wave';
    btnSecondary.hidden = true;
  } else if (state.phase === 'gameover') {
    overlayKicker.textContent = 'PLANET BREACHED';
    overlayTitle.textContent = 'Game Over';
    overlayBody.textContent = `Final Score: ${state.score.toLocaleString()} · Best: ${state.highScore.toLocaleString()} · Slingshots: ${state.stats.slingshotKills} · Deflectors Shattered: ${state.stats.deflectorsDestroyed}`;
    btnPrimary.textContent = 'Play Again';
    btnSecondary.hidden = true;
  }
}

function handleGameEvent(type, payload) {
  if (!stateRef) return;
  const pal = sampleCssPalette(chromatic);

  if (type === 'levelLoad') {
    chromatic.setBiome(payload.config.biome || ['synthwave', 'hydroZone']);
    effects.reset();
    syncUrl();
    updateHud();
    syncOverlay();
  } else if (type === 'viewChange') {
    syncUrl();
    updateHud();
  } else if (type === 'pauseChange') {
    updateHud();
    syncOverlay();
  } else if (type === 'gameStart') {
    syncUrl();
    updateHud();
    syncOverlay();
  } else if (type === 'playerFire') {
    audio.sfx.playLaser(payload);
  } else if (type === 'marchBeat') {
    audio.sfx.playMarchBeat(payload.beatIndex);
  } else if (type === 'slingshotBend') {
    audio.sfx.playSlingshot();
    effects.spawnBurst(payload.x, payload.y, pal.accent, 6, 80);
  } else if (type === 'invaderKilled') {
    const col = pal[payload.invader.token] || pal.brick1;
    effects.spawnBurst(payload.invader.x, payload.invader.y, col, 14, 155);
    audio.sfx.playInvaderPop({
      combo: payload.combo,
      isPrism: payload.invader.type === 'prism',
    });
    if (payload.combo >= 5 && payload.combo % 5 === 0) {
      chromatic.triggerComboSurge();
    }
  } else if (type === 'prismBreak') {
    chromatic.triggerPrismShift();
    effects.spawnRing(payload.invader.x, payload.invader.y, 96, pal.portal, 0.5);
  } else if (type === 'novaBlast') {
    chromatic.triggerNovaShift();
    audio.sfx.playNova();
    effects.spawnRing(payload.x, payload.y, payload.radius, pal.warning, 0.45);
    effects.triggerShake(6, 0.22);
  } else if (type === 'deflectorHit') {
    audio.sfx.playDeflectorHit();
    effects.spawnBurst(payload.x, payload.y, pal.gravity, 6, 90);
  } else if (type === 'deflectorDestroyed') {
    audio.sfx.playDeflectorShatter();
    effects.spawnBurst(payload.deflector.x, payload.deflector.y, pal.gravity, 22, 195);
    effects.triggerShake(7, 0.25);
  } else if (type === 'deflectorShockwave') {
    effects.spawnRing(payload.x, payload.y, payload.radius, pal.accent, 0.48);
  } else if (type === 'ufoSpawn') {
    audio.sfx.playUfo();
  } else if (type === 'ufoDestroyed') {
    audio.sfx.playStageClear();
    effects.spawnBurst(payload.x, payload.y, pal.accent, 24, 210);
  } else if (type === 'powerupPickup') {
    chromatic.triggerPowerupPulse();
    audio.sfx.playPowerup();
    effects.spawnRing(payload.x, payload.y, 44, pal.success, 0.35);
  } else if (type === 'shieldAbsorb') {
    audio.sfx.playShieldAbsorb();
    effects.spawnRing(payload.x, payload.y, 48, pal.success, 0.35);
  } else if (type === 'playerHit') {
    audio.sfx.playPlayerHit();
    effects.spawnBurst(payload.x, payload.y, pal.danger, 24, 200);
    effects.triggerShake(9, 0.3);
  } else if (type === 'score') {
    if (payload.label) {
      effects.spawnCallout(payload.x, payload.y - 12, payload.label, pal.accent);
    }
    updateHud();
  } else if (type === 'stageClear') {
    audio.sfx.playStageClear();
    updateHud();
    syncOverlay();
  } else if (type === 'gameOver') {
    audio.sfx.playPlayerHit();
    updateHud();
    syncOverlay();
  }
}

function buildInputSnapshot() {
  let moveDir = 0;
  if (keys.has('ArrowLeft') || keys.has('KeyA') || touchState.left) moveDir -= 1;
  if (keys.has('ArrowRight') || keys.has('KeyD') || touchState.right) moveDir += 1;

  const braking =
    keys.has('ShiftLeft') ||
    keys.has('ShiftRight') ||
    keys.has('KeyS') ||
    keys.has('ArrowDown') ||
    touchState.brake;

  const fire =
    keys.has('Space') ||
    keys.has('KeyW') ||
    keys.has('ArrowUp') ||
    keys.has('Enter') ||
    pointerFiring ||
    touchState.fire;

  return {
    moveDir,
    braking,
    fire,
    targetAngle: moveDir === 0 && pointerActive && state.view === 'orbital' ? pointerAngle : null,
    classicTargetX:
      moveDir === 0 && pointerActive && state.mode === 'classic' ? pointerClassicX : null,
  };
}

// Keyboard listeners
window.addEventListener('keydown', (ev) => {
  if (ev.target && ['INPUT', 'SELECT', 'TEXTAREA'].includes(ev.target.tagName)) return;

  if (ev.code === 'KeyV') {
    ev.preventDefault();
    if (state.mode === 'planetary') {
      state.toggleView();
      selectView.value = state.view;
    }
    return;
  }
  if (ev.code === 'KeyP' || ev.code === 'Escape') {
    ev.preventDefault();
    if (!helpModal.hidden) {
      helpModal.hidden = true;
      return;
    }
    state.togglePause();
    return;
  }
  if (ev.code === 'KeyM') {
    ev.preventDefault();
    const nextMuted = !audio.muted;
    audio.setMuted(nextMuted);
    audioSync.set({ muted: nextMuted });
    syncMuteButton();
    return;
  }
  if (ev.key === '?') {
    ev.preventDefault();
    helpModal.hidden = !helpModal.hidden;
    return;
  }

  if (['Space', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(ev.code)) {
    ev.preventDefault();
  }
  unlockAudioOnce();

  if (state.phase === 'title' && (ev.code === 'Space' || ev.code === 'Enter')) {
    state.startNewGame({ level: state.levelNumber, mode: selectMode.value });
    return;
  }

  keys.add(ev.code);
});

window.addEventListener('keyup', (ev) => {
  keys.delete(ev.code);
});

// Pointer controls on canvas
canvas.addEventListener('pointerdown', (ev) => {
  unlockAudioOnce();
  if (ev.button === 2) {
    touchState.brake = true;
    return;
  }
  pointerActive = true;
  pointerFiring = true;
  updatePointerCoords(ev);
});

canvas.addEventListener('pointermove', (ev) => {
  if (!pointerActive && ev.pointerType === 'mouse' && state.phase === 'playing') {
    pointerActive = true;
  }
  updatePointerCoords(ev);
});

window.addEventListener('pointerup', (ev) => {
  if (ev.button === 2) touchState.brake = false;
  pointerFiring = false;
});

canvas.addEventListener('contextmenu', (ev) => ev.preventDefault());

function updatePointerCoords(ev) {
  const rect = canvas.getBoundingClientRect();
  const x = ev.clientX - rect.left;
  const y = ev.clientY - rect.top;
  pointerAngle = Math.atan2(y - rect.height * 0.5, x - rect.width * 0.5);
  pointerClassicX = (x / Math.max(1, rect.width)) * CLASSIC_WIDTH;
}

// Touch buttons
function bindHold(el, prop) {
  if (!el) return;
  el.addEventListener('pointerdown', (ev) => {
    ev.preventDefault();
    unlockAudioOnce();
    touchState[prop] = true;
  });
  const release = () => {
    touchState[prop] = false;
  };
  el.addEventListener('pointerup', release);
  el.addEventListener('pointercancel', release);
  el.addEventListener('pointerleave', release);
}
bindHold(touchLeft, 'left');
bindHold(touchRight, 'right');
bindHold(touchBrake, 'brake');
bindHold(touchFire, 'fire');

// Toolbar & Overlay buttons
btnView.addEventListener('click', () => {
  unlockAudioOnce();
  if (state.mode === 'planetary') {
    state.toggleView();
    selectView.value = state.view;
  }
});

btnPause.addEventListener('click', () => {
  state.togglePause();
});

btnMute.addEventListener('click', () => {
  unlockAudioOnce();
  const nextMuted = !audio.muted;
  audio.setMuted(nextMuted);
  audioSync.setMuted(nextMuted);
  syncMuteButton();
});

btnAudioDrawer.addEventListener('click', () => {
  unlockAudioOnce();
  const open = audioDrawer.hidden;
  audioDrawer.hidden = !open;
  btnAudioDrawer.setAttribute('aria-expanded', String(open));
});

btnCloseAudio.addEventListener('click', () => {
  audioDrawer.hidden = true;
  btnAudioDrawer.setAttribute('aria-expanded', 'false');
});

toggleLockTheme.addEventListener('change', () => {
  chromatic.setLocked(toggleLockTheme.checked);
  syncUrl();
});

btnHelp.addEventListener('click', () => {
  helpModal.hidden = !helpModal.hidden;
});
btnCloseHelp.addEventListener('click', () => {
  helpModal.hidden = true;
});
helpModal.addEventListener('click', (ev) => {
  if (ev.target === helpModal) helpModal.hidden = true;
});

selectMode.addEventListener('change', () => {
  state.mode = selectMode.value === 'classic' ? 'classic' : 'planetary';
  state.loadLevel(state.levelNumber, { keepPhase: true });
  syncUrl();
  updateHud();
});

selectView.addEventListener('change', () => {
  state.setView(selectView.value);
});

btnPrimary.addEventListener('click', () => {
  unlockAudioOnce();
  if (state.phase === 'paused') {
    state.togglePause();
  } else if (state.phase === 'stage-clear') {
    state.loadLevel(state.levelNumber + 1);
  } else {
    state.startNewGame({
      level: state.phase === 'gameover' ? 1 : state.levelNumber,
      mode: selectMode.value,
    });
  }
});

btnSecondary.addEventListener('click', () => {
  unlockAudioOnce();
  state.startNewGame({ level: 1, mode: selectMode.value });
});

// Resize handling
const ro = new ResizeObserver(() => renderer.resize());
ro.observe(canvas.parentElement);
renderer.resize();

// Main fixed-timestep loop
const loop = new GameLoop({
  fixedDt: 1 / 120,
  onUpdate: (dt) => {
    const input = buildInputSnapshot();
    state.update(dt, input);
    effects.update(dt);

    const danger = state.formation.getDangerProximity();
    chromatic.update(dt, {
      combo: state.combo,
      danger,
      reducedMotion,
    });
    audio.update(dt, state);
  },
  onRender: () => {
    const pal = sampleCssPalette(chromatic);
    pillSpectrum.textContent = chromatic.getStatusLabel();
    renderer.render(state, pal);
  },
});

renderThemeMenu();
updateHud();
syncOverlay();
loop.start();

// Deterministic E2E & Demo inspection handle
window.__CHROMATIC_INVADERS__ = {
  state,
  chromatic,
  renderer,
  audio,
  startLevel: (n) => state.startNewGame({ level: n, mode: state.mode }),
  setView: (v) => state.setView(v),
  setMode: (m) => state.setMode(m),
};

// Standardized read-only playtest observation adapter (visible state only; no cheating)
window.__cognotikPlaytest = Object.freeze({
  version: 1,
  gameId: 'chromatic-invaders',
  getConfig() {
    const diffId = state.difficulty?.id || difficultySync.get();
    const params = new URLSearchParams();
    if (diffId && diffId !== 'grade-10') params.set('difficulty', diffId);
    if (state.mode && state.mode !== 'planetary') params.set('mode', state.mode);
    if (state.levelNumber && state.levelNumber !== 1)
      params.set('level', String(state.levelNumber));
    const seed = new URLSearchParams(window.location.search).get('seed');
    if (seed) params.set('seed', seed);
    const qs = params.toString();
    const cfg = state.difficulty || {};
    return {
      difficultyId: diffId,
      levelOrMode: `${state.mode}-W${state.levelNumber}`,
      seed: seed || undefined,
      params: {
        startingLives: cfg.startingLives,
        marchSpeedScale: cfg.marchSpeedScale,
        enemyFireRateScale: cfg.enemyFireRateScale,
        enemyBoltSpeedScale: cfg.enemyBoltSpeedScale,
        tangentialFactor: cfg.tangentialFactor,
        maxSpread: cfg.maxSpread,
        deflectorStrengthScale: cfg.deflectorStrengthScale,
        aimGuide: cfg.aimGuide,
      },
      shareUrl: qs ? `../../index.html?${qs}` : '../../index.html',
    };
  },
  getPhase() {
    if (state.phase === 'stage-clear') return 'won';
    if (state.phase === 'gameover') return 'lost';
    if (state.phase === 'paused') return 'paused';
    if (state.phase === 'title') return 'title';
    return 'playing';
  },
  getMetrics() {
    const allInvaders = state.formation?.invaders || [];
    const totalInvaders = allInvaders.length;
    const remaining = allInvaders.filter((i) => i.alive).length;
    const progress = totalInvaders > 0 ? (totalInvaders - remaining) / totalInvaders : 0;
    const startLives = state.difficulty?.startingLives ?? 3;
    return {
      score: state.score,
      elapsedMs: Math.round((state.time || 0) * 1000),
      lives: state.lives,
      moves: state.stats?.shotsFired ?? 0,
      progress: Math.max(0, Math.min(1, progress)),
      mistakes: Math.max(0, startLives - state.lives),
      custom: {
        level: state.levelNumber,
        invadersRemaining: remaining,
        combo: state.combo,
        shieldActive: Boolean(state.ship?.shieldActive),
      },
    };
  },
  getVisibleState() {
    const rect = canvas.getBoundingClientRect();
    return {
      mode: state.mode,
      view: state.view,
      canvasRect: { x: rect.left, y: rect.top, width: rect.width, height: rect.height },
      ship: {
        theta: state.ship.theta,
        omega: state.ship.omega,
        x: state.ship.x,
        y: state.ship.y,
        shieldActive: Boolean(state.ship.shieldActive),
      },
      invaders: (state.formation?.invaders || [])
        .filter((i) => i.alive)
        .map((i) => ({ theta: i.theta, r: i.r, x: i.x, y: i.y, type: i.type })),
      enemyBolts: (state.enemyBolts || []).map((b) => ({
        theta: Math.atan2(b.y, b.x),
        r: Math.hypot(b.x, b.y),
        x: b.x,
        y: b.y,
        vx: b.vx,
        vy: b.vy,
      })),
      drops: (state.drops || []).map((d) => ({ x: d.x, y: d.y })),
    };
  },
});
