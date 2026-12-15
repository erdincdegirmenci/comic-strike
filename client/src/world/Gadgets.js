import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {
  moverPos, armState, laserOn, laserLeft, mechState, mechFeet, MECH_SHAPE,
} from '@comic-strike/shared/gadgets.js';
import { part, toon, addOutline } from '../fx/Toon.js';
import { t } from '../i18n.js';

// Harita düzeneklerinin görünümü ve (hareketli olanların) çarpışma kutuları.
// Konumlar shared/gadgets.js'ten sunucu saatine göre hesaplanır; olaya bağlı durum setState ile gelir.

const NEON = new Set(['#e3609e', '#3fc4ac', '#f2c14e', '#8f7ae0', '#e2574c', '#bff5ff', '#fff3b0']);
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _v = new THREE.Vector3();

const basic = (color, o = {}) => new THREE.MeshBasicMaterial({ color, ...o });

/** Holografik pano yazısı */
function holoTexture(title, sub, hacked) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 108;
  const g = c.getContext('2d');
  g.fillStyle = hacked ? 'rgba(227, 96, 158, 0.55)' : 'rgba(63, 196, 172, 0.45)';
  g.fillRect(0, 0, 512, 108);
  g.fillStyle = 'rgba(255,255,255,0.18)';
  for (let y = 2; y < 108; y += 6) g.fillRect(0, y, 512, 2); // tarama çizgileri
  g.strokeStyle = hacked ? '#ffd1e6' : '#d4fff6';
  g.lineWidth = 6;
  g.strokeRect(5, 5, 502, 98);
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = '#ffffff';
  g.font = '54px Bangers, Impact, sans-serif';
  g.fillText(t(title), 256, sub ? 42 : 56, 480);
  if (sub) {
    g.font = '26px Bangers, Impact, sans-serif';
    g.fillText(t(sub), 256, 86, 480);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Portal girdabı dokusu */
let _swirl;
function swirlTexture() {
  if (_swirl) return _swirl;
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  g.translate(64, 64);
  for (let i = 0; i < 6; i++) {
    g.rotate(Math.PI / 3);
    g.strokeStyle = i % 2 ? 'rgba(255,255,255,0.85)' : 'rgba(255,255,255,0.35)';
    g.lineWidth = 7;
    g.beginPath();
    for (let a = 0; a < 5; a += 0.1) g.lineTo(Math.cos(a) * a * 11, Math.sin(a) * a * 11);
    g.stroke();
  }
  _swirl = new THREE.CanvasTexture(c);
  return _swirl;
}

export function createGadgets(map, physics) {
  const g = map.gadgets;
  const group = new THREE.Group();
  group.name = 'gadgets';
  const dyn = []; // [{update(t, st, dt)}]

  // ---------------- Neon parıltısı: ince neon şeritler ışıktan etkilenmez (EMP'de de yanar) ----------------
  if (g.neon) {
    const geos = [];
    const col = new THREE.Color();
    for (const b of map.boxes) {
      if (b.solid || !NEON.has(b.color)) continue;
      const w = b.max[0] - b.min[0];
      const h = b.max[1] - b.min[1];
      const d = b.max[2] - b.min[2];
      if (Math.min(w, h, d) > 0.3) continue;
      const geo = new THREE.BoxGeometry(w + 0.01, h + 0.01, d + 0.01);
      geo.translate((b.min[0] + b.max[0]) / 2, (b.min[1] + b.max[1]) / 2, (b.min[2] + b.max[2]) / 2);
      col.set(b.color);
      const n = geo.attributes.position.count;
      const cols = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) col.toArray(cols, i * 3);
      geo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
      geo.deleteAttribute('uv');
      geo.deleteAttribute('normal');
      geos.push(geo);
    }
    if (geos.length) {
      const m = new THREE.Mesh(mergeGeometries(geos), basic('#ffffff', { vertexColors: true }));
      group.add(m);
      for (const x of geos) x.dispose();
    }
  }

  // ---------------- Hareketli platformlar ----------------
  for (const m of g.movers ?? []) {
    const root = new THREE.Group();
    const cols = [];
    for (const p of m.parts) {
      const w = p.max[0] - p.min[0];
      const h = p.max[1] - p.min[1];
      const d = p.max[2] - p.min[2];
      const geo = new THREE.BoxGeometry(w, h, d);
      const mesh = p.deco && NEON.has(p.color) ? new THREE.Mesh(geo, basic(p.color)) : part(geo, p.color, 0.02);
      mesh.position.set((p.min[0] + p.max[0]) / 2, (p.min[1] + p.max[1]) / 2, (p.min[2] + p.max[2]) / 2);
      root.add(mesh);
      if (!p.deco) cols.push({ c: physics.addBox(0, -100, 0, w / 2, h / 2, d / 2), o: mesh.position.clone() });
    }
    // Drone pervaneleri döner
    let rotor = null;
    if (m.kind === 'drone') {
      rotor = new THREE.Group();
      for (const [x, z] of [[-1.8, 0], [1.8, 0], [0, -1.8], [0, 1.8]]) {
        const blade = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.04, 0.18), toon('#2f2a42'));
        blade.position.set(x, 2.6, z);
        rotor.add(blade);
      }
      root.add(rotor);
    }
    group.add(root);
    dyn.push({
      update(t, st, dt) {
        const [x, y, z] = moverPos(m, t);
        root.position.set(x, y, z);
        for (const k of cols) k.c.setTranslation({ x: x + k.o.x, y: y + k.o.y, z: z + k.o.z });
        if (rotor) for (const b of rotor.children) b.rotation.y += dt * 30;
      },
    });
  }

  // ---------------- Robot kollar ----------------
  for (const a of g.arms ?? []) {
    const piston = part(new THREE.BoxGeometry(0.35, 1, 0.35), '#5f5b58', 0.02);
    const head = part(new THREE.BoxGeometry(1.5, 0.6, 1.5), '#e0a52a', 0.025);
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.12, 1.52), toon('#2a2420'));
    stripe.position.y = -0.12;
    head.add(stripe);
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), basic('#e2574c'));
    lamp.position.y = 0.4;
    head.add(lamp);
    const shadow = new THREE.Mesh(new THREE.CircleGeometry(1.0, 20), basic('#000000', { transparent: true, opacity: 0, depthWrite: false }));
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.set(a.x, a.floor + 0.02, a.z);
    group.add(piston, head, shadow);
    let wasSlam = false;
    dyn.push({
      update(t, st) {
        const s = armState(a, t);
        const bottom = a.top - s.k * (a.top - a.floor);
        head.position.set(a.x, bottom + 0.3, a.z);
        const len = 5.4 - (bottom + 0.6);
        piston.scale.y = Math.max(0.05, len);
        piston.position.set(a.x, bottom + 0.6 + len / 2, a.z);
        const blink = s.warn && Math.floor(t / 120) % 2 === 0;
        lamp.material.color.set(blink ? '#ff3b2f' : s.warn ? '#7a1d16' : '#3a1210');
        shadow.material.opacity = s.warn ? 0.18 + 0.25 * s.k : 0;
        if (s.slam && !wasSlam) this.events?.push({ k: 'slam', p: [a.x, a.floor, a.z] });
        wasSlam = s.slam;
      },
    });
  }

  // ---------------- Lazer kapılar ----------------
  for (const l of g.lasers ?? []) {
    const w = l.max[0] - l.min[0];
    const h = l.max[1] - l.min[1];
    const cz = (l.min[2] + l.max[2]) / 2;
    for (const x of [l.min[0] - 0.12, l.max[0] + 0.12]) {
      const post = part(new THREE.BoxGeometry(0.24, h, 0.4), '#2f2a42', 0.02);
      post.position.set(x, l.min[1] + h / 2, cz);
      group.add(post);
    }
    const beams = new THREE.Group();
    const mat = basic('#ff3b2f', { transparent: true, opacity: 0.9 });
    for (let i = 0; i < 6; i++) {
      const b = new THREE.Mesh(new THREE.BoxGeometry(w, 0.05, 0.05), mat);
      b.position.set((l.min[0] + l.max[0]) / 2, l.min[1] + 0.2 + i * ((h - 0.4) / 5), cz);
      beams.add(b);
    }
    group.add(beams);
    dyn.push({
      update(t, st) {
        const on = laserOn(l, t, st.emp > 0);
        const left = laserLeft(l, t);
        beams.visible = on && !(left < 500 && Math.floor(t / 80) % 2 === 0);
        mat.opacity = 0.75 + Math.sin(t / 40) * 0.15;
      },
    });
  }

  // ---------------- Portallar ----------------
  for (const p of g.portals ?? []) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.0, 0.13, 10, 32), basic(p.color));
    ring.position.set(p.c[0], p.c[1] + 1.15, p.c[2]);
    ring.rotation.y = Math.PI / 2;
    addOutline(ring, 0.03);
    const disc = new THREE.Mesh(
      new THREE.CircleGeometry(0.95, 28),
      basic(p.color, { map: swirlTexture(), transparent: true, opacity: 0.8, side: THREE.DoubleSide, depthWrite: false }),
    );
    disc.position.copy(ring.position);
    disc.rotation.y = Math.PI / 2;
    // Çıkış noktası: çatıda parlayan halka
    const exit = new THREE.Mesh(new THREE.RingGeometry(0.6, 0.85, 28), basic(p.color, { transparent: true, opacity: 0.7, side: THREE.DoubleSide, depthWrite: false }));
    exit.rotation.x = -Math.PI / 2;
    exit.position.set(p.to[0], p.to[1] + 0.03, p.to[2]);
    group.add(ring, disc, exit);
    dyn.push({
      update(t, st, dt) {
        disc.rotation.z -= dt * 3;
        exit.material.opacity = 0.45 + Math.sin(t / 200) * 0.25;
      },
    });
  }

  // ---------------- Kırılabilir cam köprüler ----------------
  const glass = new Map();
  const shards = [];
  const shardGeo = new THREE.TetrahedronGeometry(0.18);
  for (const gl of g.glass ?? []) {
    const w = gl.max[0] - gl.min[0];
    const h = gl.max[1] - gl.min[1];
    const d = gl.max[2] - gl.min[2];
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(w, h, d),
      basic(gl.color, { transparent: true, opacity: 0.45, depthWrite: false }),
    );
    mesh.position.set((gl.min[0] + gl.max[0]) / 2, (gl.min[1] + gl.max[1]) / 2, (gl.min[2] + gl.max[2]) / 2);
    mesh.renderOrder = 5;
    const edges = new THREE.LineSegments(new THREE.EdgesGeometry(mesh.geometry), new THREE.LineBasicMaterial({ color: '#d4fff6' }));
    mesh.add(edges);
    // Camda hafif çatlak çizgileri (kırılabilir olduğu anlaşılsın). Yatay cam (köprü): üst yüzde;
    // dikey cam (pencere): iki geniş yüzde.
    const thin = h <= Math.min(w, d) ? 1 : w <= d ? 0 : 2;
    const crackMat = basic('#ffffff', { transparent: true, opacity: 0.6 });
    for (let i = 0; i < 6; i++) {
      if (thin === 1) {
        const c = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.01, 1.2 + (i % 3) * 0.6), crackMat);
        c.position.set(((i % 3) - 1) * 0.8, h / 2 + 0.006, -d / 2 + (i + 0.7) * (d / 6.5));
        c.rotation.y = (i % 2 ? 0.5 : -0.4);
        mesh.add(c);
      } else {
        const span = thin === 0 ? d : w;
        const off = (thin === 0 ? w : d) / 2 + 0.006;
        const len = Math.min(h * 0.4, 0.5 + (i % 3) * 0.3);
        const c = new THREE.Mesh(new THREE.BoxGeometry(thin === 0 ? 0.01 : 0.03, len, thin === 2 ? 0.01 : 0.03), crackMat);
        const u = -span / 2 + (i + 0.7) * (span / 6.5);
        const v = ((i % 3) - 1) * h * 0.25;
        const side = i % 2 ? 1 : -1;
        if (thin === 0) c.position.set(off * side, v, u);
        else c.position.set(u, v, off * side);
        c.rotation[thin === 0 ? 'x' : 'z'] = i % 2 ? 0.6 : -0.5;
        mesh.add(c);
      }
    }
    group.add(mesh);
    const collider = physics.addBox(mesh.position.x, mesh.position.y, mesh.position.z, w / 2, h / 2, d / 2);
    glass.set(gl.id, { gl, mesh, collider, broken: false });
  }
  const breakGlass = (id) => {
    const it = glass.get(id);
    if (!it || it.broken) return;
    it.broken = true;
    it.mesh.visible = false;
    it.collider.setEnabled(false);
    const { min, max } = it.gl;
    for (let i = 0; i < 40; i++) {
      const s = new THREE.Mesh(shardGeo, basic('#c7f0fa', { transparent: true, opacity: 0.85 }));
      s.position.set(min[0] + Math.random() * (max[0] - min[0]), min[1] + Math.random() * (max[1] - min[1]), min[2] + Math.random() * (max[2] - min[2]));
      s.userData.v = new THREE.Vector3((Math.random() - 0.5) * 3, Math.random() * 3, (Math.random() - 0.5) * 3);
      s.userData.life = 2.5;
      group.add(s);
      shards.push(s);
    }
  };
  const repairGlass = (id) => {
    const it = glass.get(id);
    if (!it || !it.broken) return;
    it.broken = false;
    it.mesh.visible = true;
    it.collider.setEnabled(true);
  };
  dyn.push({
    update(t, st, dt) {
      for (let i = shards.length - 1; i >= 0; i--) {
        const s = shards[i];
        s.userData.v.y -= 20 * dt;
        s.position.addScaledVector(s.userData.v, dt);
        s.rotation.x += dt * 6;
        s.userData.life -= dt;
        if (s.position.y < 0.05) {
          s.position.y = 0.05;
          s.userData.v.set(0, 0, 0);
        }
        if (s.userData.life <= 0) {
          group.remove(s);
          s.material.dispose();
          shards.splice(i, 1);
        }
      }
    },
  });

  // ---------------- Dev mech ----------------
  let mechObj = null;
  if (g.mech) {
    const S = MECH_SHAPE;
    const root = new THREE.Group();
    const body = new THREE.Group();
    const [bw, bh, bd] = S.BODY;
    const torso = part(new THREE.BoxGeometry(bw, bh, bd), '#8a8f96', 0.04);
    body.add(torso);
    const chest = part(new THREE.BoxGeometry(bw * 0.6, bh * 0.5, 0.2), '#e0a52a', 0.02);
    chest.position.set(0, 0.1, bd / 2 + 0.1);
    body.add(chest);
    for (const sx of [-1, 1]) {
      const sh = part(new THREE.BoxGeometry(0.9, 0.9, 1.4), '#5f6670', 0.03);
      sh.position.set(sx * (bw / 2 + 0.45), 0.5, 0);
      body.add(sh);
      const cannon = part(new THREE.BoxGeometry(0.4, 0.4, 2.0), '#2f2a42', 0.02);
      cannon.position.set(sx * (bw / 2 + 0.45), 0.1, 1.0);
      body.add(cannon);
    }
    const head = part(new THREE.BoxGeometry(...S.HEAD), '#9aa0a8', 0.03);
    head.position.set(0, bh / 2 + S.HEAD[1] / 2, 0.3);
    const eyeMat = basic('#4a1512');
    const eye = new THREE.Mesh(new THREE.BoxGeometry(S.HEAD[0] * 0.7, 0.22, 0.05), eyeMat);
    eye.position.set(0, 0.05, S.HEAD[2] / 2 + 0.03);
    head.add(eye);
    body.add(head);
    body.position.y = S.HIP + bh / 2;
    root.add(body);
    const legs = [];
    const hipH = S.HIP + 0.3;
    for (let i = 0; i < 2; i++) {
      const leg = part(new THREE.BoxGeometry(S.LEG_W, 1, S.LEG_W), '#6e747c', 0.03);
      const foot = part(new THREE.BoxGeometry(S.LEG_W + 0.5, 0.35, S.LEG_W + 0.9), '#2f2a42', 0.03);
      group.add(leg, foot);
      legs.push({ leg, foot, c: physics.addBox(0, -100, 0, S.LEG_W / 2, hipH / 2, S.LEG_W / 2) });
    }
    const bodyCol = physics.addBox(0, -100, 0, bw / 2, bh / 2, bd / 2);
    group.add(root);
    let lastStep = -1;
    mechObj = { root, eyeMat };
    dyn.push({
      update(t, st) {
        const s = mechState(g.mech, t, st.wake);
        root.position.set(s.x, 0, s.z);
        root.rotation.y = s.yaw;
        const bob = s.awake ? Math.abs(Math.sin(s.phase * Math.PI)) * 0.15 : -0.35;
        body.position.y = S.HIP + bh / 2 + bob;
        head.rotation.x = s.awake ? 0 : 0.35;
        eyeMat.color.set(s.awake ? (Math.floor(t / 150) % 6 ? '#ff3b2f' : '#ffd1c9') : st.emp > 0 ? '#1a0806' : '#4a1512');
        _q.setFromEuler(_e.set(0, s.yaw, 0));
        bodyCol.setTranslation({ x: s.x, y: S.HIP + bh / 2, z: s.z });
        bodyCol.setRotation(_q);
        mechFeet(s).forEach(([x, z, lift], i) => {
          const L = legs[i];
          const h = hipH - lift;
          L.leg.scale.y = h;
          L.leg.position.set(x, lift + h / 2, z);
          L.leg.rotation.y = s.yaw;
          L.foot.position.set(x, lift + 0.175, z);
          L.foot.rotation.y = s.yaw;
          L.c.setTranslation({ x, y: lift + hipH / 2, z });
        });
        if (s.awake && s.step !== lastStep && s.phase > 0.9) {
          lastStep = s.step;
        }
      },
    });
  }

  // ---------------- Taret (laboratuvar tavanı) ----------------
  let turret = null;
  if (g.turret) {
    const c = g.turret.c;
    const base = part(new THREE.CylinderGeometry(0.5, 0.6, 0.35, 14), '#5f5b58', 0.02);
    base.position.set(c[0], c[1] + 0.33, c[2]);
    const pivot = new THREE.Group();
    pivot.position.set(c[0], c[1], c[2]);
    const dome = part(new THREE.SphereGeometry(0.45, 14, 10), '#8a8f96', 0.02);
    pivot.add(dome);
    const barrel = part(new THREE.BoxGeometry(0.16, 0.16, 0.9), '#2f2a42', 0.015);
    barrel.position.z = 0.55;
    pivot.add(barrel);
    const eyeMat = basic('#e2574c');
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 8), eyeMat);
    eye.position.set(0, 0.05, 0.38);
    pivot.add(eye);
    group.add(base, pivot);
    turret = { pivot, eyeMat, dome };
  }

  // ---------------- Holografik panolar ----------------
  const holos = [];
  for (const h of g.holo ?? []) {
    const mat = basic('#ffffff', { map: holoTexture('NEO-İST 2099', 'ROBOTİK A.Ş. · GELECEK BURADA', false), transparent: true, side: THREE.DoubleSide, depthWrite: false });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(h.w, h.h), mat);
    m.position.set(h.c[0], h.c[1], h.c[2]);
    if (h.face > 0) m.rotation.y = 0;
    else m.rotation.y = Math.PI;
    m.renderOrder = 6;
    group.add(m);
    holos.push(m);
  }
  let holoName = null;

  // ---------------- Terminal ekranı (hack) ----------------
  let termScreen = null;
  if (g.terminal) {
    const c = g.terminal.c;
    termScreen = new THREE.Mesh(new THREE.PlaneGeometry(1.05, 0.55), basic('#3fc4ac', { transparent: true, opacity: 0.9 }));
    termScreen.position.set(c[0] + 0.07, 1.55, c[2]);
    termScreen.rotation.y = Math.PI / 2;
    group.add(termScreen);
    const label = new THREE.Mesh(
      new THREE.PlaneGeometry(1.4, 0.32),
      basic('#ffffff', { map: holoTexture('HACK [E]', '', true), transparent: true, depthWrite: false, side: THREE.DoubleSide }),
    );
    label.position.set(c[0] + 0.2, 2.25, c[2]);
    label.rotation.y = Math.PI / 2;
    group.add(label);
  }

  // ---------------- Elektrikli ışıklar (map.gadgets.lights) ----------------
  // power: lamba ve monitörler, EMP'de söner · exit: çıkış tabelaları, hep yanar · emergency: sadece EMP'de yanar
  const lightMesh = (kind) => {
    const geos = [];
    const col = new THREE.Color();
    for (const b of g.lights ?? []) {
      if (b.kind !== kind) continue;
      const w = b.max[0] - b.min[0];
      const h = b.max[1] - b.min[1];
      const d = b.max[2] - b.min[2];
      const geo = new THREE.BoxGeometry(w, h, d);
      geo.translate((b.min[0] + b.max[0]) / 2, (b.min[1] + b.max[1]) / 2, (b.min[2] + b.max[2]) / 2);
      col.set(b.color);
      const n = geo.attributes.position.count;
      const cols = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) col.toArray(cols, i * 3);
      geo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
      geo.deleteAttribute('uv');
      geo.deleteAttribute('normal');
      geos.push(geo);
    }
    if (!geos.length) return null;
    const m = new THREE.Mesh(mergeGeometries(geos), basic('#ffffff', { vertexColors: true }));
    for (const x of geos) x.dispose();
    group.add(m);
    return m;
  };
  const powerLights = lightMesh('power');
  lightMesh('exit');
  const emergencyLights = lightMesh('emergency');
  if (emergencyLights) emergencyLights.visible = false;

  // ---------------- Gece: sokak lambalarının ışık konileri ----------------
  const cones = [];
  const coneMat = basic('#ffe9a8', { transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide });
  for (const [x, z, off] of g.lamps ?? []) {
    const cone = new THREE.Mesh(new THREE.ConeGeometry(2.2, 4.9, 18, 1, true), coneMat);
    cone.position.set(x + off, 2.5, z);
    cone.renderOrder = 4;
    const pool = new THREE.Mesh(new THREE.CircleGeometry(2.1, 20), coneMat);
    pool.rotation.x = -Math.PI / 2;
    pool.position.set(x + off, 0.06, z);
    group.add(cone, pool);
    cones.push(cone, pool);
  }

  // ---------------- Alarm lambaları (üretim hatası) ----------------
  const beacons = [];
  const beaconOn = basic('#ff3b2f');
  const beaconOff = toon('#5a1f1a');
  for (const [x, y, z] of g.beacons ?? []) {
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.28, 12, 8), beaconOff);
    b.position.set(x, y, z);
    addOutline(b, 0.03);
    const beam = new THREE.Mesh(
      new THREE.ConeGeometry(0.9, 3.2, 12, 1, true),
      basic('#ff3b2f', { transparent: true, opacity: 0.22, depthWrite: false, side: THREE.DoubleSide }),
    );
    beam.rotation.z = Math.PI / 2;
    beam.position.x = 1.6;
    const spin = new THREE.Group();
    spin.add(beam);
    b.add(spin);
    spin.visible = false;
    group.add(b);
    beacons.push({ b, spin });
  }

  // ---------------- Alarm robotları ----------------
  const robots = new Map();
  const robotGeo = {
    body: new THREE.BoxGeometry(0.75, 0.6, 0.55),
    head: new THREE.BoxGeometry(0.5, 0.34, 0.44),
    leg: new THREE.BoxGeometry(0.18, 0.5, 0.18),
    gun: new THREE.BoxGeometry(0.12, 0.12, 0.5),
    eye: new THREE.BoxGeometry(0.34, 0.08, 0.02),
  };
  const robotEye = basic('#ff3b2f');
  const robotEyeOff = basic('#3a1210');
  const makeRobot = () => {
    const root = new THREE.Group();
    const body = part(robotGeo.body, '#9a958c', 0.02);
    body.position.y = 0.85;
    const head = part(robotGeo.head, '#7f7a73', 0.02);
    head.position.set(0, 0.48, 0.02);
    const eye = new THREE.Mesh(robotGeo.eye, robotEye);
    eye.position.set(0, 0.03, 0.23);
    head.add(eye);
    body.add(head);
    const gun = part(robotGeo.gun, '#2f2a42', 0.015);
    gun.position.set(0.46, 0, 0.2);
    body.add(gun);
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.77, 0.1, 0.57), toon('#e0a52a'));
    stripe.position.y = -0.12;
    body.add(stripe);
    const legs = [-0.2, 0.2].map((x) => {
      const l = part(robotGeo.leg, '#5f5b58', 0.015);
      l.position.set(x, 0.3, 0);
      root.add(l);
      return l;
    });
    root.add(body);
    group.add(root);
    return { root, body, legs, eye, target: new THREE.Vector3(), yaw: 0, walk: 0 };
  };

  // ---------------- Durum ----------------
  let state = { emp: 0, wake: 0, tur: null, gl: [], holo: null };
  let alarmShown = false;
  const api = {
    group,
    events: [],
    setState(st) {
      state = st;
      const broken = new Set(st.gl ?? []);
      for (const id of glass.keys()) (broken.has(id) ? breakGlass : repairGlass)(id);
      const alarm = (st.al ?? 0) > 0;
      if (st.holo !== holoName || alarm !== alarmShown) {
        holoName = st.holo;
        alarmShown = alarm;
        for (const m of holos) {
          m.material.map?.dispose();
          m.material.map = alarm
            ? holoTexture('⚠ ÜRETİM HATASI ⚠', 'ROBOTLAR KONTROLDEN ÇIKTI', true)
            : holoName
              ? holoTexture(`${holoName} HACKLEDİ!`, 'TARET ONUN EMRİNDE', true)
              : holoTexture('NEO-İST 2099', 'ROBOTİK A.Ş. · GELECEK BURADA', false);
          m.material.needsUpdate = true;
        }
      }
    },
    breakGlass,
    /** Sunucudan gelen robot listesi: [[id, x, z, yaw, hp, aktif], ...] */
    setRobots(list) {
      const seen = new Set();
      for (const [id, x, z, yaw, , on] of list) {
        seen.add(id);
        let r = robots.get(id);
        if (!r) {
          r = makeRobot();
          r.root.position.set(x, 0, z);
          robots.set(id, r);
        }
        r.target.set(x, 0, z);
        r.yaw = yaw;
        r.on = on !== 0;
      }
      for (const id of robots.keys()) if (!seen.has(id)) api.removeRobot(id);
    },
    removeRobot(id) {
      const r = robots.get(id);
      if (!r) return null;
      group.remove(r.root);
      robots.delete(id);
      return r.root.position;
    },
    clearRobots() {
      for (const id of [...robots.keys()]) api.removeRobot(id);
    },
    /** Gece oranı 0..1 (lamba konileri) */
    night: 0,
    /** t: sunucu saati (ms), resolve(id): oyuncunun dünya konumu (taret nişanı için) */
    update(t, dt, resolve) {
      const st = { ...state, emp: state.emp };
      for (const d of dyn) {
        d.events = api.events;
        d.update.call(d, t, st, dt);
      }
      const emp = st.emp > 0;
      for (const m of holos) m.visible = !emp && !(Math.random() < 0.02);
      // Elektrik: kesikken lamba/monitör söner, acil durum lambaları yavaşça yanıp söner
      if (powerLights) powerLights.visible = !emp;
      if (emergencyLights) emergencyLights.visible = emp && Math.floor(t / 600) % 3 !== 2;
      // Gece: lamba konileri (EMP'de lambalar da söner)
      coneMat.opacity = emp ? 0 : api.night * 0.2;
      for (const c of cones) c.visible = coneMat.opacity > 0.01;
      // Alarm lambaları döner ve yanıp söner
      const alarm = (st.al ?? 0) > 0;
      for (const { b, spin } of beacons) {
        const lit = alarm && !emp && Math.floor(t / 250) % 2 === 0;
        b.material = lit ? beaconOn : beaconOff;
        spin.visible = alarm && !emp;
        spin.rotation.y = t / 180;
      }
      // Robotlar: sunucu konumuna yumuşakça yaklaşır, yürürken bacak sallar
      for (const r of robots.values()) {
        const before = r.root.position.clone();
        r.root.position.lerp(r.target, Math.min(1, dt * 10));
        const moved = before.distanceTo(r.root.position);
        r.walk += moved * 9;
        r.legs[0].rotation.x = Math.sin(r.walk) * 0.6;
        r.legs[1].rotation.x = -Math.sin(r.walk) * 0.6;
        r.body.position.y = 0.85 + Math.abs(Math.sin(r.walk)) * 0.05;
        let dy = r.yaw - r.root.rotation.y;
        dy = Math.atan2(Math.sin(dy), Math.cos(dy));
        r.root.rotation.y += dy * Math.min(1, dt * 8);
        r.eye.material = r.on && !emp ? robotEye : robotEyeOff;
      }
      if (termScreen) {
        termScreen.material.color.set(emp ? '#1d2a28' : holoName ? '#e3609e' : '#3fc4ac');
        termScreen.material.opacity = 0.75 + Math.sin(t / 150) * 0.15;
      }
      if (turret) {
        const tu = st.tur;
        const down = tu && tu.down > 0;
        turret.pivot.visible = !down;
        turret.eyeMat.color.set(emp ? '#200806' : tu?.by ? (tu.team === 'blue' ? '#5aa9e6' : tu.team === 'red' ? '#ff6b5b' : '#e3609e') : '#e2574c');
        if (!emp && tu?.aim) {
          const p = resolve?.(tu.aim);
          if (p) {
            _v.set(p.x, p.y + 1.0, p.z);
            turret.pivot.lookAt(_v);
          }
        } else if (!emp) turret.pivot.rotation.y += dt * 0.8;
      }
    },
    get mech() {
      return mechObj;
    },
  };
  return api;
}

