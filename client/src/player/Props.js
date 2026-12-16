import * as THREE from 'three';
import { PROPS } from '@comic-strike/shared/constants.js';
import { part } from '../fx/Toon.js';

/**
 * Saklambaç eşyaları: saklananın görüntüsü. Taban y=0'da, boyutu shared/constants.js PROPS ile aynı
 * (sunucudaki isabet kutusu da bu boyutta). scope: 'world' (sahne) ya da 'view'.
 */
export function buildProp(id) {
  const def = PROPS[id] ?? PROPS.crate;
  const [w, h, d] = def.size;
  const g = new THREE.Group();
  const add = (geo, color, x, y, z, t = 0.02) => {
    const m = part(geo, color, t);
    m.position.set(x, y, z);
    g.add(m);
    return m;
  };
  switch (id) {
    case 'barrel': {
      add(new THREE.CylinderGeometry(w / 2, w / 2, h, 16), def.color, 0, h / 2, 0);
      for (const y of [0.28, 0.78]) add(new THREE.CylinderGeometry(w / 2 + 0.02, w / 2 + 0.02, 0.07, 16), '#7a2e26', 0, y, 0, 0.01);
      add(new THREE.CylinderGeometry(w / 3, w / 3, 0.02, 12), '#ffd23f', 0, h + 0.01, 0, 0.005);
      break;
    }
    case 'crate': {
      add(new THREE.BoxGeometry(w, h, d), def.color, 0, h / 2, 0);
      for (const s of [-1, 1]) {
        add(new THREE.BoxGeometry(w + 0.02, 0.1, 0.06), '#6f4a24', 0, h / 2 + s * 0.3, d / 2, 0.01);
        add(new THREE.BoxGeometry(w + 0.02, 0.1, 0.06), '#6f4a24', 0, h / 2 + s * 0.3, -d / 2, 0.01);
      }
      break;
    }
    case 'cone': {
      add(new THREE.BoxGeometry(w, 0.06, d), '#2b2b2b', 0, 0.03, 0, 0.01);
      add(new THREE.ConeGeometry(w * 0.4, h - 0.06, 14), def.color, 0, 0.06 + (h - 0.06) / 2, 0);
      add(new THREE.CylinderGeometry(w * 0.2, w * 0.27, 0.12, 14), '#ffffff', 0, h * 0.55, 0, 0.005);
      break;
    }
    case 'plant': {
      add(new THREE.CylinderGeometry(w * 0.4, w * 0.3, 0.4, 12), '#b5651d', 0, 0.2, 0);
      const leaves = add(new THREE.SphereGeometry(w * 0.55, 10, 8), def.color, 0, 0.72, 0);
      leaves.scale.y = 0.9;
      add(new THREE.SphereGeometry(0.08, 8, 6), '#ff70a6', 0.12, 0.98, 0.1, 0.005);
      break;
    }
    case 'trash': {
      add(new THREE.CylinderGeometry(w / 2, w * 0.42, h - 0.08, 14), def.color, 0, (h - 0.08) / 2, 0);
      add(new THREE.CylinderGeometry(w / 2 + 0.03, w / 2 + 0.03, 0.08, 14), '#354f52', 0, h - 0.04, 0, 0.01);
      add(new THREE.BoxGeometry(0.18, 0.05, 0.05), '#354f52', 0, h + 0.02, 0, 0.005);
      break;
    }
    case 'tires': {
      for (let i = 0; i < 3; i++) add(new THREE.TorusGeometry(w * 0.34, 0.1, 8, 18), def.color, 0, 0.1 + i * 0.2, 0, 0.01).rotation.x = Math.PI / 2;
      break;
    }
    default:
      add(new THREE.BoxGeometry(w, h, d), def.color, 0, h / 2, 0);
  }
  return g;
}
