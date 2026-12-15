import { WEAPONS } from '@comic-strike/shared/constants.js';
import { MSG } from '@comic-strike/shared/protocol.js';
import { castShot } from './HitScan.js';

const W = WEAPONS.bug;
const r2 = (v) => Math.round(v * 100) / 100;
const STEP_UP = 0.45; // böcek bu kadar yüksek basamağa tırmanabilir
const DROP = 0.8; // bundan derin kenardan aşağı inmez (uçurumdan düşmesin)
const SYNC_MS = 100; // konumlar saniyede 10 kez yollanır
const SEEK_MS = 300; // hedef bu aralıkla yeniden seçilir
const CHASE_MS = 2500; // gözden kaybolan rakip bu kadar süre daha kovalanır

/**
 * Böcek (CHAOS haritasında yerden toplanan bomba türü).
 * Atılan böcek bombası FUSE sonra yere iner ve burada bir "böcek"e dönüşür: yerde yürür, en yakın rakibe
 * koşar ve ısırır. Rakipler onu bir hedef olarak vurabilir (Room.fakeTargets → castShot'ta küçük kutu).
 */
export class BugSystem {
  constructor(room) {
    this.room = room;
    this.bugs = new Map(); // id -> böcek
    this.lastSync = 0;
  }

  clear() {
    this.bugs.clear();
  }

  /** (x, z) noktasında yTop'un altındaki en yüksek zemin (yoksa null) */
  groundAt(solids, x, yTop, z) {
    let g = null;
    for (const b of solids) {
      if (x < b.min[0] || x > b.max[0] || z < b.min[2] || z > b.max[2]) continue;
      if (b.max[1] <= yTop && (g === null || b.max[1] > g)) g = b.max[1];
    }
    return g;
  }

  /** Böceğin gövdesi (x, y, z)'de bir duvara giriyor mu */
  blocked(solids, x, y, z) {
    const h = W.HALF * 0.6;
    for (const b of solids) {
      if (x + h <= b.min[0] || x - h >= b.max[0] || z + h <= b.min[2] || z - h >= b.max[2]) continue;
      if (y + 0.05 < b.max[1] && y + W.HEIGHT > b.min[1]) return true;
    }
    return false;
  }

  /** Böcek bombası yere indi: böceği oluştur */
  hatch(g, now) {
    const room = this.room;
    const owner = g.by;
    if (room.state !== 'playing' || !room.players.has(owner.id)) return;
    const solids = room.solidsAt(now);
    const [x, y, z] = g.sim.p;
    const ground = this.groundAt(solids, x, y + 0.3, z);
    if (ground === null) return;
    const mine = [...this.bugs.values()].filter((b) => b.owner === owner);
    while (mine.length >= W.MAX_ACTIVE) this.remove(mine.shift());
    const b = {
      id: g.g, owner, team: owner.team, pos: [x, ground, z], yaw: owner.yaw, hp: W.HP, until: now + W.LIFETIME,
      nextBite: 0, nextSeek: 0, target: null, seenAt: 0, isBug: true, alive: true, crouching: false,
    };
    this.bugs.set(b.id, b);
    room.emit(MSG.BUG, this.info(b));
  }

  info(b) {
    return { id: b.id, o: b.owner.id, tm: b.team, p: b.pos.map(r2), yaw: r2(b.yaw), hp: b.hp };
  }

  /** Maç ortasında gelen oyuncuya yerdeki böcekleri gönder */
  send(socket) {
    for (const b of this.bugs.values()) socket.emit(MSG.BUG, this.info(b));
  }

  /** Ayrılan oyuncunun böcekleri ölür */
  removeOwner(p) {
    for (const b of [...this.bugs.values()]) if (b.owner === p) this.remove(b);
  }

  /** p'nin vurabileceği böcekler (castShot hedefi olarak küçük kutu) */
  targetsFor(p) {
    const out = [];
    for (const b of this.bugs.values()) {
      if (b.owner === p || !this.room.canHurt(p, b)) continue;
      const [x, y, z] = b.pos;
      out.push({ player: b, pos: b.pos, crouch: false, box: { min: [x - W.HALF, y, z - W.HALF], max: [x + W.HALF, y + W.HEIGHT, z + W.HALF] } });
    }
    return out;
  }

  /** Böcek vuruldu */
  damage(b, attacker, dmg, point) {
    if (!this.bugs.has(b.id)) return;
    b.hp -= dmg;
    const killed = b.hp <= 0;
    attacker.socket.emit(MSG.HIT, { v: `bug-${b.id}`, d: dmg, h: false, k: false, pt: point ?? [r2(b.pos[0]), r2(b.pos[1] + 0.3), r2(b.pos[2])] });
    if (killed) this.remove(b, attacker);
  }

