import * as THREE from 'three';
import { TEAM_INFO, CHARACTERS, FLAG } from '@comic-strike/shared/constants.js';
import { part, toon } from '../fx/Toon.js';
import { buildProp } from './Props.js';

// Tüm oyuncuların paylaştığı geometriler
const G = {
  leg: new THREE.BoxGeometry(0.2, 0.62, 0.22),
  boot: new THREE.BoxGeometry(0.22, 0.16, 0.3),
  torso: new THREE.BoxGeometry(0.56, 0.54, 0.3),
  vest: new THREE.BoxGeometry(0.5, 0.36, 0.36),
  belt: new THREE.BoxGeometry(0.58, 0.08, 0.32),
  head: new THREE.SphereGeometry(0.2, 16, 12),
  helmet: new THREE.SphereGeometry(0.225, 16, 10),
  shades: new THREE.BoxGeometry(0.3, 0.07, 0.06),
  arm: new THREE.BoxGeometry(0.13, 0.13, 0.46),
  gun: new THREE.BoxGeometry(0.08, 0.11, 0.62),
  gunTop: new THREE.BoxGeometry(0.085, 0.06, 0.22),
  awp: new THREE.BoxGeometry(0.08, 0.11, 0.95),
  awpScope: new THREE.CylinderGeometry(0.045, 0.045, 0.3, 10),
  knife: new THREE.BoxGeometry(0.02, 0.06, 0.3),
  nade: new THREE.SphereGeometry(0.08, 10, 8),
  crest: new THREE.BoxGeometry(0.07, 0.12, 0.32),
  shadow: new THREE.CircleGeometry(0.42, 20),
  ice: new THREE.BoxGeometry(0.95, 1.9, 0.85),
};
const iceMat = new THREE.MeshBasicMaterial({ color: '#a8e6ff', transparent: true, opacity: 0.45, depthWrite: false });
const iceEdgeMat = new THREE.LineBasicMaterial({ color: '#e8fbff' });
const iceEdges = new THREE.EdgesGeometry(G.ice);
const NADE_COLOR = { decoy: '#f4a261', he: '#52b788', smoke: '#adb5bd', poison: '#7cb518', mine: '#4a4e3a', molotov: '#9c6644', flash: '#e9ecef', frost: '#7fd3f5', bug: '#3f8f3a', bouncer: '#ff4fa3', magnet: '#d62828' };
const shadowMat = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.28, depthWrite: false });

function lerpAngle(a, b, k) {
  let d = b - a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return a + d * k;
}

function nameTexture(name, color) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 64;
  const g = c.getContext('2d');
  g.font = '40px Bangers, Impact, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.lineWidth = 8;
  g.strokeStyle = '#141414';
  g.strokeText(name, 128, 34);
  g.fillStyle = color;
  g.fillText(name, 128, 34);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Diğer oyuncular: stilize karakter + ağdan gelen pozisyonların interpolasyonu. */
export class RemotePlayer {
  constructor(info, scene) {
    this.id = info.id;
    this.scene = scene;
    this.buffer = [];
    this.alive = null;
    this.lastEvent = 0;
    this.deadT = 0;
    this.walkPhase = 0;
    this.speed = 0;
    this.pitch = 0;
    this.crouch = 0;
    this.weapon = 'rifle';
    this.prev = new THREE.Vector3();
    this.build();
    this.setInfo(info);
    scene.add(this.root);
  }

