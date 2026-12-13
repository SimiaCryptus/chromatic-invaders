import test from 'node:test';
import assert from 'node:assert/strict';
import { projectToSkyDome } from '../src/render/firstPersonProjection.js';

test('projectToSkyDome centers overhead targets and culls rear hemisphere', () => {
  const overhead = projectToSkyDome(280, -Math.PI / 2, -Math.PI / 2, 1000, 600);
  assert.equal(overhead.visible, true);
  assert.ok(Math.abs(overhead.x - 500) < 1e-6);

  const behind = projectToSkyDome(280, Math.PI / 2, -Math.PI / 2, 1000, 600);
  assert.equal(behind.visible, false);
});

test('projectToSkyDome rotates sky horizontally as ship orbits and scales closer invaders larger', () => {
  const leftOfCenter = projectToSkyDome(260, -0.3, 0, 1000, 600);
  const rightOfCenter = projectToSkyDome(260, 0.3, 0, 1000, 600);
  assert.ok(leftOfCenter.x < 500);
  assert.ok(rightOfCenter.x > 500);

  // Orbiting clockwise (+theta) shifts fixed celestial target to the left
  const beforeOrbit = projectToSkyDome(260, 0, 0, 1000, 600);
  const afterOrbit = projectToSkyDome(260, 0, 0.25, 1000, 600);
  assert.ok(afterOrbit.x < beforeOrbit.x, 'Sky must rotate opposite to ship orbital motion');

  // Lower altitude invaders loom larger and closer to horizon
  const highInvader = projectToSkyDome(380, 0, 0, 1000, 600);
  const lowInvader = projectToSkyDome(150, 0, 0, 1000, 600);
  assert.ok(lowInvader.scale > highInvader.scale);
  assert.ok(lowInvader.y > highInvader.y);
});
