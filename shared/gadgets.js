// Harita düzenekleri (NEO-İST Fabrika): hareketli platformlar, yürüyen bantlar, robot kollar, lazer kapılar,
// portallar, kırılabilir cam, dev mech, taret, hack terminali, otomat ve EMP.
// Zamana bağlı her şey (platform konumu, kol inişi, lazer açık/kapalı) sadece sunucu saatinden hesaplanır:
// sunucu ve istemci aynı kodu çalıştırır, konumları ağdan göndermeye gerek kalmaz (tren ile aynı fikir).
// Olaya bağlı durumlar (EMP, kırık cam, taret, hack, mech uyanma anı) sunucudan MAP_STATE ile gelir.

export const ARM = { PERIOD: 4200, WARN: 1000, DROP: 260, HOLD: 520, RISE: 700, DAMAGE: 45, R: 1.25 };
export const LASER = { ON: 2600, OFF: 2400, DAMAGE: 25, TICK: 450 };
export const TURRET = { HP: 160, RANGE: 17, INTERVAL: 700, DAMAGE: 6, RESPAWN: 30000, HACK_TIME: 2500, HACK_FOR: 25000, HACK_R: 1.8 };
export const EMP = { FIRST: 70000, EVERY: 110000, DURATION: 15000, WARN: 4000 };
export const MECH = { AWAKE_LAST: 60000, SPEED: 1.5, STEP: 800, STOMP: 80, STOMP_R: 2.2, CRUSH: 30 };
export const VEND = { COOLDOWN: 20000, HEAL: 50, LIFE: 25000 };
export const GLASS = { RESPAWN: 25000 };
export const PORTAL = { COOLDOWN: 1500 };
// Üretim hatası alarmı: fabrikadan herkese saldıran robotlar çıkar (EMP'de donarlar)
export const ALARM = { FIRST: 35000, EVERY: 100000, DURATION: 35000, HP: 45, SPEED: 2.4, SIGHT: 24, RANGE: 15, INTERVAL: 1100, DAMAGE: 6, ACCURACY: 0.65, R: 0.45 };
// Gece çökmesi: maç başında alacakaranlık, mech uyanınca tam gece
export const NIGHT = { MAX: 0.55, FULL: 0.68 };

const smooth = (k) => k * k * (3 - 2 * k);

// ---------------- Hareketli platformlar ----------------
// m = { id, path: [[x,y,z], ...], speed, dwell, phase (sn), parts: [{min, max, color, deco}], deck: {x0,x1,z0,z1,y} }
// Platform yol üzerinde uçtan uca gidip gelir, uçlarda dwell sn bekler. parts / deck yerel koordinatlı.

function pathLen(m) {
  if (m._len !== undefined) return m._len;
  let L = 0;
  for (let i = 1; i < m.path.length; i++) {
    const a = m.path[i - 1];
    const b = m.path[i];
    L += Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  }
  m._len = L;
  return L;
}

/** t (ms, sunucu saati) anında platformun konumu [x, y, z] */
export function moverPos(m, t) {
  const L = pathLen(m);
  const travel = L / m.speed;
  const leg = m.dwell + travel;
  let s = (t / 1000 + (m.phase ?? 0)) % (leg * 2);
  if (s < 0) s += leg * 2;
  const back = s >= leg;
  if (back) s -= leg;
  const k = smooth(Math.max(0, Math.min(1, (s - m.dwell) / travel)));
  let d = (back ? 1 - k : k) * L;
  for (let i = 1; i < m.path.length; i++) {
    const a = m.path[i - 1];
    const b = m.path[i];
    const seg = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    if (d <= seg || i === m.path.length - 1) {
      const f = seg > 0 ? Math.min(1, d / seg) : 0;
      return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f];
    }
    d -= seg;
  }
  return m.path[0].slice();
}

/** Platformun t anındaki katı kutuları */
export function moverSolids(m, t) {
  const [x, y, z] = moverPos(m, t);
  const out = [];
  for (const p of m.parts) {
    if (p.deco) continue;
    out.push({ min: [x + p.min[0], y + p.min[1], z + p.min[2]], max: [x + p.max[0], y + p.max[1], z + p.max[2]] });
  }
  return out;
}