  build() {
    this.root = new THREE.Group();
    this.body = new THREE.Group();
    this.root.add(this.body);
    this.teamParts = [];
    this.darkParts = [];

    const legs = [];
    for (const sx of [-0.13, 0.13]) {
      const hip = new THREE.Group();
      hip.position.set(sx, 0.78, 0);
      const leg = part(G.leg, '#2b2d42', 0.025);
      leg.position.y = -0.31;
      const boot = part(G.boot, '#1d1d1d', 0.025);
      boot.position.set(0, -0.7, -0.03);
      hip.add(leg, boot);
      this.body.add(hip);
      legs.push(hip);
    }
    this.legs = legs;

    const torso = part(G.torso, '#888', 0.025);
    torso.position.y = 1.05;
    const vest = part(G.vest, '#444', 0.025);
    vest.position.set(0, 1.1, 0);
    const belt = part(G.belt, '#5a3a22', 0.02);
    belt.position.y = 0.8;
    this.body.add(torso, vest, belt);
    this.teamParts.push(torso);
    this.darkParts.push(vest);

    this.head = new THREE.Group();
    this.head.position.y = 1.5;
    const head = part(G.head, '#f1c27d', 0.025);
    const helmet = part(G.helmet, '#444', 0.025);
    helmet.position.y = 0.06;
    helmet.scale.y = 0.75;
    const shades = part(G.shades, '#141414', 0.015);
    shades.position.set(0, 0.01, -0.17);
    // Karakter işareti: kaskın üstünde renkli ibik
    this.crest = part(G.crest, '#ffd23f', 0.015);
    this.crest.position.set(0, 0.2, 0.02);
    this.headMesh = head;
    this.shades = shades;
    this.head.add(head, helmet, shades, this.crest);
    this.body.add(this.head);
    this.darkParts.push(helmet);

    this.arms = new THREE.Group();
    this.arms.position.y = 1.25;
    const armR = part(G.arm, '#888', 0.02);
    armR.position.set(0.22, -0.08, -0.18);
    const armL = part(G.arm, '#888', 0.02);
    armL.position.set(-0.14, -0.1, -0.3);
    armL.rotation.y = 0.5;
    // Elde tutulan silah modelleri (snapshot'taki silaha göre biri görünür)
    const holder = (tipZ) => {
      const g = new THREE.Group();
      g.visible = false;
      g.tip = new THREE.Object3D();
      g.tip.position.set(0.08, -0.1, tipZ);
      g.add(g.tip);
      this.arms.add(g);
      return g;
    };
    const rifle = holder(-0.84);
    const gun = part(G.gun, '#2b2d42', 0.02);
    gun.position.set(0.08, -0.12, -0.5);
    const gunTop = part(G.gunTop, '#ff9f1c', 0.015);
    gunTop.position.set(0.08, -0.12, -0.66);
    rifle.add(gun, gunTop);
    const awp = holder(-1.05);
    const awpBody = part(G.awp, '#3a5a40', 0.02);
    awpBody.position.set(0.08, -0.12, -0.55);
    const awpScope = part(G.awpScope, '#141414', 0.015);
    awpScope.rotation.x = Math.PI / 2;
    awpScope.position.set(0.08, -0.02, -0.5);
    awp.add(awpBody, awpScope);
    const knife = holder(-0.5);
    const blade = part(G.knife, '#dfe7ef', 0.012);
    blade.position.set(0.22, -0.1, -0.42);
    knife.add(blade);
    const nade = holder(-0.4);
    this.nadeMesh = part(G.nade, '#52b788', 0.015);
    this.nadeMesh.position.set(0.22, -0.08, -0.4);
    nade.add(this.nadeMesh);
    // Diğer silahlar: basit gövde + namlu (renk ve boy ile ayırt edilir)
    const simple = (len, color, tipZ, y = -0.12, w = 0.08) => {
      const g = holder(tipZ);
      const body = part(new THREE.BoxGeometry(w, 0.11, len), color, 0.02);
      body.position.set(0.08, y, -0.2 - len / 2);
      g.add(body);
      return g;
    };
    const carbine = simple(0.62, '#22223b', -0.84);
    const smg = simple(0.42, '#4f5d75', -0.64);
    const lmg = simple(0.75, '#5c6b3a', -0.97, -0.12, 0.11);
    const popper = simple(0.2, '#3d405b', -0.42, -0.08, 0.06);
    const cannon = simple(0.26, '#c0c6cf', -0.48, -0.08, 0.07);
    const revolver = simple(0.26, '#8a5a3b', -0.48, -0.08, 0.06);
    const shotgun = simple(0.66, '#5a4030', -0.88, -0.12, 0.09);
    const bazooka = simple(0.95, '#5c6b3a', -1.17, -0.04, 0.14);
    const flamer = simple(0.6, '#c4493d', -0.82, -0.12, 0.12);
    const freezer = simple(0.6, '#7fd3f5', -0.82, -0.12, 0.12);
    const laser = simple(0.68, '#e9f1f7', -0.9, -0.12, 0.09);
    // Yay: dikey, kavisli ahşap kollar ve ip
    const bow = holder(-0.55);
    for (const sgn of [1, -1]) {
      for (let i = 0; i < 4; i++) {
        const t0 = i / 4;
        const t1 = (i + 1) / 4;
        const y0 = sgn * (0.06 + t0 * 0.42);
        const y1 = sgn * (0.06 + t1 * 0.42);
        const z0 = -0.5 + t0 * t0 * 0.16;
        const z1 = -0.5 + t1 * t1 * 0.16;
        const seg = part(new THREE.BoxGeometry(0.04, Math.hypot(y1 - y0, z1 - z0) + 0.01, 0.035), '#7a4b2a', 0.012);
        seg.position.set(0.02, -0.08 + (y0 + y1) / 2, (z0 + z1) / 2);
        seg.rotation.x = Math.atan2(z1 - z0, Math.abs(y1 - y0)) * sgn;
        bow.add(seg);
      }
    }
    const grip = part(new THREE.BoxGeometry(0.05, 0.14, 0.06), '#5b3a22', 0.012);
    grip.position.set(0.02, -0.08, -0.5);
    const bowString = part(new THREE.BoxGeometry(0.008, 0.96, 0.008), '#efe6d2', 0.004);
    bowString.position.set(0.02, -0.08, -0.34);
    bow.add(grip, bowString);
    this.guns = {
      flamer, freezer, flash: nade, frost: nade, decoy: nade, bug: nade, bouncer: nade, magnet: nade, laser,
      rifle, awp, knife, he: nade, smoke: nade, poison: nade, mine: nade, molotov: nade,
      carbine, smg, lmg, popper, cannon, revolver, shotgun, bazooka, bow,
    };
    rifle.visible = true;
    this.gunTip = rifle.tip;
    this.arms.add(armR, armL);
    this.body.add(this.arms);
    this.teamParts.push(armR, armL);

    // Oyuncular gölge haritasına girmez: gölge haritası statik (sadece harita), altlarında yuvarlak gölge var

    const shadow = new THREE.Mesh(G.shadow, shadowMat);
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.03;
    this.root.add(shadow);
    this.shadow = shadow;

    // Donunca karakterin etrafında buz kalıbı
    this.ice = new THREE.Mesh(G.ice, iceMat);
    this.ice.add(new THREE.LineSegments(iceEdges, iceEdgeMat));
    this.ice.position.y = 0.93;
    this.ice.visible = false;
    this.root.add(this.ice);

    this.tag = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthTest: false }));
    this.tag.scale.set(1.3, 0.33, 1);
    this.tag.position.y = 2.1;
    this.tag.renderOrder = 15;
    this.root.add(this.tag);
  }

  setInfo(info) {
    this.name = info.name;
    this.setProp(info.pr ?? null);
    const zombie = info.z === 1;
    if (this.char !== info.char || this.zombie !== zombie) {
      this.char = info.char;
      this.zombie = zombie;
      const c = CHARACTERS[info.char] ?? CHARACTERS.max;
      this.crest.material = toon(zombie ? '#4f772d' : c.color);
      // Zombi: yeşil ten, kıpkırmızı gözler
      this.shades.material = toon(zombie ? '#e00000' : c.id === 'bones' ? '#141414' : c.accent === '#ffffff' ? '#ff70a6' : '#141414');
      this.headMesh.material = toon(zombie ? '#7fb24a' : c.id === 'bones' ? '#f1faee' : '#f1c27d');
    }
    if (this.team !== info.team || this.tagName !== info.name) {
      this.team = info.team;
      this.tagName = info.name;
      const t = TEAM_INFO[info.team];
      for (const p of this.teamParts) p.material = toon(t.color);
      for (const p of this.darkParts) p.material = toon(t.dark);
      this.tag.material.map?.dispose();
      this.tag.material.map = nameTexture(info.name, t.color);
      this.tag.material.needsUpdate = true;
    }
  }

  /** Saklambaç: oyuncu bir eşyaya dönüştü (null: normal görünüm) */
  setProp(id) {
    if ((this.propId ?? null) === id) return;
    this.propId = id;
    if (this.propMesh) this.root.remove(this.propMesh);
    this.propMesh = id ? buildProp(id) : null;
    if (this.propMesh) this.root.add(this.propMesh);
    this.body.visible = !id;
  }

  setFriendly(friendly) {
    this.tag.visible = friendly;
  }

  get visible() {
    return this.root.visible;
  }

  setWeapon(w) {
    if (!w || w === this.weapon || !this.guns[w]) return;
    this.guns[this.weapon].visible = false;
    this.weapon = w;
    const g = this.guns[w];
    g.visible = true;
    this.gunTip = g.tip;
    if (NADE_COLOR[w]) this.nadeMesh.material = toon(NADE_COLOR[w]);
  }

  push(t, x, y, z, yaw, pitch, alive, flags) {
    if (this.alive === null) {
      this.alive = alive;
      this.root.visible = alive;
    } else if (this.alive !== alive && performance.now() - this.lastEvent > 1000) {
      // Olay kaçırıldıysa snapshot'a uy
      if (alive) this.respawn([x, y, z], yaw);
      else this.die();
    }
    const last = this.buffer[this.buffer.length - 1];
    if (last && t <= last.t) return;
    this.buffer.push({ t, x, y, z, yaw, pitch, flags });
    if (this.buffer.length > 40) this.buffer.shift();
  }

  die() {
    this.alive = false;
    this.deadT = 0;
    this.lastEvent = performance.now();
  }

  respawn(p, yaw) {
    this.alive = true;
    if (this.propMesh) this.propMesh.scale.setScalar(1);
    this.lastEvent = performance.now();
    this.buffer.length = 0;
    this.root.position.set(p[0], p[1], p[2]);
    this.prev.copy(this.root.position);
    this.root.rotation.y = yaw;
    this.body.rotation.set(0, 0, 0);
    this.root.visible = true;
  }

  /** carry(konum, an): o anda trendeki oyuncunun ekranda ne kadar kaydırılacağı */
  update(renderT, dt, carry) {
    if (this.alive === false) {
      this.deadT += dt;
      if (this.propMesh) {
        // Vurulan eşya: kısa sürede kaybolur
        this.propMesh.scale.setScalar(Math.max(0.01, 1 - this.deadT * 3));
        if (this.deadT > 0.4) this.root.visible = false;
        return;
      }
      this.ice.visible = false;
      const k = Math.min(1, this.deadT / 0.35);
      this.body.rotation.x = k * 1.45;
      this.shadow.visible = false;
      this.body.visible = true;
      if (this.deadT > 2.5) this.root.visible = false;
      return;
    }
    this.shadow.visible = true;

    const buf = this.buffer;
    if (buf.length === 0) return;
    let a = buf[0];
    let b = buf[0];
    let k = 0;
    if (renderT >= buf[buf.length - 1].t) {
      a = b = buf[buf.length - 1];
    } else if (renderT > buf[0].t) {
      for (let i = 0; i < buf.length - 1; i++) {
        if (buf[i].t <= renderT && buf[i + 1].t >= renderT) {
          a = buf[i];
          b = buf[i + 1];
          k = (renderT - a.t) / (b.t - a.t || 1);
          break;
        }
      }
    }
    while (buf.length > 2 && buf[1].t < renderT - 250) buf.shift();

    this.root.position.set(a.x + (b.x - a.x) * k, a.y + (b.y - a.y) * k, a.z + (b.z - a.z) * k);
    // Tren güncel yerinde çizilir, oyuncular ise biraz geriden: trendekini trenle aynı hizaya getir
    // carry sayı (trende X kayması) ya da [dx, dy, dz] (asansör, uçan araba, bant) döner
    const c = carry ? carry(this.root.position, renderT) : 0;
    const rv = typeof c === 'number' ? [c, 0, 0] : c;
    this.root.position.x += rv[0];
    this.root.position.y += rv[1];
    this.root.position.z += rv[2];
    this.root.rotation.y = lerpAngle(a.yaw, b.yaw, k);
    this.pitch = a.pitch + (b.pitch - a.pitch) * k;

    // Animasyon
    // Yürüme animasyonu trenin hareketini saymaz
    const moved = Math.hypot(this.root.position.x - rv[0] - this.prev.x, this.root.position.z - rv[2] - this.prev.z);
    this.prev.copy(this.root.position);
    this.prev.x -= rv[0];
    this.prev.z -= rv[2];
    const speedNow = dt > 0 ? moved / dt : 0;
    this.speed += (speedNow - this.speed) * Math.min(1, dt * 10);
    const airborne = (b.flags & 4) !== 0;
    this.walkPhase += dt * this.speed * 2.4;
    const amp = airborne ? 0 : Math.min(1, this.speed / 4) * 0.7;
    this.legs[0].rotation.x = airborne ? -0.5 : Math.sin(this.walkPhase) * amp;
    this.legs[1].rotation.x = airborne ? 0.3 : -Math.sin(this.walkPhase) * amp;
    this.arms.rotation.x = this.pitch * 0.9;
    this.head.rotation.x = this.pitch * 0.5;
    this.body.rotation.x = 0;

    // Çömelme: gövde aşağı iner, bacaklar kısalır
    const crouching = (b.flags & FLAG.CROUCH) !== 0;
    this.crouch += ((crouching ? 1 : 0) - this.crouch) * Math.min(1, dt * 12);
    this.body.position.y = -0.46 * this.crouch;
    const legScale = 1 - 0.59 * this.crouch;
    for (const leg of this.legs) leg.scale.y = legScale;
    this.tag.position.y = 2.1 - 0.46 * this.crouch;

    this.flags = b.flags; // yanma / zehir gibi durum efektleri için (Game okur)
    this.ice.visible = (b.flags & FLAG.FROZEN) !== 0;
    this.ice.scale.y = 1 - 0.24 * this.crouch;
    this.ice.position.y = 0.93 * this.ice.scale.y;
    if (this.ice.visible) for (const leg of this.legs) leg.rotation.x = 0;

    // Doğuş koruması: karakter yanıp söner (vurulamaz)
    const prot = (b.flags & FLAG.PROTECTED) !== 0;
    this.body.visible = !this.propMesh && (!prot || Math.floor(performance.now() / 110) % 2 === 0);
    if (this.propMesh) {
      this.propMesh.scale.setScalar(1);
      this.shadow.visible = false;
    }
  }

  muzzleWorld(target) {
    return this.gunTip.getWorldPosition(target);
  }

  dispose() {
    this.scene.remove(this.root);
    this.tag.material.map?.dispose();
    this.tag.material.dispose();
  }
}
