import { ZOMBIE } from '@comic-strike/shared/constants.js';
import { MSG } from '@comic-strike/shared/protocol.js';

/**
 * Zombi modu kuralları (Room.zombie). Takımlar: 'red' = İNSANLAR, 'blue' = ZOMBİLER.
 * Herkes insan başlar; START ms sonra ilk zombiler seçilir. Ölen insan zombi takımına geçer ve zombi olarak doğar.
 * Takım puanları canlı sayımı gösterir: kırmızı = kalan insan, mavi = zombi sayısı.
 */
export class ZombieMode {
  constructor(room) {
    this.room = room;
    this.started = false;
    this.at = room.countdownEnd + ZOMBIE.START; // ilk enfeksiyon anı
    this.lastHuman = null; // "son insan" duyurusu yapılan oyuncu
    this.nextRegen = 0;
    for (const p of room.players.values()) {
      p.team = 'red';
      p.zombie = false;
    }
    this.updateScores();
  }

  /** İlk enfeksiyona kalan ms (başladıysa 0) */
  left(now) {
    return this.started ? 0 : Math.max(0, this.at - now);
  }

  get humans() {
    return [...this.room.players.values()].filter((p) => !p.zombie);
  }

  updateScores() {
    let red = 0;
    let blue = 0;
    for (const p of this.room.players.values()) {
      if (p.zombie) blue++;
      else red++;
    }
    this.room.scores = { red, blue };
  }

  /** Maç ortasında gelen oyuncu: enfeksiyon başladıysa zombi olarak katılır */
  onJoin(p) {
    p.zombie = this.started;
    p.team = this.started ? 'blue' : 'red';
    this.updateScores();
  }

  /** Oyuncuyu zombiye çevir. Canlıysa (ilk zombiler) hemen pençelerini alır. */
  infect(p, now, first = false) {
    const room = this.room;
    p.zombie = true;
    p.team = 'blue';
    if (p.alive) {
      p.gunSet = ['knife'];
      p.arsenal = null;
      p.resetLoadout();
      p.hp = first ? ZOMBIE.FIRST_HP : ZOMBIE.HP;
      p.reloadUntil = 0;
      p.hookUntil = 0;
      p.protectedUntil = 0;
      p.socket.emit(MSG.LOADOUT, { loadout: room.loadoutFor(p), ammo: p.ammo, reserve: p.reserve, nades: p.nades, now: true });
    }
    room.emit(MSG.INFECT, { id: p.id, first: first ? 1 : 0 });
    this.updateScores();
  }

  /** Doğuşta: zombi ise sadece pençe ve fazla can */
  onSpawn(p) {
    if (!p.zombie) return;
    p.gunSet = ['knife'];
    p.arsenal = null;
  }

  afterSpawn(p) {
    if (p.zombie) p.hp = ZOMBIE.HP;
  }

  /** Zombi pençesi daha çok vurur */
  modDamage(attacker, victim, dmg, weapon) {
    return attacker.zombie && !victim.zombie && weapon === 'knife' ? Math.round(dmg * ZOMBIE.CLAW_MULT) : dmg;
  }

  /** Bir insan öldü: enfeksiyon başladıysa zombi olur. Maç bitti mi kontrol eder. */
  onDeath(victim, now) {
    if (!this.started || victim.zombie) return;
    this.infect(victim, now); // maçın bitip bitmediğine Room, KILL duyurusundan sonra bakar (check)
    this.room.broadcastRoom(); // takım değişti: herkesin listesi / renkleri güncellensin
  }

  /** İnsan kalmadıysa zombiler kazanır; tek insan kaldıysa duyur */
  check(now) {
    const room = this.room;
    if (!this.started || room.state !== 'playing') return;
    const humans = this.humans;
    if (humans.length === 0) return room.endMatch();
    if (humans.length === 1 && this.lastHuman !== humans[0].id) {
      this.lastHuman = humans[0].id;
      room.emit(MSG.INFECT, { id: humans[0].id, last: 1 });
    }
  }

  update(now) {
    const room = this.room;
    if (room.state !== 'playing') return;
    if (!this.started && now >= this.at) {
      this.started = true;
      const humans = this.humans.filter((p) => p.alive);
      const n = Math.max(1, Math.floor(room.players.size / ZOMBIE.RATIO));
      for (let i = humans.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [humans[i], humans[j]] = [humans[j], humans[i]];
      }
      for (const p of humans.slice(0, n)) this.infect(p, now, true);
      room.broadcastRoom();
      this.check(now);
      if (room.state !== 'playing') return;
    }
    // Zombiler bir süre hasar almazsa can yeniler (saniyede REGEN, tick başına parça parça)
    if (now >= this.nextRegen) {
      this.nextRegen = now + 500;
      for (const p of room.players.values()) {
        if (!p.zombie || !p.alive || now - (p.lastHurt ?? 0) < ZOMBIE.REGEN_DELAY || p.hp >= ZOMBIE.HP) continue;
        p.hp = Math.min(ZOMBIE.HP, p.hp + ZOMBIE.REGEN / 2);
      }
    }
  }
}

