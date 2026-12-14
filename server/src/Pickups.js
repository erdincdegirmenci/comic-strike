import { WEAPONS, PLAYER, isEnemy } from '@comic-strike/shared/constants.js';
import { MSG } from '@comic-strike/shared/protocol.js';
import { ITEMS, POWER, BARREL } from '@comic-strike/shared/pickups.js';

const r2 = (v) => Math.round(v * 100) / 100;
const pickOne = (list) => list[Math.floor(Math.random() * list.length)];

/**
 * Haritaya yerleştirilmiş eşyalar (map.pickups) ve patlayıcı variller (map.barrels).
 * Mevcut mermi / can kutusu sistemini genişletir: aynı DROP / PICKUP mesajları, aynı "üstünden geçince al"
 * mantığı. Bir eşyayı ilk değen oyuncu alır (sunucu tek iş parçacığında sırayla dener: iki kişiye verilmez),
 * alınan eşya kendi noktasında RESPAWN süresi sonra yeniden (havuzdan rastgele seçilerek) çıkar.
 *
 * Toplanan silahlar o can için geçerlidir: oyuncu ölünce yere düşer, doğunca kendi seçtiği silahlara döner.
 * Zırh, kalkan, çift hasar, hız ve radar da ölünce biter.
 */
export class PickupSystem {
  constructor(room) {
    this.room = room;
    this.items = new Map(); // id -> {id, k, w, p, spot?, rare?, until?}
    this.timers = []; // [{at, spot}] yeniden çıkacak noktalar
    this.barrels = [];
    this.pending = []; // zincirleme patlayacak variller [{b, by, at}]
  }

  get map() {
    return this.room.map;
  }

  get spots() {
    return this.map.pickups ?? [];
  }

  /** Silah Yarışı'nda silah / bomba / mermi çıkmaz (herkes sıradaki silahla oynar) */
  allowed(spot) {
    if (this.map.arsenal) return false;
    if (this.room.gun) return spot.k === 'hp' || spot.k === 'hp2' || spot.k === 'armor' || spot.k === 'pu';
    return true;
  }

  start() {
    this.items.clear();
    this.timers.length = 0;
    this.pending.length = 0;
    this.spots.forEach((s, i) => this.allowed(s) && this.spawnSpot(i));
    this.barrels = (this.map.barrels ?? []).map((b) => ({ ...b, armed: true, readyAt: 0, lamp: null }));
    for (const b of this.barrels) b.lamp = this.add({ k: 'barrel', p: [b.c[0], b.max[1], b.c[2]] });
  }

  stop() {
    this.items.clear();
    this.timers.length = 0;
    this.pending.length = 0;
  }

  // ---------------- Eşya ekleme / kaldırma ----------------

  spawnSpot(i) {
    const s = this.spots[i];
    const w = s.pool?.length ? pickOne(s.pool) : undefined;
    const k = s.k === 'nade' ? 'w' : s.k === 'ammo' ? undefined : s.k;
    if (k === 'w' && !WEAPONS[w]) return;
    if (k === 'pu' && !POWER[w]) return;
    this.add({ k, w, p: s.p, spot: i, rare: !!s.rare });
  }

  add(it) {
    it.id = this.room.nextDropId++;
    this.items.set(it.id, it);
    this.room.emit(MSG.DROP, this.msg(it));
    return it;
  }

  msg(it) {
    const m = { id: it.id, p: it.p };
    if (it.k) m.k = it.k;
    if (it.w) m.w = it.w;
    if (it.rare) m.r = 1;
    return m;
  }

  /** Maç ortasında gelen oyuncuya yerdeki eşyaları gönder */
  send(socket) {
    for (const it of this.items.values()) socket.emit(MSG.DROP, this.msg(it));
  }

  remove(it, now, by = null) {
    this.items.delete(it.id);
    this.room.emit(MSG.PICKUP, { id: it.id, by });
    if (it.spot === undefined) return;
    const s = this.spots[it.spot];
    const R = ITEMS.RESPAWN;
    const wait = s.rare ? R.rare : s.k === 'nade' ? R.nade : (R[s.k] ?? R.w);
    this.timers.push({ at: now + wait, spot: it.spot });
  }

  // ---------------- Her tick ----------------

