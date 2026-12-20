/**
 * Pure 1st-Person Rotating-Sky Dome projection math.
 *
 * Places the camera on the planet's surface at angle `shipTheta` looking outward
 * into the night sky. As the player orbits around the planet, `shipTheta` changes
 * and every celestial object, invader, deflector, and curved bolt rotates smoothly
 * across the sky dome overhead.
 */

import { PLANET_RADIUS, MAX_ORBIT_RADIUS, shortestAngleDiff } from '../engine/polarPhysics.js';

export const FPV_HALF_FOV = (105 * Math.PI) / 180; // Wide 210 deg hemispherical dome

/**
 * Project a world polar coordinate (r, theta) onto the 1st-person rotating sky dome.
 *
 * @returns {{
 *   visible: boolean,
 *   x: number,
 *   y: number,
 *   scale: number,
 *   altitude: number,
 *   relTheta: number,
 *   horizonEdge: number
 * }}
 */
export function projectToSkyDome(
  r,
  theta,
  shipTheta,
  width,
  height,
  { planetRadius = PLANET_RADIUS, maxRadius = MAX_ORBIT_RADIUS, halfFov = FPV_HALF_FOV } = {}
) {
  const relTheta = shortestAngleDiff(shipTheta, theta);
  const absRel = Math.abs(relTheta);
  const visible = absRel <= halfFov;

  // Normalized altitude u in [0, 1]: 0 = planet surface/horizon, 1 = deep space zenith
  const rawU = (r - planetRadius) / Math.max(1, maxRadius - planetRadius);
  const altitude = Math.max(0, Math.min(1.25, rawU));

  const horizonY = height * 0.84;
  const zenithY = height * 0.1;

  // Perspective altitude curve: invaders near the planet drop rapidly toward horizon
  const depthFactor = Math.pow(Math.max(0, Math.min(1.2, altitude)), 0.74);
  const baseY = horizonY - depthFactor * (horizonY - zenithY);

  // Horizontal dome spread narrows slightly toward the zenith for authentic dome curvature
  const domeSpread = width * (0.46 - 0.1 * Math.min(1, altitude));
  const normAz = Math.max(-1.2, Math.min(1.2, relTheta / (Math.PI * 0.55)));
  const x = width * 0.5 + Math.sin(normAz * (Math.PI * 0.48)) * domeSpread;

  // Sky-dome arch curves outer azimuths gently downward toward the curved horizon
  const archDrop =
    (1 - Math.cos(Math.min(Math.PI * 0.5, absRel))) *
    (height * 0.19) *
    (0.45 + 0.55 * (1 - Math.min(1, altitude)));
  const y = baseY + archDrop;

  // Perspective scale grows dramatically as objects approach the surface
  const scale = 1 / (0.34 + Math.max(0, altitude) * 0.96);

  return {
    visible,
    x,
    y,
    scale,
    altitude,
    relTheta,
    horizonEdge: relTheta >= 0 ? 1 : -1,
  };
}
