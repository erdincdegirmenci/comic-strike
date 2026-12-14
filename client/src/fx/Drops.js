import * as THREE from 'three';
import { part } from './Toon.js';
import { WEAPONS } from '@comic-strike/shared/constants.js';
import { POWER } from '@comic-strike/shared/pickups.js';
import { t } from '../i18n.js';

const BOX = new THREE.BoxGeometry(0.5, 0.3, 0.34);
const BAND = new THREE.BoxGeometry(0.52, 0.08, 0.36);
const BULLET = new THREE.CylinderGeometry(0.035, 0.035, 0.16, 8);
const VEST = new THREE.BoxGeometry(0.5, 0.56, 0.22);
const PLATE = new THREE.BoxGeometry(0.36, 0.2, 0.05);
const ORB = new THREE.IcosahedronGeometry(0.26, 0);
const RING = new THREE.RingGeometry(0.42, 0.56, 32);
const BEAM = new THREE.CylinderGeometry(0.18, 0.3, 7, 16, 1, true);
const LAMP = new THREE.BoxGeometry(0.22, 0.14, 0.22);
const NADE_FALLBACK = new THREE.SphereGeometry(0.14, 10, 8);

// Yerdeki eşyaların renk halkaları: türü uzaktan ayırt etmek için
const RING_COLOR = { primary: '#ff9f1c', pistol: '#ffd23f', grenade: '#70e000', rare: '#ffd700', hp: '#ff4d6d', armor: '#3a86ff' };

const mats = new Map(); // aynı renk / doku için tek materyal (eşyalar sık gelip gider)
function cached(key, make) {
  if (!mats.has(key)) mats.set(key, make());
  return mats.get(key);
}

let glowTex = null;
function glowTexture() {
  if (glowTex) return glowTex;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grd.addColorStop(0, 'rgba(255,255,255,1)');
  grd.addColorStop(0.35, 'rgba(255,255,255,0.55)');
  grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 64, 64);
  glowTex = new THREE.CanvasTexture(c);
  return glowTex;
}

/** Parlama: renkli, toplamalı karışımlı yumuşak hale */
function halo(color, size) {
  const m = cached(`halo${color}`, () => new THREE.SpriteMaterial({
    map: glowTexture(), color, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.85,
  }));
  const s = new THREE.Sprite(m);
  s.scale.set(size, size, 1);
  s.raycast = () => {};
  return s;
}

/** Zemindeki renkli halka (eşya türü) */
function ring(color, scale = 1) {
  const m = cached(`ring${color}`, () => new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false }));
  const r = new THREE.Mesh(RING, m);
  r.rotation.x = -Math.PI / 2;
  r.position.y = 0.04;
  r.scale.setScalar(scale);
  r.raycast = () => {};
  return r;
}

/** Eşyanın üstünde küçük yazı (güçlendirme adı) */
function label(text, color) {
  const m = cached(`label${text}${color}`, () => {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 64;
    const g = c.getContext('2d');
    g.font = '40px Bangers, Impact, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.lineWidth = 8;
    g.strokeStyle = '#2b2118';
    g.strokeText(text, 128, 34);
    g.fillStyle = color;
    g.fillText(text, 128, 34);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false });
  });
  const s = new THREE.Sprite(m);
  s.scale.set(1.3, 0.33, 1);
  s.raycast = () => {};
  return s;
}

/** Silahın kendi 3B modelinden çizilmiş resmi (weaponIcons.js) dönen bir pano olarak */
function weaponSprite(src, id, w = 1.1) {
  const m = cached(`icon${id}`, () => {
    const tex = new THREE.TextureLoader().load(src);
    tex.colorSpace = THREE.SRGBColorSpace;
    return new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false });
  });
  const s = new THREE.Sprite(m);
  s.scale.set(w, w / 3, 1);
  s.raycast = () => {};
  return s;
}

