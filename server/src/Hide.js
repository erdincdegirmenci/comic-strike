import { HIDE, PROPS, PROP_IDS } from '@comic-strike/shared/constants.js';

const pick = (list) => list[Math.floor(Math.random() * list.length)];

/**
 * Saklambaç modu (Room.hide). Takımlar: 'red' = SAKLANANLAR (eşyaya dönüşmüş), 'blue' = ARAYANLAR.
 * İlk HIDE_TIME ms arayanlar kör ve hareketsiz; saklananlar yer seçer. Vurulan saklanan arayan olarak doğar.
 * Takım puanları canlı sayım: kırmızı = kalan saklanan, mavi = arayan sayısı.
 */
export class HideMode {
  constructor(room) {
    this.room = room;
    this.hideEnd = room.countdownEnd + HIDE.HIDE_TIME;
    const list = [...room.players.values()];
    // Takımlardan biri boşsa dengele (en az bir saklanan, en az bir arayan)
    if (list.length >= 2 && (list.every((p) => p.team === 'red') || list.every((p) => p.team === 'blue'))) {
      list.forEach((p, i) => (p.team = i % 2 === 0 ? 'red' : 'blue'));
    }
    for (const p of list) p.prop = p.team === 'red' ? pick(PROP_IDS) : null;
    this.updateScores();
  }

  /** Arayanlar artık hareket edebilir ve ateş edebilir mi */
  hunting(now) {
    return now >= this.hideEnd;
  }

  /** Saklanma süresinin kalanı (ms) */
  left(now) {
    return Math.max(0, this.hideEnd - now);
  }

  updateScores() {
    let red = 0;
    let blue = 0;
    for (const p of this.room.players.values()) {
      if (p.prop) red++;
      else blue++;
    }
    this.room.scores = { red, blue };
  }

  /** Maç ortasında gelen oyuncu arayan olur (saklanma bitmediyse saklanan) */
  onJoin(p) {
    const hiding = !this.hunting(Date.now());
    p.team = hiding ? 'red' : 'blue';
    p.prop = hiding ? pick(PROP_IDS) : null;
    this.updateScores();
  }

  onSpawn(p) {
    if (!p.prop) return;
    p.gunSet = ['knife']; // saklananın silahı yok (ateş edemez, sadece eşya)
    p.arsenal = null;
  }

  afterSpawn(p) {
    if (p.prop) p.hp = HIDE.PROP_HP;
    // Arayanlar saklanma bitene kadar korunur (zaten hareket edemez)
    if (!p.prop && !this.hunting(Date.now())) p.protectedUntil = Math.max(p.protectedUntil, this.hideEnd);
  }

  canMove(p, now) {
    return !!p.prop || this.hunting(now);
  }

  canShoot(p, now) {
    return !p.prop && this.hunting(now);
  }

  /** Arayanın boşa giden atışı: biraz can (MIN_HP'nin altına düşürmez) */
  onMiss(p, now) {
    if (p.prop) return;
    const dmg = Math.min(HIDE.MISS, Math.max(0, p.hp - HIDE.MIN_HP));
    if (dmg > 0) this.room.applyDamage(p, p, false, null, now, dmg, 'miss', p.pos);
  }

  /** Saklananın eşya değiştirmesi */
  onSetProp(p, id) {
    const now = Date.now();
    if (!p.prop || !p.alive || typeof id !== 'string' || !Object.hasOwn(PROPS, id) || p.prop === id) return;
    if (now - (p.lastProp ?? 0) < 400) return;
    p.lastProp = now;
    p.prop = id;
    this.room.broadcastRoom();
  }

  /** Vurulan saklanan arayan olur */
  onDeath(victim) {
    if (!victim.prop) return;
    victim.prop = null;
    victim.team = 'blue';
    this.updateScores();
    this.room.broadcastRoom();
  }

  /** Saklanan kalmadıysa arayanlar, arayan kalmadıysa saklananlar kazanır */
  check() {
    const room = this.room;
    if (room.state !== 'playing') return;
    const { red, blue } = room.scores;
    if (red === 0 || blue === 0) room.endMatch();
  }

  get winner() {
    return this.room.scores.red > 0 ? 'red' : 'blue';
  }

  /** Saklananın isabet kutusu: eşyanın boyutu */
  box(p, pos) {
    const def = p.prop && PROPS[p.prop];
    if (!def) return undefined;
    const [w, h, d] = def.size;
    return { min: [pos[0] - w / 2, pos[1], pos[2] - d / 2], max: [pos[0] + w / 2, pos[1] + h, pos[2] + d / 2] };
  }
}
