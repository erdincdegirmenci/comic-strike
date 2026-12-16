import { HITBOX } from '@comic-strike/shared/constants.js';

/** Işın - kutu kesişimi. Mesafeyi döner, kesişme yoksa -1. dir normalize olmalı. */
export function rayAABB(o, d, min, max, maxT) {
  let tmin = 0;
  let tmax = maxT;
  for (let i = 0; i < 3; i++) {
    if (Math.abs(d[i]) < 1e-9) {
      if (o[i] < min[i] || o[i] > max[i]) return -1;
    } else {
      const inv = 1 / d[i];
      let t1 = (min[i] - o[i]) * inv;
      let t2 = (max[i] - o[i]) * inv;
      if (t1 > t2) [t1, t2] = [t2, t1];
      if (t1 > tmin) tmin = t1;
      if (t2 < tmax) tmax = t2;
      if (tmin > tmax) return -1;
    }
  }
  return tmin;
}

/** Işın - küre kesişimi. */
export function raySphere(o, d, c, r, maxT) {
  const ox = o[0] - c[0];
  const oy = o[1] - c[1];
  const oz = o[2] - c[2];
  const b = ox * d[0] + oy * d[1] + oz * d[2];
  const cc = ox * ox + oy * oy + oz * oz - r * r;
  const disc = b * b - cc;
  if (disc < 0) return -1;
  const t = -b - Math.sqrt(disc);
  if (t < 0 || t > maxT) return -1;
  return t;
}

/**
 * Bir atışın neye çarptığını bulur.
 * targets: [{ player, pos:[x,y,z], crouch?, box?:{min,max} }] (pozisyonlar geri sarılmış olmalı; box varsa sadece o kutu)
 * pad: oyuncu isabet kutularını bu kadar büyütür (kalın mermi, ör. pompalı saçması). Duvarlar etkilenmez.
 */
export function castShot(origin, dir, solids, targets, range, pad = 0) {
  let best = range;
  let player = null;
  let head = false;
  let leg = false;

  for (const b of solids) {
    const t = rayAABB(origin, dir, b.min, b.max, best);
    if (t >= 0 && t < best) best = t;
  }

  for (const { player: p, pos, crouch, box } of targets) {
    if (box) {
      // Küçük hedef (ör. böcek): kafa / bacak yok, tek kutu
      const tb = rayAABB(origin, dir, [box.min[0] - pad, box.min[1], box.min[2] - pad], [box.max[0] + pad, box.max[1] + pad, box.max[2] + pad], best);
      if (tb >= 0 && tb < best) {
        best = tb;
        player = p;
        head = false;
        leg = false;
      }
      continue;
    }
    const headY = crouch ? HITBOX.CROUCH_HEAD_Y : HITBOX.HEAD_Y;
    const bodyTop = crouch ? HITBOX.CROUCH_BODY_TOP : HITBOX.BODY_TOP;
    const hc = [pos[0], pos[1] + headY, pos[2]];
    const th = raySphere(origin, dir, hc, HITBOX.HEAD_R + pad, best);
    if (th >= 0 && th < best) {
      best = th;
      player = p;
      head = true;
      leg = false;
    }
    const half = HITBOX.BODY_HALF + pad;
    const bmin = [pos[0] - half, pos[1], pos[2] - half];
    const bmax = [pos[0] + half, pos[1] + bodyTop, pos[2] + half];
    const tb = rayAABB(origin, dir, bmin, bmax, best);
    if (tb >= 0 && tb < best) {
      best = tb;
      player = p;
      head = false;
      // Gövde kutusunun alt kısmı bacak sayılır (daha az hasar)
      const hy = origin[1] + dir[1] * tb - pos[1];
      leg = hy < (crouch ? HITBOX.CROUCH_LEG_TOP : HITBOX.LEG_TOP);
    }
  }

  const point = [origin[0] + dir[0] * best, origin[1] + dir[1] * best, origin[2] + dir[2] * best];
  return { player, head, leg, point, distance: best };
}

/**
 * Işının çarptığı noktadaki duvarın yüzey normali (çarpılan kutunun en yakın yüzü). Bulamazsa null.
 * Lazerin sekmesi için: nokta castShot'un döndürdüğü çarpma noktasıdır.
 */
export function surfaceNormal(point, solids, eps = 0.03) {
  let best = null;
  let bd = Infinity;
  for (const b of solids) {
    if (point[0] < b.min[0] - eps || point[0] > b.max[0] + eps || point[1] < b.min[1] - eps || point[1] > b.max[1] + eps || point[2] < b.min[2] - eps || point[2] > b.max[2] + eps) continue;
    for (let a = 0; a < 3; a++) {
      const dMin = Math.abs(point[a] - b.min[a]);
      const dMax = Math.abs(point[a] - b.max[a]);
      if (dMin < bd) {
        bd = dMin;
        best = [0, 0, 0];
        best[a] = -1;
      }
      if (dMax < bd) {
        bd = dMax;
        best = [0, 0, 0];
        best[a] = 1;
      }
    }
  }
  return bd <= eps ? best : null;
}