  remove(b, by = null) {
    if (this.bugs.delete(b.id)) this.room.emit(MSG.BUG_END, { id: b.id, by: by?.id ?? null, p: b.pos.map(r2) });
  }

  /** Patlama alanındaki böcekler ölür */
  onExplosion(center, radius, attacker) {
    for (const b of [...this.bugs.values()]) {
      if (b.owner === attacker || !this.room.canHurt(attacker, b)) continue;
      if (Math.hypot(b.pos[0] - center[0], b.pos[1] + 0.2 - center[1], b.pos[2] - center[2]) < radius) this.remove(b, attacker);
    }
  }

  /** En yakın, görünen, ısırılabilir rakip */
  findTarget(b, solids, now) {
    const room = this.room;
    let best = null;
    let bestD = W.SEEK;
    const eye = [b.pos[0], b.pos[1] + 0.3, b.pos[2]];
    for (const v of room.players.values()) {
      if (!v.alive || !room.canHurt(b.owner, v) || now < v.protectedUntil) continue;
      if (Math.abs(v.pos[1] - b.pos[1]) > 1.6) continue; // başka kattaki rakibi kovalamaz
      const d = Math.hypot(v.pos[0] - b.pos[0], v.pos[2] - b.pos[2]);
      if (d >= bestD) continue;
      const to = [v.pos[0] - eye[0], v.pos[1] + 0.6 - eye[1], v.pos[2] - eye[2]];
      const len = Math.hypot(...to);
      if (len > 0.05 && castShot(eye, to.map((c) => c / len), solids, [], len).distance < len - 0.05) continue;
      best = v;
      bestD = d;
    }
    return best;
  }

  /** (x, z)'ye yürüyebilir mi: zemin var, basamak tırmanılabilir, kenar çok derin değil, duvar yok */
  tryStep(b, solids, x, z) {
    const y = b.pos[1];
    const ground = this.groundAt(solids, x, y + STEP_UP, z);
    if (ground === null || ground < y - DROP || this.blocked(solids, x, ground, z)) return false;
    b.pos[0] = x;
    b.pos[1] = ground;
    b.pos[2] = z;
    return true;
  }

  update(now, dt) {
    const room = this.room;
    if (!this.bugs.size) return;
    const solids = room.solidsAt(now);
    for (const b of [...this.bugs.values()]) {
      if (now >= b.until || !room.players.has(b.owner.id)) {
        this.remove(b);
        continue;
      }
      if (now >= b.nextSeek || (b.target && !b.target.alive)) {
        b.nextSeek = now + SEEK_MS;
        const seen = this.findTarget(b, solids, now);
        if (seen) {
          b.target = seen;
          b.seenAt = now;
        } else if (!b.target?.alive || now - b.seenAt > CHASE_MS) b.target = null; // köşeyi dönen rakibi bir süre daha kovalar
      }
      const v = b.target;
      if (!v || !v.alive) continue;
      const dx = v.pos[0] - b.pos[0];
      const dz = v.pos[2] - b.pos[2];
      const d = Math.hypot(dx, dz);
      if (d > 0.01) b.yaw = Math.atan2(-dx, -dz); // istemciyle aynı: ileri = -Z
      const touching = d <= W.BITE_RANGE + 0.35 && v.pos[1] - b.pos[1] < 1.2 && b.pos[1] - v.pos[1] < 0.6;
      if (touching) {
        if (now < b.nextBite) continue;
        b.nextBite = now + W.BITE_EVERY;
        const dmg = W.BITE_MIN + Math.floor(Math.random() * (W.BITE_MAX - W.BITE_MIN + 1));
        room.applyDamage(b.owner, v, false, [r2(v.pos[0]), r2(v.pos[1] + 0.4), r2(v.pos[2])], now, dmg, 'bug', b.pos.map(r2));
        if (room.state === 'ended') return;
        continue;
      }
      const step = Math.min(W.SPEED * dt, d - W.BITE_RANGE);
      if (step <= 0) continue;
      const ux = dx / d;
      const uz = dz / d;
      // Önce dosdoğru, takılırsa eksen eksen kay (duvar dibinde ilerleyebilsin)
      if (!this.tryStep(b, solids, b.pos[0] + ux * step, b.pos[2] + uz * step)) {
        if (!(Math.abs(ux) > 0.2 && this.tryStep(b, solids, b.pos[0] + Math.sign(ux) * step, b.pos[2])))
          if (Math.abs(uz) > 0.2) this.tryStep(b, solids, b.pos[0], b.pos[2] + Math.sign(uz) * step);
      }
    }
    if (now - this.lastSync >= SYNC_MS) {
      this.lastSync = now;
      room.emit(MSG.BUGS, { b: [...this.bugs.values()].map((b) => [b.id, r2(b.pos[0]), r2(b.pos[1]), r2(b.pos[2]), r2(b.yaw)]) });
    }
  }
}