/**
 * Yerdeki kutular ve eşyalar: ölen oyuncunun mermi kutusu, otomatın can kutusu ve haritaya yerleştirilmiş
 * eşyalar (silah, bomba, büyük can, zırh, güçlendirme; bkz. shared/pickups.js). Hafifçe zıplayıp dönerler.
 * icons: silah id -> resim (dataURL) veren fonksiyon (HUD'un silah resimleri)
 */
export class Drops {
  constructor(scene, icons = () => ({})) {
    this.scene = scene;
    this.icons = icons;
    this.items = new Map();
    this.t = 0;
  }

  add(id, p, kind, d = {}) {
    if (this.items.has(id)) return;
    if (kind === 'hp2' || kind === 'armor' || kind === 'w' || kind === 'pu' || kind === 'barrel') return this.addItem(id, p, kind, d);
    const g = new THREE.Group();
    if (kind === 'hp') {
      // Can kutusu: beyaz kutu, kırmızı artı
      g.add(part(BOX, '#f2ede0', 0.025));
      const h = part(new THREE.BoxGeometry(0.3, 0.08, 0.1), '#c4493d', 0.01);
      h.position.y = 0.16;
      const v = part(new THREE.BoxGeometry(0.1, 0.08, 0.3), '#c4493d', 0.01);
      v.position.y = 0.16;
      g.add(h, v);
      g.position.set(p[0], p[1] + 0.35, p[2]);
      g.userData.baseY = p[1] + 0.35;
      g.userData.phase = Math.random() * 6;
      this.scene.add(g);
      this.items.set(id, g);
      return;
    }
    g.add(part(BOX, '#5c6b3a', 0.025));
    const band = part(BAND, '#ffd23f', 0.015);
    g.add(band);
    for (let i = -1; i <= 1; i++) {
      const b = part(BULLET, '#ffbe0b', 0.01);
      b.position.set(i * 0.12, 0.22, 0);
      g.add(b);
    }
    g.position.set(p[0], p[1] + 0.35, p[2]);
    g.userData.baseY = p[1] + 0.35;
    g.userData.phase = Math.random() * 6;
    this.scene.add(g);
    this.items.set(id, g);
  }

