import { FLAG, WEAPON_ORDER, REPLAY } from '@comic-strike/shared/constants.js';

const r2 = (v) => Math.round(v * 100) / 100;
const r3 = (v) => Math.round(v * 1000) / 1000;

/**
 * Maç sonu "EN İYİ ÖLDÜRME" tekrarı.
 * Maç boyunca her tick'te bütün oyuncuların konumu kısa bir halka tampona yazılır (son BUFFER ms).
 * Her öldürmeye bir "gösteri puanı" verilir (kafadan, uzak mesafe, art arda öldürme, intikam, bıçak, havada…).
 * En yüksek puanlı öldürmenin KILL'den önceki BEFORE ms'si ve sonraki AFTER ms'si (sadece katil ve kurban)
 * saklanır ve maç sonunda MATCH_END ile istemcilere gönderilir; istemci bunu sinematik kamerayla oynatır.
 */
export class KillReplay {
  constructor(room) {
    this.room = room;
    this.reset();
  }

  reset() {
    this.frames = []; // [{t, p: Map(id -> [x, y, z, yaw, pitch, flags, weaponIdx, alive])}]
    this.best = null; // kaydedilmiş en iyi öldürme
    this.pending = null; // AFTER ms sonra kaydedilecek aday
  }

  /** Her tick: oyuncuların o anki durumu */
  record(now) {
    const p = new Map();
    for (const o of this.room.players.values()) {
      p.set(o.id, [r2(o.pos[0]), r2(o.pos[1]), r2(o.pos[2]), r3(o.yaw), r3(o.pitch), o.flags & (FLAG.CROUCH | FLAG.AIR | FLAG.MOVING), WEAPON_ORDER.indexOf(o.weapon), o.alive ? 1 : 0]);
    }
    this.frames.push({ t: now, p });
    while (this.frames.length > 2 && this.frames[0].t < now - REPLAY.BUFFER) this.frames.shift();
    if (this.pending && now >= this.pending.killT + REPLAY.AFTER) this.capture();
  }

  /** Öldürmenin gösteri puanı */
  rate(k) {
    let s = 1;
    if (k.head) s += 2;
    s += Math.min(k.dist, 60) / 12;
    if (k.multi > 1) s += (k.multi - 1) * 2.5;
    if (k.revenge) s += 1.5;
    if (k.weapon === 'knife') s += 2.5;
    if (k.weapon === 'bow' || k.weapon === 'bug' || k.weapon === 'bouncer') s += 1;
    if (k.air) s += 1.5;
    if (k.streak >= 5) s += 1;
    return s;
  }

  /** Room.applyDamage her rakip öldürmede çağırır */
  onKill(attacker, victim, head, weapon, now, extra = {}) {
    if (attacker === victim) return;
    const dist = Math.hypot(attacker.pos[0] - victim.pos[0], attacker.pos[1] - victim.pos[1], attacker.pos[2] - victim.pos[2]);
    const k = {
      k: attacker.id, v: victim.id, head: !!head, weapon, dist, killT: now,
      multi: extra.multi ?? 1, revenge: !!extra.revenge, streak: extra.streak ?? 0, air: (attacker.flags & FLAG.AIR) !== 0,
    };
    k.score = this.rate(k);
    if (this.best && this.best.score >= k.score) return;
    if (this.pending && this.pending.score >= k.score) return;
    if (this.pending) this.capture(); // öncekini hemen kaydet, sonra yenisini bekle
    if (this.best && this.best.score >= k.score) return;
    k.names = { k: attacker.name, v: victim.name };
    k.chars = { k: attacker.char, v: victim.char };
    k.teams = { k: attacker.team, v: victim.team };
    this.pending = k;
  }

  /** Bekleyen adayın karelerini tampondan kes ve "en iyi" olarak sakla */
  capture() {
    const k = this.pending;
    this.pending = null;
    if (!k) return;
    const from = k.killT - REPLAY.BEFORE;
    const to = k.killT + REPLAY.AFTER;
    const frames = [];
    for (const f of this.frames) {
      if (f.t < from || f.t > to) continue;
      const a = f.p.get(k.k);
      const b = f.p.get(k.v);
      if (a && b) frames.push([f.t - k.killT, a, b]);
    }
    if (frames.length < 4) return;
    this.best = {
      score: Math.round(k.score * 10) / 10, k: k.k, v: k.v, kn: k.names.k, vn: k.names.v, kc: k.chars.k, vc: k.chars.v,
      kt: k.teams.k, vt: k.teams.v, w: k.weapon, h: k.head ? 1 : 0, d: Math.round(k.dist), mk: k.multi, rv: k.revenge ? 1 : 0, frames,
    };
  }

  /** Maç sonu: en iyi öldürme (yoksa null) */
  result() {
    if (this.pending) this.capture();
    return this.best;
  }
}
