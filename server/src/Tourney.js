import { TOURNEY, PLAYER } from '@comic-strike/shared/constants.js';
import { MSG } from '@comic-strike/shared/protocol.js';

/**
 * Turnuva modu (Room.tourney): 1v1 eleme tablosu. Odadaki oyuncular rastgele yerleşir; boş kalan yerler
 * "bay" olur (rakipsiz bir üst tura çıkılır). Aynı anda tek düello oynanır, diğer herkes izler.
 * Maç: { a, b, w } (oyuncu id'leri, w = kazanan). Turlar: rounds[0] ilk tur, son tur final.
 */
export class Tourney {
  constructor(room) {
    this.room = room;
    const ids = [...room.players.keys()].slice(0, TOURNEY.MAX);
    for (let i = ids.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [ids[i], ids[j]] = [ids[j], ids[i]];
    }
    let size = 2;
    while (size < ids.length) size *= 2;
    // Baylar dağılsın: önce her maçın ilk yeri, kalanlar ikinci yerlere
    const half = size / 2;
    const first = [];
    for (let i = 0; i < half; i++) first.push({ a: ids[i] ?? null, b: ids[half + i] ?? null, w: null });
    this.rounds = [first];
    for (let n = half / 2; n >= 1; n /= 2) this.rounds.push(Array.from({ length: n }, () => ({ a: null, b: null, w: null })));
    this.names = Object.fromEntries(ids.map((id) => [id, room.players.get(id).name]));
    this.cur = null; // [tur, maç]
    this.duel = null; // { a, b, ka, kb, da, db } (öldürme ve hasar)
    this.phase = 'break'; // 'duel' | 'break' | 'done'
    this.next = room.countdownEnd; // sıradaki düellonun başlama anı
    for (const p of room.players.values()) this.bench(p);
  }

  /** Düelloda olmayan oyuncu: ölü ve izleyici (yeniden doğmaz) */
  bench(p) {
    p.alive = false;
    p.respawnAt = Infinity;
  }

  inDuel(p) {
    return !!this.duel && (p.id === this.duel.a || p.id === this.duel.b);
  }

  /** Maç sonucu: kazananı bir üst turdaki yerine yaz */
  setWinner(r, i, w) {
    const m = this.rounds[r][i];
    m.w = w;
    const up = this.rounds[r + 1];
    if (up) up[Math.floor(i / 2)][i % 2 === 0 ? 'a' : 'b'] = w;
  }

  /** Oynanacak sıradaki maç; rakipsiz / ayrılmış oyunculu maçlar kendiliğinden sonuçlanır */
  findNext() {
    const has = (id) => id && this.room.players.has(id);
    for (let r = 0; r < this.rounds.length; r++) {
      const round = this.rounds[r];
      for (let i = 0; i < round.length; i++) {
        const m = round[i];
        if (m.w) continue;
        // Önceki turdaki iki maç bitmeden bu maçın oyuncuları belli değil
        const prev = this.rounds[r - 1];
        if (prev && (!prev[i * 2].w || !prev[i * 2 + 1].w)) continue;
        const a = has(m.a);
        const b = has(m.b);
        if (a && b) return [r, i];
        if (a || b) {
          this.setWinner(r, i, a ? m.a : m.b); // bay ya da rakip ayrıldı
          return this.findNext();
        }
        // İkisi de yok (ikisi de ayrıldı): maçı boş geç
        m.w = '-';
        const up = this.rounds[r + 1];
        if (up) up[Math.floor(i / 2)][i % 2 === 0 ? 'a' : 'b'] = null;
      }
    }
    return null;
  }

  get champion() {
    const f = this.rounds[this.rounds.length - 1][0];
    return f.w && f.w !== '-' ? f.w : null;
  }

