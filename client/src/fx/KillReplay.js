import * as THREE from 'three';
import { WEAPON_ORDER, REPLAY, WEAPONS } from '@comic-strike/shared/constants.js';
import { RemotePlayer } from '../player/RemotePlayer.js';

const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _c = new THREE.Vector3();
const _d = new THREE.Vector3();
const WORDS = ['KAPOW!', 'BLAM!', 'WHAM!', 'BOOM!'];
// Katile göre kamera açıları: [arkaya, sağa, yukarı] metre (sırayla denenir)
const CAMS = [[2.6, 0.75, 0.55], [2.6, -0.75, 0.55], [0.6, 2.6, 0.7], [0.6, -2.6, 0.7], [-1.2, 1.8, 1.6], [0.5, 0.3, 3.2]];

/**
 * Maç sonu "EN İYİ ÖLDÜRME" tekrarı. Sunucunun kaydettiği katil + kurban karelerini iki geçici karakterle
 * yeniden oynatır; kamera katilin omzunun arkasından izler, öldürme anında ağır çekime geçer, sonra kurbana döner.
 * best: { k, v, kn, vn, kc, vc, kt, vt, w, h, d, frames: [[dt, katil[8], kurban[8]], ...] }
 *   kare: [x, y, z, yaw, pitch, flags, silahIndeksi, canlı]   dt: öldürmeye göre ms (eksi: önce)
 */
export class KillReplay {
  constructor({ scene, camera, effects, sfx, physics, exclude }) {
    this.scene = scene;
    this.camera = camera;
    this.effects = effects;
    this.sfx = sfx;
    this.physics = physics;
    this.exclude = exclude; // ışınların yok sayacağı çarpıştırıcı (yerel oyuncunun kapsülü)
    this.run = null;
  }

  get active() {
    return !!this.run;
  }

  start(best, onDone) {
    this.stop();
    const mk = (id, name, char, team) => {
      const r = new RemotePlayer({ id: `replay-${id}`, name, char, team }, this.scene);
      r.setFriendly(true);
      return r;
    };
    const f = best.frames;
    this.run = {
      b: best,
      k: mk('k', best.kn, best.kc, best.kt),
      v: mk('v', best.vn, best.vc, best.vt),
      t: f[0][0],
      end: f[f.length - 1][0] + 700,
      i: 0,
      shot: false,
      onDone,
      camPos: null,
      look: new THREE.Vector3(),
    };
    this.feed();
  }

  /** Oynatma saatinin biraz ilerisine kadar kareleri karakterlere ver (tamponları küçük) */
  feed() {
    const R = this.run;
    const f = R.b.frames;
    while (R.i < f.length && f[R.i][0] <= R.t + 300) {
      const [t, a, c] = f[R.i++];
      this.push(R.k, t, a);
      this.push(R.v, t, c);
    }
  }

  push(r, t, s) {
    const [x, y, z, yaw, pitch, flags, wi] = s;
    r.setWeapon(WEAPON_ORDER[wi]);
    r.push(t, x, y, z, yaw, pitch, true, flags); // ölümü kendimiz (öldürme anında) oynatırız
  }

  /** Öldürme anı: namludan kurbana iz, yazı, ses; kurban düşer */
  kill() {
    const R = this.run;
    R.shot = true;
    R.k.muzzleWorld(_a);
    _b.copy(R.v.root.position);
    _b.y += R.b.h ? 1.5 : 1.0;
    const w = WEAPONS[R.b.w];
    if (w?.kind === 'gun' && !w.ROCKET && !w.SPRAY) {
      this.effects.tracer(_a, _b);
      this.sfx.shot(0.8);
    } else if (R.b.w === 'knife') this.sfx.knife(0.9);
    else if (w?.RADIUS && w.DAMAGE) {
      // Bomba / roket öldürmesi: kurbanın yanında patlama
      this.effects.explosion(R.v.root.position);
      this.sfx.explosion(0.8);
    }
    this.effects.splat([_b.x, _b.y, _b.z]);
    _c.copy(_b).y += 0.9;
    this.effects.word(_c, R.b.h ? 'HEADSHOT!' : WORDS[Math.floor(Math.random() * WORDS.length)]);
    this.sfx.kill();
    R.v.die();
  }