/** pos (ayak noktası) t anında platformun üstünde mi */
export function onMover(m, pos, t) {
  const [x, y, z] = moverPos(m, t);
  const d = m.deck;
  const u = pos[0] - x;
  const v = pos[2] - z;
  const h = pos[1] - (y + d.y);
  return u > d.x0 - 0.35 && u < d.x1 + 0.35 && v > d.z0 - 0.35 && v < d.z1 + 0.35 && h > -0.45 && h < 1.3;
}

// ---------------- Yürüyen bantlar ----------------
// belt = { min, max, v: [vx, vz] } → bandın üstünde duran oyuncu v hızıyla taşınır

export function onBelt(b, pos) {
  return pos[0] > b.min[0] && pos[0] < b.max[0] && pos[2] > b.min[2] && pos[2] < b.max[2] && Math.abs(pos[1] - b.max[1]) < 0.3;
}

// ---------------- Taşıma: platform + bant ----------------

/** t0 → t1 arasında pos'taki oyuncunun platform/bantla birlikte ne kadar kayacağı [dx, dy, dz] */
export function carryOf(map, pos, t0, t1) {
  const g = map.gadgets;
  if (!g) return null;
  for (const m of g.movers ?? []) {
    if (!onMover(m, pos, t0)) continue;
    const a = moverPos(m, t0);
    const b = moverPos(m, t1);
    return [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  }
  const dt = Math.max(0, Math.min(0.25, (t1 - t0) / 1000));
  for (const b of g.belts ?? []) {
    if (onBelt(b, pos)) return [b.v[0] * dt, 0, b.v[1] * dt];
  }
  return null;
}

/** Oyuncu herhangi bir platformda / bantta mı → sunucu hareket kontrolüne eklenecek hız payı (m/sn) */
export function rideSpeed(map, pos, t) {
  const g = map.gadgets;
  if (!g) return 0;
  for (const m of g.movers ?? []) if (onMover(m, pos, t)) return m.speed;
  for (const b of g.belts ?? []) if (onBelt(b, pos)) return Math.hypot(b.v[0], b.v[1]);
  return 0;
}

// ---------------- Robot kollar ----------------
// arm = { x, z, top, floor, phase (ms) } → kafa top yüksekliğinden floor'a iner

/** Kolun inme oranı 0 (yukarıda) .. 1 (yerde) ve uyarı ışığı */
export function armState(a, t) {
  const s = (((t + (a.phase ?? 0)) % ARM.PERIOD) + ARM.PERIOD) % ARM.PERIOD;
  const idle = ARM.PERIOD - ARM.WARN - ARM.DROP - ARM.HOLD - ARM.RISE;
  if (s < idle) return { k: 0, warn: false, slam: false };
  let u = s - idle;
  if (u < ARM.WARN) return { k: 0, warn: true, slam: false };
  u -= ARM.WARN;
  if (u < ARM.DROP) return { k: (u / ARM.DROP) ** 2, warn: true, slam: false };
  u -= ARM.DROP;
  if (u < ARM.HOLD) return { k: 1, warn: true, slam: true };
  u -= ARM.HOLD;
  return { k: 1 - smooth(u / ARM.RISE), warn: false, slam: false };
}

/** Kolun bu inişinin sıra numarası (aynı inişte iki kez hasar vermemek için) */
export const armCycle = (a, t) => Math.floor((t + (a.phase ?? 0)) / ARM.PERIOD);

// ---------------- Lazer kapılar ----------------
// laser = { min, max, phase (ms) }

export function laserOn(l, t, emp = false) {
  if (emp) return false;
  const P = LASER.ON + LASER.OFF;
  const s = (((t + (l.phase ?? 0)) % P) + P) % P;
  return s < LASER.ON;
}

/** Lazer kapısının açılıp kapanmasına kalan ms (< 600 ise uyarı titreşimi) */
export function laserLeft(l, t) {
  const P = LASER.ON + LASER.OFF;
  const s = (((t + (l.phase ?? 0)) % P) + P) % P;
  return s < LASER.ON ? LASER.ON - s : P - s;
}

export function inBox(b, pos, h = 1.8, r = 0.35) {
  return pos[0] + r > b.min[0] && pos[0] - r < b.max[0] && pos[2] + r > b.min[2] && pos[2] - r < b.max[2] && pos[1] + h > b.min[1] && pos[1] < b.max[1];
}

// ---------------- Portallar ----------------
// portal = { c: [x,y,z], r, to: [x,y,z], yaw, color }

export function portalAt(map, pos) {
  for (const p of map.gadgets?.portals ?? []) {
    if (Math.hypot(pos[0] - p.c[0], pos[2] - p.c[2]) < p.r && pos[1] > p.c[1] - 0.3 && pos[1] < p.c[1] + 1.6) return p;
  }
  return null;
}

// ---------------- Dev mech ----------------
// mech = { sleep: [x, z, yaw], loop: [[x,z], ...] (kapalı yol) }
// Gövde iki bacağın üstünde yüksekte durur: altından yürünerek geçilir, bacaklar katıdır.

export const MECH_SHAPE = {
  LEG_W: 1.3, // bacak kalınlığı
  LEG_GAP: 1.9, // bacak merkezinin gövde merkezine uzaklığı (yana)
  HIP: 3.0, // gövdenin altı (oyuncu altından yürüyerek geçer)
  BODY: [5.0, 2.2, 3.2], // gövde (genişlik, yükseklik, derinlik)
  HEAD: [2.0, 1.0, 1.6],
  STRIDE: 1.1, // adım genişliği (ileri-geri)
};

function loopLen(mech) {
  if (mech._len !== undefined) return mech._len;
  let L = 0;
  const n = mech.loop.length;
  for (let i = 0; i < n; i++) {
    const a = mech.loop[i];
    const b = mech.loop[(i + 1) % n];
    L += Math.hypot(b[0] - a[0], b[1] - a[1]);
  }
  mech._len = L;
  return L;
}

/** Mech durumu: { x, z, yaw, awake, phase (adım evresi 0..1), foot (inen ayak -1/1 veya 0) } */
export function mechState(mech, t, wakeAt) {
  if (!wakeAt || t < wakeAt) return { x: mech.sleep[0], z: mech.sleep[1], yaw: mech.sleep[2], awake: false, phase: 0, step: -1 };
  const walked = ((t - wakeAt) / 1000) * MECH.SPEED;
  // Uyanınca önce bulunduğu yerden döngünün ilk noktasına yürür
  const s0 = mech.loop[0];
  const toStart = Math.hypot(s0[0] - mech.sleep[0], s0[1] - mech.sleep[1]);
  let x;
  let z;
  let dx;
  let dz;
  if (walked < toStart) {
    const f = walked / toStart;
    x = mech.sleep[0] + (s0[0] - mech.sleep[0]) * f;
    z = mech.sleep[1] + (s0[1] - mech.sleep[1]) * f;
    dx = s0[0] - mech.sleep[0];
    dz = s0[1] - mech.sleep[1];
  } else {
    const L = loopLen(mech);
    let d = (walked - toStart) % L;
    const n = mech.loop.length;
    for (let i = 0; i < n; i++) {
      const a = mech.loop[i];
      const b = mech.loop[(i + 1) % n];
      const seg = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (d <= seg || i === n - 1) {
        const f = seg > 0 ? Math.min(1, d / seg) : 0;
        x = a[0] + (b[0] - a[0]) * f;
        z = a[1] + (b[1] - a[1]) * f;
        dx = b[0] - a[0];
        dz = b[1] - a[1];
        break;
      }
      d -= seg;
    }
  }
  const stepT = (t - wakeAt) / MECH.STEP;
  return { x, z, yaw: Math.atan2(dx, dz), awake: true, phase: stepT % 1, step: Math.floor(stepT) };
}

/** Bacakların dünya konumu: [[x, z, kalkma yüksekliği], [x, z, h]] (sol, sağ) */
export function mechFeet(s) {
  const S = MECH_SHAPE;
  const fx = Math.sin(s.yaw);
  const fz = Math.cos(s.yaw);
  const rx = fz;
  const rz = -fx;
  const out = [];
  // Her adımda bir bacak havada öne gider, diğeri yere basılı kalır (gövdeye göre geriye kayar)
  const swing = s.step % 2 === 0 ? -1 : 1;
  for (const side of [-1, 1]) {
    let fwd = 0;
    let lift = 0;
    if (s.awake) {
      const air = side === swing;
      fwd = (air ? s.phase - 0.5 : 0.5 - s.phase) * S.STRIDE;
      lift = air ? Math.sin(s.phase * Math.PI) * 0.9 : 0;
    }
    out.push([s.x + rx * side * S.LEG_GAP + fx * fwd, s.z + rz * side * S.LEG_GAP + fz * fwd, lift]);
  }
  return out;
}

/** Mech'in katı kutuları (bacaklar + gövde; dönüş yaklaşık: kutular eksen hizalı) */
export function mechSolids(mech, t, wakeAt) {
  const s = mechState(mech, t, wakeAt);
  const S = MECH_SHAPE;
  const h = S.LEG_W / 2;
  const out = [];
  for (const [x, z, lift] of mechFeet(s)) out.push({ min: [x - h, lift, z - h], max: [x + h, S.HIP + 0.3, z + h] });
  // Gövde eksen hizalı yaklaşık kutu (dönüşe göre genişlik/derinlik karışır)
  const c = Math.abs(Math.cos(s.yaw));
  const sn = Math.abs(Math.sin(s.yaw));
  const [bw, bh, bd] = S.BODY;
  const hw = (bw * c + bd * sn) / 2;
  const hd = (bw * sn + bd * c) / 2;
  out.push({ min: [s.x - hw, S.HIP, s.z - hd], max: [s.x + hw, S.HIP + bh, s.z + hd] });
  return out;
}

// ---------------- Tüm hareketli / durumlu katılar ----------------

/**
 * t anında statik harita kutularına eklenecek katılar: platformlar, sağlam camlar, mech.
 * st = { broken: Set(cam id), wakeAt }
 */
export function gadgetSolids(map, t, st = {}) {
  const g = map.gadgets;
  if (!g) return [];
  const out = [];
  for (const m of g.movers ?? []) out.push(...moverSolids(m, t));
  for (const gl of g.glass ?? []) if (!st.broken?.has(gl.id)) out.push({ min: gl.min, max: gl.max });
  if (g.mech) out.push(...mechSolids(g.mech, t, st.wakeAt));
  return out;
}

/** Üretim hatası alarmı penceresi (EMP ile aynı mantık) */
export function alarmWindow(playStart, now) {
  if (now < playStart + ALARM.FIRST) return { on: false, next: playStart + ALARM.FIRST };
  const s = now - (playStart + ALARM.FIRST);
  const k = Math.floor(s / ALARM.EVERY);
  const start = playStart + ALARM.FIRST + k * ALARM.EVERY;
  return { on: now < start + ALARM.DURATION, next: start + ALARM.EVERY, end: start + ALARM.DURATION };
}

/** Gece oranı 0 (alacakaranlık) .. 1 (tam gece): maç başından mech'in uyanmasına kadar artar */
export function nightLevel(start, wake, t) {
  if (!start || !wake || wake <= start) return 0;
  if (t >= wake) return 1;
  const k = Math.max(0, Math.min(1, (t - start) / (wake - start)));
  return k * k * (3 - 2 * k);
}

/** EMP: maç başından itibaren zamanlanır (sunucu durumu yayınlar, istemci sadece gösterir) */
export function empWindow(playStart, now) {
  if (now < playStart + EMP.FIRST - EMP.WARN) return { on: false, warn: false, next: playStart + EMP.FIRST };
  const s = now - (playStart + EMP.FIRST);
  const k = Math.floor((s + EMP.WARN) / EMP.EVERY);
  const start = playStart + EMP.FIRST + k * EMP.EVERY;
  return { on: now >= start && now < start + EMP.DURATION, warn: now < start && now >= start - EMP.WARN, next: start, end: start + EMP.DURATION };
}