  startDuel(now) {
    const room = this.room;
    const nx = this.findNext();
    if (!nx) return this.finish();
    const [r, i] = nx;
    const m = this.rounds[r][i];
    this.cur = [r, i];
    this.duel = { a: m.a, b: m.b, ka: 0, kb: 0, da: 0, db: 0, until: now + TOURNEY.DUEL };
    this.phase = 'duel';
    room.matchEnd = this.duel.until; // ekrandaki süre düellonun kalan süresi
    // İki düellocu haritanın birbirinden en uzak iki doğuş noktasında başlar
    const pts = room.spawnPoints({ team: 'ffa' });
    let best = [0, 1];
    let bd = -1;
    for (let x = 0; x < pts.length; x++)
      for (let y = x + 1; y < pts.length; y++) {
        const d = Math.hypot(pts[x][0] - pts[y][0], pts[x][2] - pts[y][2]);
        if (d > bd) {
          bd = d;
          best = [x, y];
        }
      }
    room.spawn(room.players.get(m.a), best[0]);
    room.spawn(room.players.get(m.b), best[1]);
    this.updateScores();
    this.send();
  }

  /** Düello bitti: kazanan bir üst tura, ikisi de kenara */
  endDuel(winner, now) {
    const room = this.room;
    const [r, i] = this.cur;
    this.setWinner(r, i, winner);
    for (const id of [this.duel.a, this.duel.b]) {
      const p = room.players.get(id);
      if (p) this.bench(p);
    }
    this.duel = null;
    this.cur = null;
    this.phase = 'break';
    this.next = now + TOURNEY.BREAK;
    room.matchEnd = Infinity;
    this.updateScores();
    if (!this.findNext()) return this.finish();
    this.send();
  }

  finish() {
    this.phase = 'done';
    this.duel = null;
    this.cur = null;
    this.send();
    this.room.endMatch();
  }

  /** Room.applyDamage: düellodaki hasar ve öldürmeler */
  onDamage(attacker, victim, dmg) {
    const d = this.duel;
    if (!d || attacker === victim) return;
    if (attacker.id === d.a) d.da += dmg;
    else if (attacker.id === d.b) d.db += dmg;
  }

  onKill(attacker, victim, now) {
    const d = this.duel;
    if (!d || this.phase !== 'duel') return;
    // Kendini öldürmek (düşme, kendi bombası) rakibe sayı yazar
    const scorer = attacker === victim ? (victim.id === d.a ? d.b : d.a) : attacker.id;
    if (scorer === d.a) d.ka++;
    else if (scorer === d.b) d.kb++;
    victim.respawnAt = now + PLAYER.RESPAWN_TIME;
    this.updateScores();
    this.send();
    if (d.ka >= TOURNEY.KILLS) this.endDuel(d.a, now);
    else if (d.kb >= TOURNEY.KILLS) this.endDuel(d.b, now);
  }

  /** Oyuncu ayrıldı: düellodaysa rakibi kazanır */
  onLeave(p, now) {
    if (this.inDuel(p)) this.endDuel(p.id === this.duel.a ? this.duel.b : this.duel.a, now);
    else this.send();
  }

  /** Maç ortasında gelen oyuncu turnuvaya giremez: izler */
  onJoin(p) {
    this.bench(p);
    this.names[p.id] ??= p.name;
  }

  update(now) {
    const room = this.room;
    if (room.state !== 'playing' || this.phase === 'done') return;
    if (this.phase === 'break') {
      if (now >= this.next) this.startDuel(now);
      return;
    }
    const d = this.duel;
    if (now < d.until) return;
    // Süre doldu: önde olan, eşitlikte daha çok hasar veren, o da eşitse rastgele
    const w = d.ka !== d.kb ? (d.ka > d.kb ? d.a : d.b) : d.da !== d.db ? (d.da > d.db ? d.a : d.b) : Math.random() < 0.5 ? d.a : d.b;
    this.endDuel(w, now);
  }

  /** Skor çubuğu: düellocuların öldürme sayısı (kırmızı = birinci, mavi = ikinci düellocu) */
  updateScores() {
    this.room.scores = { red: this.duel?.ka ?? 0, blue: this.duel?.kb ?? 0 };
  }

  state() {
    const d = this.duel;
    return {
      r: this.rounds.map((round) => round.map((m) => [m.a, m.b, m.w])),
      n: this.names,
      cur: this.cur,
      ka: d?.ka ?? 0,
      kb: d?.kb ?? 0,
      ph: this.phase,
      need: TOURNEY.KILLS,
    };
  }

  send(socket = null) {
    if (socket) socket.emit(MSG.TOURNEY, this.state());
    else this.room.emit(MSG.TOURNEY, this.state());
  }
}