  /** Her kare. Kamera bu sınıf tarafından yönetilir. Bitince onDone çağrılır. */
  update(dt) {
    const R = this.run;
    if (!R) return;
    const slow = Math.abs(R.t) < REPLAY.SLOW_WINDOW;
    const sdt = dt * (slow ? REPLAY.SLOW : 1);
    R.t += sdt * 1000;
    this.feed();
    if (!R.shot && R.t >= 0) this.kill();
    R.k.update(R.t, sdt);
    R.v.update(R.t, sdt);
    this.updateCamera(dt, R);
    if (R.t >= R.end) {
      const done = R.onDone;
      this.stop();
      done?.();
    }
  }

  updateCamera(dt, R) {
    const cam = this.camera;
    const k = R.k.root;
    const v = R.v.root;
    if (R.t < 150) {
      // Katilin sağ omzunun arkası, katilin baktığı yöne doğru
      // Arkası duvara dönükse sırayla diğer açıları dene (sol omuz, yanlar, tepeden); en açık olanı seç
      const yaw = k.rotation.y;
      _a.copy(k.position).y += 1.6;
      const sin = Math.sin(yaw);
      const cos = Math.cos(yaw);
      let best = -1;
      for (const [bk, sd, up] of CAMS) {
        _d.set(sin * bk + cos * sd, up, cos * bk - sin * sd);
        const len = _d.length();
        _d.divideScalar(len);
        const wall = this.physics.raycast(_a, _d, len, this.exclude?.());
        const free = wall ? Math.max(0.35, wall.distance - 0.2) : len;
        if (free > best) {
          best = free;
          _b.copy(_a).addScaledVector(_d, free);
        }
        if (free >= len * 0.8) break; // yeterince açık: bu açı iyi
      }
      // Bakış: katilin önü ile kurban arasında (ikisi de kadrajda kalsın)
      _c.copy(v.position).y += 1.0;
      _a.set(k.position.x - Math.sin(yaw) * 4, k.position.y + 1.4, k.position.z - Math.cos(yaw) * 4);
      _c.lerp(_a, 0.45);
    } else {
      // Öldürmeden sonra: kurbanın yanına yaklaş, düşüşünü izle
      _a.copy(v.position).y += 0.6;
      _d.subVectors(k.position, v.position).setY(0);
      if (_d.lengthSq() < 0.01) _d.set(1, 0, 0);
      _d.normalize();
      _b.copy(v.position).addScaledVector(_d, 2.6);
      _b.x += _d.z * 1.2;
      _b.z -= _d.x * 1.2;
      _b.y += 1.5;
      const wall = this.physics.raycast(_a, _d.set(_b.x - _a.x, _b.y - _a.y, _b.z - _a.z).normalize(), _a.distanceTo(_b), this.exclude?.());
      if (wall) _b.copy(_a).addScaledVector(_d, Math.max(0.4, wall.distance - 0.2));
      _c.copy(_a);
    }
    if (!R.camPos) {
      R.camPos = _b.clone();
      R.look.copy(_c);
    }
    const kk = Math.min(1, dt * (R.t < 150 ? 6 : 2.5));
    R.camPos.lerp(_b, kk);
    R.look.lerp(_c, kk);
    cam.position.copy(R.camPos);
    cam.lookAt(R.look);
    cam.fov = 62;
    cam.updateProjectionMatrix();
  }

  stop() {
    const R = this.run;
    if (!R) return;
    R.k.dispose();
    R.v.dispose();
    this.run = null;
  }
}
