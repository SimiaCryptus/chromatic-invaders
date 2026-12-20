/**
 * Pure polar-orbit kinematics, tangential velocity inheritance (Coriolis curveballs),
 * dynamic angular dispersion, and curved trajectory prediction for Chromatic Invaders.
 */

export const TWO_PI = Math.PI * 2;

export const PLANET_RADIUS = 88;
export const SHIELD_ORBIT_RADIUS = 128;
export const DANGER_RADIUS = 114;
export const MAX_ORBIT_RADIUS = 415;
export const MUZZLE_OFFSET = 18;
export const BASE_RADIAL_SHOT_SPEED = 540;
export const BASE_MAX_ANGULAR_SPEED = 2.45; // rad/s
export const BASE_ANGULAR_ACCEL = 9.2; // rad/s^2
export const BASE_ANGULAR_DAMPING = 4.6; // 1/s
export const BRAKE_DAMPING_MULT = 4.5;

/**
 * Wrap any angle in radians into (-PI, PI].
 */
export function wrapAngle(angle) {
  let a = (angle + Math.PI) % TWO_PI;
  if (a <= 0) a += TWO_PI;
  return a - Math.PI;
}

/**
 * Shortest signed angular difference from `from` to `to` in (-PI, PI].
 */
export function shortestAngleDiff(from, to) {
  return wrapAngle(to - from);
}

/**
 * Convert polar coordinates (r, theta) around origin (0, 0) to Cartesian { x, y }.
 */
export function polarToCartesian(r, theta) {
  return {
    x: Math.cos(theta) * r,
    y: Math.sin(theta) * r,
  };
}

/**
 * Convert Cartesian coordinates (x, y) around origin (0, 0) to polar { r, theta }.
 */
export function cartesianToPolar(x, y) {
  return {
    r: Math.hypot(x, y),
    theta: Math.atan2(y, x),
  };
}

/**
 * Compute dynamic angular dispersion half-angle (radians) from current angular speed.
 * Anchored/stationary fire is pinpoint; full-sprint strafing blooms the cone.
 */
export function computeSpreadAngle(
  omega,
  {
    maxOmega = BASE_MAX_ANGULAR_SPEED,
    minSpread = 0.005,
    maxSpread = 0.085,
    stabilized = false,
  } = {}
) {
  if (stabilized) return 0;
  const speedRatio = Math.min(1, Math.abs(omega) / Math.max(0.01, maxOmega));
  return minSpread + (maxSpread - minSpread) * Math.pow(speedRatio, 1.6);
}

/**
 * Step circular orbital kinematics for the player ship.
 * @param {{ theta: number, omega: number }} ship
 * @param {{ moveDir?: number, targetAngle?: number|null, braking?: boolean }} input
 * @param {number} dt
 * @param {object} [opts]
 */
export function stepOrbitalShip(
  ship,
  input,
  dt,
  {
    maxOmega = BASE_MAX_ANGULAR_SPEED,
    accel = BASE_ANGULAR_ACCEL,
    damping = BASE_ANGULAR_DAMPING,
    brakeMult = BRAKE_DAMPING_MULT,
  } = {}
) {
  const braking = Boolean(input.braking);
  let omega = ship.omega;

  if (typeof input.targetAngle === 'number' && Number.isFinite(input.targetAngle)) {
    // Smooth pointer pursuit capped by maxOmega
    const diff = shortestAngleDiff(ship.theta, input.targetAngle);
    const desired = Math.max(-maxOmega, Math.min(maxOmega, diff * 7.5));
    const blend = Math.min(1, dt * (braking ? 22 : 14));
    omega += (desired - omega) * blend;
  } else {
    const dir = Math.max(-1, Math.min(1, input.moveDir || 0));
    if (dir !== 0) {
      const effectiveAccel = braking ? accel * 0.45 : accel;
      omega += dir * effectiveAccel * dt;
    } else {
      const effectiveDamping = braking ? damping * brakeMult : damping;
      const decay = Math.exp(-effectiveDamping * dt);
      omega *= decay;
      if (Math.abs(omega) < 0.008) omega = 0;
    }
  }

  if (braking && !(input.moveDir || 0)) {
    omega *= Math.exp(-damping * brakeMult * dt);
    if (Math.abs(omega) < 0.01) omega = 0;
  }

  const cap = braking ? maxOmega * 0.42 : maxOmega;
  omega = Math.max(-cap, Math.min(cap, omega));

  ship.omega = omega;
  ship.theta = wrapAngle(ship.theta + omega * dt);
  return ship;
}

/**
 * Compute initial projectile position and velocity in world space with
 * tangential velocity inheritance (Coriolis curveball) and angular dispersion.
 */
export function computeRadialShotLaunch(
  theta,
  omega,
  {
    planetRadius = PLANET_RADIUS,
    muzzleOffset = MUZZLE_OFFSET,
    radialSpeed = BASE_RADIAL_SHOT_SPEED,
    tangentialFactor = 0.75,
    spreadOffset = 0,
    fanOffset = 0,
  } = {}
) {
  const launchAngle = theta + spreadOffset + fanOffset;
  const r0 = planetRadius + muzzleOffset;
  const cosT = Math.cos(theta);
  const sinT = Math.sin(theta);

  // Spawn at muzzle along ship radial normal
  const x = cosT * r0;
  const y = sinT * r0;

  // Radial component along launchAngle + tangential inheritance along ship tangent (-sinT, cosT)
  const vTangential = tangentialFactor * planetRadius * omega;
  const vx = Math.cos(launchAngle) * radialSpeed + -sinT * vTangential;
  const vy = Math.sin(launchAngle) * radialSpeed + cosT * vTangential;

  return {
    x,
    y,
    vx,
    vy,
    launchTheta: theta,
    launchOmega: omega,
    initialHeading: Math.atan2(vy, vx),
  };
}

/**
 * Predict a curved projectile path through the current deflector field.
 * Used for pedagogical aim guides (grade-3..grade-9) and the Stabilizer Gyro powerup.
 */
export function predictShotTrajectory(
  theta,
  omega,
  deflectorField,
  {
    steps = 28,
    stepDt = 0.025,
    planetRadius = PLANET_RADIUS,
    maxRadius = MAX_ORBIT_RADIUS,
    radialSpeed = BASE_RADIAL_SHOT_SPEED,
    tangentialFactor = 0.75,
  } = {}
) {
  const launch = computeRadialShotLaunch(theta, omega, {
    planetRadius,
    radialSpeed,
    tangentialFactor,
  });
  let x = launch.x;
  let y = launch.y;
  let vx = launch.vx;
  let vy = launch.vy;

  const points = [{ x, y }];
  for (let i = 0; i < steps; i++) {
    if (deflectorField && deflectorField.isActive()) {
      const { ax, ay } = deflectorField.sample(x, y);
      vx += ax * stepDt;
      vy += ay * stepDt;
    }
    x += vx * stepDt;
    y += vy * stepDt;
    const r = Math.hypot(x, y);
    points.push({ x, y });
    if (r > maxRadius + 20 || r < planetRadius * 0.92) break;
  }
  return points;
}
