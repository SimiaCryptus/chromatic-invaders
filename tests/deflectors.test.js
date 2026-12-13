import test from 'node:test';
import assert from 'node:assert/strict';
import { DeflectorField } from '../src/engine/deflectors.js';

test('DeflectorField attracts with polarity +1 and repels with polarity -1', () => {
  const pullField = new DeflectorField();
  pullField.spawn({ x: 0, y: 100, polarity: 1, strength: 1_500_000, influenceRadius: 200 });
  const pullSample = pullField.sample(0, 20);
  assert.ok(pullSample.ay > 0, 'Attractor should pull toward +y');

  const pushField = new DeflectorField();
  pushField.spawn({ x: 0, y: 100, polarity: -1, strength: 1_500_000, influenceRadius: 200 });
  const pushSample = pushField.sample(0, 20);
  assert.ok(pushSample.ay < 0, 'Repulsor should push away from +y');
});

test('applyToProjectile tracks cumulative deflection and flags Gravity Slingshot', () => {
  const field = new DeflectorField();
  field.spawn({ x: 180, y: 55, polarity: 1, influenceRadius: 210 });

  const proj = { x: 110, y: 0, vx: 440, vy: 0, deflectedAngle: 0, isSlingshot: false };
  for (let i = 0; i < 45; i++) {
    field.applyToProjectile(proj, 0.01);
    proj.x += proj.vx * 0.01;
    proj.y += proj.vy * 0.01;
  }

  assert.ok(proj.deflectedAngle > 0.3, `Expected strong deflection, got ${proj.deflectedAngle}`);
  assert.equal(proj.isSlingshot, true);
});

test('Prism-reactive deflectors flip polarity and deflectors are destroyable', () => {
  const field = new DeflectorField();
  const d = field.spawn({
    r: 210,
    theta: 0,
    polarity: 1,
    hp: 2,
    kind: 'prism-well',
    reactive: true,
  });

  assert.equal(field.flipReactivePolarities(), 1);
  assert.equal(d.polarity, -1);

  const hit1 = field.damageDeflector(d, 1);
  assert.equal(hit1.destroyed, false);
  assert.equal(d.hp, 1);

  const hit2 = field.damageDeflector(d, 1);
  assert.equal(hit2.destroyed, true);
  assert.equal(field.activeCount(), 0);
});