  update(now) {
    const room = this.room;
    for (let i = this.timers.length - 1; i >= 0; i--) {
      if (now < this.timers[i].at) continue;
      const { spot } = this.timers[i];
      this.timers.splice(i, 1);
      this.spawnSpot(spot);
    }
    for (let i = this.pending.length - 1; i >= 0; i--) {
      const e = this.pending[i];
      if (now < e.at) continue;
      this.pending.splice(i, 1);
      this.blow(e.b, e.by, now);
      if (room.state === 'ended') return;
    }
    for (const b of this.barrels) {
      if (b.armed || now < b.readyAt) continue;
      b.armed = true;
      b.lamp = this.add({ k: 'barrel', p: [b.c[0], b.max[1], b.c[2]] });
    }
    for (const it of [...this.items.values()]) {
      if (it.k === 'barrel') continue;
      if (it.until && now > it.until) {
        this.remove(it, now);
        continue;
      }
      for (const p of room.players.values()) {
        if (!p.alive || Math.hypot(p.pos[0] - it.p[0], p.pos[2] - it.p[2]) > ITEMS.RADIUS || Math.abs(p.pos[1] - it.p[1]) > ITEMS.HEIGHT) continue;
        const got = this.give(p, it, now);
        if (!got) continue; // bu oyuncunun işine yaramıyor (canı dolu vb.): sıradakine bak
        this.remove(it, now, p.id);
        p.socket.emit(MSG.PICKUP, { id: it.id, by: p.id, ...got });
        break;
      }
    }
    this.updateRadar(now);
  }

  // ---------------- Eşyanın etkisi ----------------

  /** Eşyayı oyuncuya uygula. İşine yaramıyorsa null, yaradıysa toplayana gidecek ek bilgi döner. */
  give(p, it, now) {
    switch (it.k) {
      case 'hp':
      case 'hp2': {
        if (p.hp >= PLAYER.MAX_HP) return null;
        p.hp = Math.min(PLAYER.MAX_HP, p.hp + (it.k === 'hp' ? ITEMS.HP_SMALL : ITEMS.HP_BIG));
        return { hp: p.hp };
      }
      case 'armor': {
        if ((p.armor ?? 0) >= ITEMS.ARMOR_MAX) return null;
        p.armor = Math.min(ITEMS.ARMOR_MAX, (p.armor ?? 0) + ITEMS.ARMOR);
        return { ar: p.armor };
      }
      case 'pu': {
        const def = POWER[it.w];
        p.pu = { ...(p.pu ?? {}), [it.w]: now + def.MS };
        if (it.w === 'radar') p.radarNext = now;
        return { pu: it.w, ms: def.MS };
      }
      case 'w':
        return this.giveWeapon(p, it.w);
      default: {
        // Mermi kutusu: ana silah ve tabancaya şarjör
        if (p.gunSet || p.arsenal) return null;
        const guns = [p.loadout.primary, p.loadout.pistol];
        if (!guns.some((g) => (p.reserve[g] ?? 0) < WEAPONS[g].RESERVE)) return null;
        for (const g of guns) p.reserve[g] = Math.min(WEAPONS[g].RESERVE, (p.reserve[g] ?? 0) + WEAPONS[g].MAG_SIZE * ITEMS.AMMO_MAGS);
        return { reserve: p.reserve };
      }
    }
  }

  /**
   * Silah / bomba: aynı kategorideki yuvaya (ana silah, tabanca, bomba) geçer. Aynı silah zaten eldeyse
   * mermisi / bombası dolar. Oyuncunun kendi seçimi baseLoadout'ta saklanır, doğunca geri gelir.
   */
  giveWeapon(p, id) {
    const w = WEAPONS[id];
    if (!w || p.gunSet || p.arsenal || !p.alive) return null;
    const l = p.loadout;
    const slot = w.cat === 'grenade' ? 'nade' : w.cat;
    if (slot !== 'primary' && slot !== 'pistol' && slot !== 'nade') return null;
    if (l[slot] === id) {
      if (slot === 'nade') {
        if ((p.nades[id] ?? 0) >= w.COUNT) return null;
        p.nades[id] = w.COUNT;
      } else {
        if ((p.ammo[id] ?? 0) >= w.MAG_SIZE && (p.reserve[id] ?? 0) >= (w.RESERVE ?? 0)) return null;
        p.ammo[id] = w.MAG_SIZE;
        p.reserve[id] = w.RESERVE ?? 0;
        if (p.weapon === id) p.reloadUntil = 0;
        p.socket.emit(MSG.AMMO, { w: id, ammo: p.ammo[id], res: p.reserve[id] });
        return { w: id };
      }
    } else {
      if (!p.baseLoadout) p.baseLoadout = { ...l };
      const old = l[slot];
      p.loadout = { ...l, [slot]: id };
      if (slot === 'nade') {
        delete p.nades[old];
        p.nades[id] = w.COUNT;
      } else {
        delete p.ammo[old];
        delete p.reserve[old];
        p.ammo[id] = w.MAG_SIZE;
        p.reserve[id] = w.RESERVE ?? 0;
      }
    }
    // İstemci yeni silahları eline alınca ana silahı çeker: sunucu da aynı silaha geçer
    p.weapon = p.loadout.primary;
    p.reloadUntil = 0;
    p.socket.emit(MSG.LOADOUT, { loadout: p.loadout, ammo: p.ammo, reserve: p.reserve, nades: p.nades, now: true, pick: id });
    return { w: id };
  }