  /**
   * Haritaya yerleştirilmiş eşyalar: kök grup zeminde (halka orada durur), içindeki "float" grubu
   * süzülüp döner. Nadir silahın üstünde ışık sütunu yanar.
   */
  addItem(id, p, kind, d) {
    const root = new THREE.Group();
    root.position.set(p[0], p[1], p[2]);
    const float = new THREE.Group();
    float.position.y = 0.55;
    root.add(float);
    root.userData = { float, baseY: 0.55, phase: Math.random() * 6, spin: 1.6 };

    if (kind === 'barrel') {
      // Patlayıcı varilin tepesindeki yanıp sönen uyarı lambası (varil dolu: vurulursa patlar)
      const lamp = new THREE.Mesh(LAMP, cached('lamp', () => new THREE.MeshBasicMaterial({ color: '#ff2d2d' })));
      lamp.position.y = 0.07;
      const h = halo('#ff3b30', 0.9);
      h.position.y = 0.15;
      root.add(lamp, h);
      root.remove(float);
      root.userData = { blink: h, static: true, phase: Math.random() * 6 };
    } else if (kind === 'hp2') {
      const box = part(BOX, '#f2ede0', 0.025);
      box.scale.set(1.35, 1.35, 1.35);
      const h = part(new THREE.BoxGeometry(0.42, 0.1, 0.13), '#c4493d', 0.01);
      h.position.y = 0.22;
      const v = part(new THREE.BoxGeometry(0.13, 0.1, 0.42), '#c4493d', 0.01);
      v.position.y = 0.22;
      float.add(box, h, v, halo('#ff4d6d', 1.5));
      root.add(ring(RING_COLOR.hp, 1.1));
    } else if (kind === 'armor') {
      const vest = part(VEST, '#3a86ff', 0.025);
      const plate = part(PLATE, '#1d3557', 0.012);
      plate.position.set(0, 0.06, 0.13);
      const plate2 = plate.clone();
      plate2.position.z = -0.13;
      float.add(vest, plate, plate2, halo('#4cc9f0', 1.5));
      root.add(ring(RING_COLOR.armor, 1.1));
    } else if (kind === 'pu') {
      // Güçlendirme: kendi renginde parlayan küre + adı
      const def = POWER[d.w] ?? POWER.speed;
      const orb = d.w === 'radar'
        ? new THREE.Mesh(ORB, cached('radarOrb', () => new THREE.MeshBasicMaterial({ color: def.color, wireframe: true })))
        : part(ORB, def.color, 0.03);
      const core = new THREE.Mesh(new THREE.IcosahedronGeometry(0.13, 0), cached(`core${def.color}`, () => new THREE.MeshBasicMaterial({ color: '#ffffff' })));
      float.add(orb, core, halo(def.color, 1.9));
      const name = label(t(def.NAME), def.color);
      name.position.y = 0.62;
      float.add(name);
      root.add(ring(def.color, 1.25));
      if (d.w === 'radar') {
        const r2 = ring(def.color, 1.7);
        r2.position.y = 0.6;
        float.add(r2);
        root.userData.radar = r2;
      }
      root.userData.spin = 2.4;
    } else {
      // Silah / bomba: silahın kendi resmi, altında kategori renginde halka
      const def = WEAPONS[d.w];
      const rare = !!d.r;
      const col = rare ? RING_COLOR.rare : (RING_COLOR[def?.cat] ?? RING_COLOR.primary);
      const src = this.icons()?.[d.w];
      if (src) {
        float.add(weaponSprite(src, d.w, rare ? 1.7 : def?.cat === 'grenade' ? 0.8 : 1.15));
      } else {
        const m = def?.cat === 'grenade' ? part(NADE_FALLBACK, '#3a5a40', 0.02) : part(new THREE.BoxGeometry(0.8, 0.16, 0.12), '#3d3d3d', 0.02);
        float.add(m);
      }
      float.add(halo(col, rare ? 1.5 : 1.1));
      root.add(ring(col, rare ? 1.5 : 1));
      if (rare) {
        // Nadir silah: altın ışık sütunu (uzaktan görünsün)
        const beam = new THREE.Mesh(BEAM, cached('beam', () => new THREE.MeshBasicMaterial({
          color: '#ffd700', transparent: true, opacity: 0.1, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
        })));
        beam.position.y = 3.5;
        beam.raycast = () => {};
        root.add(beam);
        float.position.y = 0.75;
        root.userData.baseY = 0.75;
      }
      root.userData.spin = 0;
    }
    this.scene.add(root);
    this.items.set(id, root);
  }

  remove(id) {
    const g = this.items.get(id);
    if (!g) return null;
    this.scene.remove(g);
    this.items.delete(id);
    return g.position;
  }

  update(dt) {
    this.t += dt;
    for (const g of this.items.values()) {
      const u = g.userData;
      if (u.static) {
        // Varil lambası: yanıp söner
        if (u.blink) u.blink.material.opacity = 0.45 + 0.45 * Math.abs(Math.sin(this.t * 4 + u.phase));
        continue;
      }
      if (u.float) {
        u.float.rotation.y += dt * u.spin;
        u.float.position.y = u.baseY + Math.sin(this.t * 3 + u.phase) * 0.1;
        if (u.radar) u.radar.scale.setScalar(1.2 + ((this.t * 0.8 + u.phase) % 1) * 1.2);
        continue;
      }
      g.rotation.y += dt * 1.6;
      g.position.y = g.userData.baseY + Math.sin(this.t * 3 + g.userData.phase) * 0.08;
    }
  }

  clear() {
    for (const g of this.items.values()) this.scene.remove(g);
    this.items.clear();
  }
}
