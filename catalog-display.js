/**
 * games/chromatic-invaders/catalog-display.js
 * Custom 3D catalog backdrop for Chromatic Invaders:
 * A glowing central planet surrounded by counter-rotating invader shells
 * and pulsing gravitational deflector pods.
 */

export function createCatalogDisplay({ THREE, group }) {
  const center = new THREE.Vector3(0, 3.2, -6.2);

  // Central planet sphere
  const planetGeo = new THREE.SphereGeometry(1.15, 24, 18);
  const planetMat = new THREE.MeshStandardMaterial({
    color: '#253270',
    emissive: '#3b82f6',
    emissiveIntensity: 0.45,
    roughness: 0.35,
  });
  const planet = new THREE.Mesh(planetGeo, planetMat);
  planet.position.copy(center);
  group.add(planet);

  // Orbital invader rings
  const ringColors = ['#00e5ff', '#ff3e9d', '#ffbe0b'];
  const invGeo = new THREE.OctahedronGeometry(0.24, 0);
  const rings = [];

  ringColors.forEach((hex, ringIdx) => {
    const ringGroup = new THREE.Group();
    ringGroup.position.copy(center);
    const radius = 2.4 + ringIdx * 1.15;
    const count = 10 + ringIdx * 4;
    const mat = new THREE.MeshStandardMaterial({
      color: hex,
      emissive: hex,
      emissiveIntensity: 0.7,
      roughness: 0.25,
    });
    for (let i = 0; i < count; i++) {
      const ang = (i / count) * Math.PI * 2;
      const mesh = new THREE.Mesh(invGeo, mat);
      mesh.position.set(Math.cos(ang) * radius, Math.sin(ang) * radius, 0);
      ringGroup.add(mesh);
    }
    group.add(ringGroup);
    rings.push({ group: ringGroup, speed: (ringIdx % 2 === 0 ? 1 : -1) * (0.28 + ringIdx * 0.08) });
  });

  // Orbiting gravitational deflector pods
  const podGeo = new THREE.TorusGeometry(0.32, 0.08, 12, 24);
  const podMat = new THREE.MeshStandardMaterial({
    color: '#a86bff',
    emissive: '#a86bff',
    emissiveIntensity: 0.85,
  });
  const pods = [0, Math.PI].map((phase) => {
    const mesh = new THREE.Mesh(podGeo, podMat);
    group.add(mesh);
    return { mesh, phase };
  });

  return {
    update(dt, elapsed) {
      planet.rotation.y += dt * 0.35;
      for (const r of rings) {
        r.group.rotation.z += dt * r.speed;
      }
      for (const p of pods) {
        const ang = elapsed * 0.7 + p.phase;
        p.mesh.position.set(
          center.x + Math.cos(ang) * 1.85,
          center.y + Math.sin(ang) * 1.85,
          center.z + 0.3
        );
        p.mesh.rotation.x += dt * 1.5;
        p.mesh.rotation.y += dt * 1.2;
      }
    },
    dispose() {
      planetGeo.dispose();
      planetMat.dispose();
      invGeo.dispose();
      podGeo.dispose();
      podMat.dispose();
    },
  };
}