  /** Doğuşta: zırh ve güçlendirmeler sıfırlanır (toplanan silahları Room.spawn geri alır) */
  onSpawn(p) {
    p.armor = 0;
    p.pu = null;
    p.radarNext = 0;
  }

  /** Ölen oyuncu topladığı silahları (kendi seçmediği ana silah / tabancayı) yere düşürür */
  onDeath(v, now) {
    const base = v.baseLoadout;
    v.armor = 0;
    v.pu = null;
    if (!base || v.pos[1] < this.map.bounds.minY + 1 || this.room.onPlatform(v.pos, now)) return;
    let n = 0;
    for (const slot of ['primary', 'pistol']) {
      const id = v.loadout[slot];
      if (id === base[slot] || !WEAPONS[id]) continue;
      const off = n++ * 0.7;
      this.add({ k: 'w', w: id, p: [r2(v.pos[0] + off), r2(v.pos[1]), r2(v.pos[2])], until: now + ITEMS.DROP_LIFE });
    }
  }

  /** Hasara güçlendirme ve zırh etkisi */
  modDamage(attacker, victim, dmg, now) {
    if (!(dmg > 0)) return dmg;
    let d = dmg;
    if (attacker !== victim && attacker.pu?.dd > now) d *= POWER.dd.MULT;
    if (victim.pu?.shield > now) d *= POWER.shield.TAKE;
    if (victim.armor > 0) {
      const a = Math.min(victim.armor, Math.round(d * ITEMS.ARMOR_ABSORB));
      victim.armor -= a;
      d -= a;
    }
    return Math.max(1, Math.round(d));
  }

  /** Hız güçlendirmesi: sunucu hareket kontrolü bu çarpanla gevşer (bitişte kısa gecikme payı) */
  speedMult(p, now) {
    return p.pu?.speed > now - 500 ? POWER.speed.MULT : 1;
  }

  /** Radar: süresince yakındaki rakipler belli aralıklarla toplayanın ekranında işaretlenir */
  updateRadar(now) {
    const R = POWER.radar;
    for (const p of this.room.players.values()) {
      if (!p.alive || !(p.pu?.radar > now) || now < (p.radarNext ?? 0)) continue;
      p.radarNext = now + R.EVERY;
      for (const o of this.room.players.values()) {
        if (!o.alive || !isEnemy(o, p)) continue;
        if (Math.hypot(o.pos[0] - p.pos[0], o.pos[2] - p.pos[2]) > R.RANGE) continue;
        p.socket.emit(MSG.MARKED, { id: o.id, p: [r2(o.pos[0]), r2(o.pos[1] + 1.1), r2(o.pos[2])], e: 1 });
      }
    }
  }

  // ---------------- Patlayıcı variller ----------------

  /** Atış bir varile çarptıysa patlat (true döner) */
  onShot(p, hit, now) {
    if (hit.player || !this.barrels.length) return false;
    const [x, y, z] = hit.point;
    const E = 0.08;
    for (const b of this.barrels) {
      if (!b.armed) continue;
      if (x < b.min[0] - E || x > b.max[0] + E || y < b.min[1] - E || y > b.max[1] + E || z < b.min[2] - E || z > b.max[2] + E) continue;
      this.blow(b, p, now);
      return true;
    }
    return false;
  }

  /** Bir patlama yakındaki dolu varilleri de (kısa gecikmeyle, zincirleme) patlatır */
  onExplosion(center, radius, attacker, now) {
    for (const b of this.barrels) {
      if (!b.armed || this.pending.some((e) => e.b === b)) continue;
      const d = Math.hypot(b.c[0] - center[0], b.c[1] + 0.55 - center[1], b.c[2] - center[2]);
      if (d < radius * 0.8) this.pending.push({ b, by: attacker, at: now + BARREL.CHAIN_DELAY });
    }
  }

  blow(b, by, now) {
    if (!b.armed) return;
    b.armed = false;
    b.readyAt = now + BARREL.RESPAWN;
    if (b.lamp) this.remove(b.lamp, now);
    b.lamp = null;
    // Patlama varilin üstünde: merkez varilin içinde olursa duvar kontrolü varilin kendisine takılır
    this.room.explode({ g: 0, t: 'he', by, sim: { p: [b.c[0], b.max[1] + 0.02, b.c[2]] } }, now);
  }
}
