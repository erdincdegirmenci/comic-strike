import * as THREE from 'three';
import { part } from './Toon.js';

const BODY = new THREE.SphereGeometry(0.2, 12, 8);
const HEAD = new THREE.SphereGeometry(0.1, 10, 8);
const EYE = new THREE.SphereGeometry(0.035, 6, 5);
const LEG = new THREE.BoxGeometry(0.2, 0.03, 0.03);
const SPOT = new THREE.SphereGeometry(0.045, 6, 5);
const PINCER = new THREE.ConeGeometry(0.025, 0.1, 5);
const lerpAngle = (a, b, t) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * t;

/**
 * Yerde koşan böcekler (CHAOS haritası). Sunucu 10 Hz konum yollar; burada yumuşakça kaydırılır,
 * bacaklar yürürken kıpırdar. Benim / takımımın böceği yeşil, rakibinki mor.
 */
export class Bugs {
  constructor(scene) {
    this.scene = scene;
    this.list = new Map(); // id -> {root, legs, target, yaw, owner, moving}
  }

  add(d, friendly) {
    this.remove(d.id);
    const root = new THREE.Group();
    const shell = friendly ? '#3f8f3a' : '#7b2cbf';
    const body = part(BODY, shell, 0.012);
    body.scale.set(1, 0.6, 1.35);
    body.position.y = 0.17;
    const head = part(HEAD, '#2b2118', 0.01);
    head.position.set(0, 0.15, -0.3);
    root.add(body, head);
    for (const sx of [-1, 1]) {
      const eye = part(EYE, '#ffffff', 0.006);
      eye.position.set(sx * 0.05, 0.2, -0.37);
      const pincer = part(PINCER, '#2b2118', 0.006);
      pincer.rotation.x = -Math.PI / 2;
      pincer.rotation.z = sx * 0.4;
      pincer.position.set(sx * 0.05, 0.12, -0.42);
      root.add(eye, pincer);
    }
    // Sırtta benekler (rakip böceği kırmızı benekli: uzaktan da tehlikeli görünsün)
    for (const [x, z] of [[-0.08, 0.05], [0.09, -0.06], [0.02, 0.16]]) {
      const s = part(SPOT, friendly ? '#c7f9cc' : '#ff3b30', 0.006);
      s.position.set(x, 0.28, z);
      root.add(s);
    }
    const legs = [];
    for (const sx of [-1, 1]) {
      for (let i = 0; i < 3; i++) {
        const leg = part(LEG, '#2b2118', 0.006);
        leg.position.set(sx * 0.22, 0.08, -0.12 + i * 0.13);
        leg.rotation.z = sx * -0.35;
        leg.userData.phase = i * 2.1 + (sx > 0 ? Math.PI : 0);
        leg.userData.side = sx;
        root.add(leg);
        legs.push(leg);
      }
    }
    root.position.set(d.p[0], d.p[1], d.p[2]);
    root.rotation.y = d.yaw ?? 0;
    this.scene.add(root);
    this.list.set(d.id, { root, body, legs, target: new THREE.Vector3(d.p[0], d.p[1], d.p[2]), yaw: d.yaw ?? 0, owner: d.o, t: 0 });
  }

  /** Sunucudan gelen konumlar: [[id, x, y, z, yaw], ...] */
  sync(rows) {
    for (const [id, x, y, z, yaw] of rows) {
      const b = this.list.get(id);
      if (!b) continue;
      b.target.set(x, y, z);
      b.yaw = yaw;
    }
  }

  /** Böceği kaldır, son konumunu döner (efekt için) */
  remove(id) {
    const b = this.list.get(id);
    if (!b) return null;
    this.list.delete(id);
    this.scene.remove(b.root);
    return b.root.position.clone();
  }

  clear() {
    for (const id of [...this.list.keys()]) this.remove(id);
  }

  /** Atış görseli için çarpılabilir gövdeler */
  bodies(skipOwner) {
    const out = [];
    for (const b of this.list.values()) if (b.owner !== skipOwner) out.push(b.root);
    return out;
  }

  update(dt) {
    const k = Math.min(1, dt * 10);
    for (const b of this.list.values()) {
      const p = b.root.position;
      const moving = p.distanceToSquared(b.target) > 0.0004;
      p.lerp(b.target, k);
      b.root.rotation.y = lerpAngle(b.root.rotation.y, b.yaw, k);
      b.t += dt * (moving ? 18 : 3);
      for (const leg of b.legs) leg.rotation.y = Math.sin(b.t + leg.userData.phase) * (moving ? 0.5 : 0.08);
      b.body.position.y = 0.17 + (moving ? Math.abs(Math.sin(b.t)) * 0.025 : 0);
    }
  }

  get size() {
    return this.list.size;
  }
}
