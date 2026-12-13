import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PLANET_RADIUS,
  wrapAngle,
  shortestAngleDiff,
  computeSpreadAngle,
  stepOrbitalShip,
  computeRadialShotLaunch,
  predictShotTrajectory,
} from '../src/engine/polarPhysics.js';
import { DeflectorField } from '../src/engine/deflectors.js';

test('wrapAngle and shortestAngleDiff normalize angles cleanly', () => {
  assert.ok(Math.abs(wrapAngle(Math.PI * 3) - Math.PI) < 1e-6);
  assert.ok(Math.abs(shortestAngleDiff(Math.PI - 0.1, -Math.PI + 0.1) - 0.2) < 1e-6);
  assert.ok(Math.abs(shortestAngleDiff(-Math.PI + 0.1, Math.PI - 0.1) + 0.2) < 1e-6);
});

test('stepOrbitalShip accelerates and anchor-brakes faster than coasting', () => {
  const coast = { theta: 0, omega: 2.0 };
  const brake = { theta: 0, omega: 2.0 };
  stepOrbitalShip(coast, { moveDir: 0, braking: false }, 0.1);
  stepOrbitalShip(brake, { moveDir: 0, braking: true }, 0.1);
  assert.ok(Math.abs(brake.omega) < Math.abs(coast.omega), 'Anchor brake must damp faster');
});

test('computeSpreadAngle tightens when anchored or stabilized and blooms at full sprint', () => {
  const anchored = computeSpreadAngle(0);
  const sprinting = computeSpreadAngle(2.45);
  const stabilized = computeSpreadAngle(2.45, { stabilized: true });
  assert.equal(stabilized, 0);
  assert.ok(anchored < sprinting, 'Sprinting must widen angular dispersion');
});

test('computeRadialShotLaunch imparts tangential velocity for Coriolis curveballs', () => {
  const stationary = computeRadialShotLaunch(0, 0, { radialSpeed: 500, tangentialFactor: 0.75 });
  const moving = computeRadialShotLaunch(0, 2.0, { radialSpeed: 500, tangentialFactor: 0.75 });

  assert.ok(Math.abs(stationary.vy) < 1e-6);
  assert.ok(moving.vy > 100, 'Moving counter-clockwise at theta=0 imparts +y tangential velocity');
  assert.ok(Math.abs(moving.vx - 500) < 1e-6);
});

test('predictShotTrajectory bends toward an attractive gravitational deflector', () => {
  const field = new DeflectorField();
  field.spawn({ x: 200, y: 70, polarity: 1, strength: 1_800_000, influenceRadius: 200 });

  const pts = predictShotTrajectory(0, 0, field, {
    steps: 24,
    stepDt: 0.02,
    planetRadius: PLANET_RADIUS,
    radialSpeed: 480,
  });
  const last = pts[pts.length - 1];
  assert.ok(last.y > 10, `Expected trajectory to curve toward +y attractor, got y=${last.y}`);
});
