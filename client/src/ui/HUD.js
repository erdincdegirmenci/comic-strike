import { TEAM_INFO, WEAPONS, SLOT_OF_CAT, FLAG_STATE, TEAMS, MODES, isSolo, ARROW } from '@comic-strike/shared/constants.js';
import { POWER } from '@comic-strike/shared/pickups.js';
import { MAPS } from '@comic-strike/shared/maps.js';

// Silah resmi yoksa (düşme vb.) gösterilecek metin
const KF_TEXT = {
  fall: '⤓ DÜŞTÜ', water: '≈ BOĞULDU',
  // Yay: süreli hasarla gelen öldürme
  arrow_fire: '🔥 ALEVLİ OK', arrow_poison: '☠ ZEHİRLİ OK',
  // NEO-İST Fabrika düzenekleri
  laser: '⚡ LAZER', arm: '✊ ROBOT KOL', mech: '👣 DEV MECH', turret: '◎ TARET', robot: '⚙ ROBOT',
};
const CHAT_LIFE = 10000; // sohbet satırı bu kadar ms sonra solar

const $ = (id) => document.getElementById(id);

function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}

/** Oyun içi arayüz (DOM). Değerler değişmedikçe DOM'a dokunmaz. */
export class HUD {
  constructor() {
    this.root = $('hud');
    this.cache = {};
    this.icons = {}; // silah id -> resim (dataURL), bkz. weaponIcons.js
  }

  setWeaponIcons(icons) {
    this.icons = icons;
  }

  /** Öldürme akışı için silah resmi (resim yoksa yazı) */
  weaponIcon(id, small = false) {
    const src = this.icons[id];
    if (!src) return el('span', 'kf-icon', KF_TEXT[id] ?? WEAPONS[id]?.NAME ?? '✹');
    const img = document.createElement('img');
    img.className = small ? 'kf-gun small' : 'kf-gun';
    img.src = src;
    img.alt = WEAPONS[id]?.NAME ?? id;
    img.title = img.alt;
    return img;
  }

  set(key, value, apply) {
    if (this.cache[key] === value) return;
    this.cache[key] = value;
    apply(value);
  }

  show() {
    this.root.classList.remove('hidden');
    this.cache = {};
    $('killfeed').replaceChildren();
    $('chat-log').replaceChildren();
    this.hideEnd();
    this.respawn(null);
    this.setProtection(null);
    this.setFlags(null);
    this.center('');
  }

  hide() {
    this.root.classList.add('hidden');
    this.scoreboard(false);
  }

  setHealth(hp) {
    this.set('hp', hp, () => {
      $('hp-val').textContent = hp;
      $('hp-bar').style.width = `${Math.min(100, hp)}%`; // zombinin canı 100'ü aşabilir
      $('health').classList.toggle('low', hp <= 30);
    });
  }

  /**
   * Haritadan toplanan zırh ve süreli güçlendirmeler (CHAOS INDUSTRIAL ARENA): can kutusunun yanında
   * küçük etiketler. buffs: tür -> bitiş anı (performance.now)
   */
  setBuffs(armor, buffs) {
    const now = performance.now();
    const list = [];
    if (armor > 0) list.push(['armor', 'ZIRH', String(armor), '#3a86ff']);
    for (const [k, until] of Object.entries(buffs)) {
      const left = Math.ceil((until - now) / 1000);
      if (left > 0 && POWER[k]) list.push([k, POWER[k].NAME, `${left}s`, POWER[k].color]);
    }
    this.set('buffs', list.map((x) => x.join(':')).join('|'), () => {
      const box = $('buffs');
      if (!box) return;
      box.replaceChildren();
      box.classList.toggle('hidden', !list.length);
      for (const [k, name, val, color] of list) {
        const c = el('div', `buff ${k}`);
        c.style.setProperty('--c', color);
        c.append(el('span', 'buff-name', name), el('b', 'buff-val', val));
        box.append(c);
      }
    });
  }

  /** def: silah tanımı, count: şarjördeki mermi / bomba sayısı (bıçakta null), reserve: yedek mermi */
  setAmmo(def, count, reloading, reserve = null) {
    this.set('ammo', `${def.id}|${count}|${reloading}|${reserve}`, () => {
      const gun = def.kind === 'gun';
      const dry = gun && count <= 0 && !(reserve > 0);
      $('weapon-name').textContent = def.NAME;
      $('ammo-val').textContent = count === null ? '∞' : count;
      $('ammo-max').textContent = gun ? `/ ${reserve ?? 0}` : def.kind === 'grenade' ? 'ADET' : def.kind === 'bow' ? 'OK' : '';
      $('ammo').classList.toggle('low', gun && count <= Math.max(1, Math.floor(def.MAG_SIZE / 6)));
      $('ammo').classList.toggle('dry', dry);
      $('reload-msg').classList.toggle('hidden', !reloading);
      $('noammo-msg').classList.toggle('hidden', !dry);
    });
  }

  /** k: 0..1 stamina (null: gizle), tired: tamamen bitti, dolması bekleniyor */
  setStamina(k, tired) {
    const v = k === null ? null : Math.round(k * 50) / 50;
    this.set('stam', `${v}|${tired}`, () => {
      $('stamina').classList.toggle('hidden', v === null);
      $('stamina').classList.toggle('tired', !!tired);
      if (v !== null) $('stam-bar').style.width = `${v * 100}%`;
    });
  }

  /** Yay: ok türleri listesi (arrows: [normal, alevli, zehirli] sayıları, type: seçili). null: gizle */
  setArrows(arrows, type) {
    this.set('arrows', arrows ? `${arrows.join()}|${type}` : null, () => {
      const box = $('arrows');
      box.classList.toggle('hidden', !arrows);
      if (!arrows) return;
      box.replaceChildren();
      ARROW.TYPES.forEach((tp, i) => {
        const row = el('div', `arw${i === type ? ' active' : ''}${arrows[i] > 0 ? '' : ' empty'}`);
        const dot = el('i', '');
        dot.style.background = ARROW[tp].color;
        row.append(dot, el('span', '', ARROW[tp].NAME), el('b', '', String(arrows[i])));
        box.append(row);
      });
      box.append(el('div', 'hint', 'SOL TIK BASILI: GER · BIRAK: AT · E: OK DEĞİŞTİR'));
    });
  }

  /** Yanma (alevli ok) ekran kenarı */
  setBurning(on) {
    this.set('burn', on, () => {
      $('burn-veil').style.opacity = on ? 1 : 0;
      $('burn-veil').classList.toggle('on', on);
    });
  }

  setPoison(density) {
    const d = Math.round(density * 20) / 20;
    this.set('poison', d, () => {
      $('poison-veil').style.opacity = d;
    });
  }

  /** Alttaki silah yuvaları (1-5) */
  setWeapons(current, owned, nades, visible) {
    this.set('weapons', `${current}|${owned.join()}|${JSON.stringify(nades)}|${visible}`, () => {
      const box = $('weapons');
      box.classList.toggle('hidden', !visible);
      box.replaceChildren();
      for (const id of owned) {
        const w = WEAPONS[id];
        const empty = w.kind === 'grenade' && !(nades[id] > 0);
        const slot = el('div', `slot${id === current ? ' active' : ''}${empty ? ' empty' : ''}`);
        slot.append(el('b', '', String(SLOT_OF_CAT[w.cat])), el('span', '', w.NAME));
        if (w.kind === 'grenade') slot.append(el('i', '', `×${nades[id] ?? 0}`));
        box.append(slot);
      }
    });
  }

  setCharge(k) {
    const v = Math.round(k * 50) / 50;
    this.set('charge', v, () => {
      $('charge').classList.toggle('hidden', v <= 0);
      $('charge-fill').style.width = `${v * 100}%`;
    });
  }

  /** Can %15'in altında: ekran kenarlarında hafif kırmızılık */
  setLowHealth(on) {
    this.set('lowhp', on, () => $('low-hp').classList.toggle('show', on));
  }

  setScope(on) {
    this.set('scope', on, () => $('scope').classList.toggle('hidden', !on));
  }

  setSmoke(density) {
    const d = Math.round(density * 20) / 20;
    this.set('smoke', d, () => {
      $('smoke-veil').style.opacity = d;
    });
  }

  setScores(red, blue, limit, mode = 'tdm') {
    this.set('scores', `${red}|${blue}|${limit}|${mode}`, () => {
      $('score-red').textContent = red;
      $('score-blue').textContent = blue;
      $('score-limit').textContent =
        mode === 'ctf' ? `${limit} BAYRAK KAZANIR` : mode === 'kills' ? `${limit} ÖLDÜRMEYE ULAŞAN KAZANIR` : `${limit} PUANDA BİTER`;
    });
  }

  /** Herkes Tek skor çubuğu: benim puanım / en iyi rakibin puanı */
  setFfaScores(mine, best, bestName, limit) {
    this.set('scores', `ffa|${mine}|${best}|${bestName}|${limit}`, () => {
      $('score-red').textContent = mine;
      $('score-blue').textContent = best;
      $('score-limit').textContent = `SEN · ${limit} PUANDA BİTER · ${bestName}`;
    });
  }

  /** Silah Yarışı skor çubuğu: benim seviyem / en iyi rakibin seviyesi */
  setGunScores(mine, best, bestName, total, next) {
    this.set('scores', `gun|${mine}|${best}|${bestName}|${next}`, () => {
      $('score-red').textContent = mine;
      $('score-blue').textContent = best;
      $('score-limit').textContent = `SEVİYE / ${total} · SIRADA: ${next} · ${bestName}`;
    });
  }

  /** Maç sonu en iyi öldürme tekrarının üst yazısı (null: gizle). me(id): bensem "SEN" döner */
  replayBanner(best, me = () => null) {
    const e = $('replay-banner');
    document.body.classList.toggle('replaying', !!best);
    if (!best) {
      e.classList.add('hidden');
      return;
    }
    const tags = [WEAPONS[best.w]?.NAME ?? best.w];
    if (best.h) tags.push('KAFADAN');
    if (best.d >= 5) tags.push(`${best.d} m`);
    if (best.mk > 1) tags.push(`${best.mk}. ART ARDA`);
    if (best.rv) tags.push('İNTİKAM');
    e.replaceChildren(
      el('b', '', 'EN İYİ ÖLDÜRME'),
      el('span', '', `${me(best.k) ?? best.kn} ➜ ${me(best.v) ?? best.vn}`),
      el('small', '', tags.join(' · ')),
    );
    e.classList.remove('hidden');
  }

  setMode(mode) {
    $('topbar').classList.toggle('ffa', isSolo(mode));
    $('flagbar').classList.toggle('hidden', mode !== 'ctf');
    if (mode !== 'ctf') $('flag-carry').classList.add('hidden');
  }

  /** states: [red, blue] FLAG_STATE (null: gizle), carrying: bayrak bende, ownHome: kendi bayrağımız üste mi */
  setFlags(states, carrying = false, ownHome = true) {
    const key = states ? `${states.join()}|${carrying}|${ownHome}` : 'none';
    this.set('flags', key, () => {
      $('flagbar').classList.toggle('hidden', !states);
      $('flag-carry').classList.toggle('hidden', !states || !carrying);
      if (!states) return;
      const label = ['ÜSTE', 'ALINDI!', 'YERDE'];
      TEAMS.forEach((t, i) => {
        const chip = $(`flag-${t}`);
        chip.textContent = `🚩 ${TEAM_INFO[t].name}: ${label[states[i]]}`;
        chip.classList.toggle('taken', states[i] === FLAG_STATE.CARRIED);
        chip.classList.toggle('dropped', states[i] === FLAG_STATE.DROPPED);
      });
      $('flag-carry-hint').textContent = ownHome ? 'Kendi üssündeki halkaya gir' : 'Sayı için önce kendi bayrağınız üsse dönmeli!';
    });
  }

  flagNotice(text, cls = '') {
    const m = $('flag-msg');
    m.textContent = text;
    m.classList.remove('good', 'bad');
    if (cls) m.classList.add(cls);
    this.restart(m, 'show');
  }

  setTime(ms) {
    const s = Math.max(0, Math.ceil(ms / 1000));
    this.set('time', s, () => {
      $('timer').textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
      $('timer').classList.toggle('low', s <= 30);
    });
  }

  setPing(ms) {
    this.set('ping', ms, () => {
      $('ping').textContent = `${ms} ms`;
    });
  }

  setCrosshair(gap) {
    const g = Math.round(gap);
    this.set('ch', g, () => $('crosshair').style.setProperty('--gap', `${g}px`));
  }

  setCrosshairVisible(v) {
    this.set('chv', v, () => $('crosshair').classList.toggle('hidden', !v));
  }

  /**
   * Öldüren [silahı] + asist yapan(lar) [silahı] → ölen.
   * assists: [{ p: oyuncu, w: silah }] — 5 sn içinde ölene hasar verip öldüremeyenler
   */
  killfeed(killer, victim, head, weapon, assists = [], teamKill = false) {
    const row = el('div', 'kf-row');
    const self = killer === victim || killer.id === victim.id;
    if (!self) row.append(el('span', `kf-name ${killer.team}`, killer.name));
    row.append(this.weaponIcon(weapon));
    if (head) row.append(el('span', 'kf-hs', '⌖'));
    for (const a of assists) {
      row.append(el('span', 'kf-plus', '+'), el('span', `kf-name kf-assist ${a.p.team}`, a.p.name), this.weaponIcon(a.w, true));
    }
    if (teamKill) row.append(el('span', 'kf-tk', 'TAKIM ATEŞİ'));
    row.append(el('span', 'kf-arrow', '➜'), el('span', `kf-name ${victim.team}`, victim.name));
    const feed = $('killfeed');
    feed.prepend(row);
    while (feed.children.length > 5) feed.lastChild.remove();
    setTimeout(() => row.classList.add('fade'), 4500);
    setTimeout(() => row.remove(), 5200);
  }

  restart(node, cls) {
    node.classList.remove(cls);
    void node.offsetWidth; // animasyonu yeniden başlat
    node.classList.add(cls);
  }

  hitmarker(kill) {
    const h = $('hitmarker');
    h.classList.toggle('kill', kill);
    this.restart(h, 'show');
  }

  damage(angle) {
    this.restart($('damage-flash'), 'show');
    if (angle === null) return; // yönsüz hasar (düşme)
    const d = $('damage-dir');
    d.style.transform = `translate(-50%, -50%) rotate(${angle}rad)`;
    this.restart(d, 'show');
  }

  pop(text) {
    const p = $('comic-pop');
    p.textContent = text;
    p.style.setProperty('--rot', `${(Math.random() - 0.5) * 16}deg`);
    this.restart(p, 'show');
  }

  center(text, cls = '') {
    this.set('center', text + cls, () => {
      const c = $('center-msg');
      c.textContent = text;
      c.className = cls;
    });
  }

  /** Doğuş koruması geri sayımı (null: gizle) */
  setProtection(seconds) {
    this.set('protect', seconds, () => {
      const p = $('protect');
      p.classList.toggle('hidden', seconds === null);
      if (seconds === null) return;
      $('protect-time').textContent = seconds;
      this.restart(p, 'tick');
    });
  }

  /** Seri öldürme duyurusu (ekranın üst ortasında) */
  streak(title, sub, mine) {
    $('streak-title').textContent = title;
    $('streak-sub').textContent = sub;
    const s = $('streak');
    s.classList.toggle('mine', mine);
    this.restart(s, 'show');
  }

  /** Flaş körlüğü: 0..1 beyazlık */
  setBlind(k) {
    this.set('blind', Math.round(k * 50), (v) => ($('flash-veil').style.opacity = v / 50));
  }

  /** Donma: kalan saniye (null: donuk değil) */
  setFrozen(seconds) {
    this.set('frozen', seconds, () => {
      $('frost-veil').classList.toggle('hidden', seconds === null);
      if (seconds !== null) $('frost-time').textContent = seconds;
    });
  }

  /** Kanca durumu: 0 hazır, >0 kalan saniye, null gizle */
  setHook(seconds) {
    this.set('hook', seconds, () => {
      const h = $('hook');
      h.classList.toggle('hidden', seconds === null);
      h.classList.toggle('wait', seconds > 0);
      h.textContent = seconds > 0 ? `F · KANCA ${seconds}` : 'F · KANCA HAZIR';
    });
  }

  respawn(seconds, killer, killerHp = 0, info = null) {
    const r = $('respawn');
    if (seconds === null) {
      this.set('respawn', null, () => r.classList.add('hidden'));
      return;
    }
    this.set('respawn', `${seconds}|${killer}|${killerHp}|${info?.w}`, () => {
      r.classList.remove('hidden');
      // Ölüm kamerası bilgisi: hangi silah, kaç metreden
      const cam = $('respawn-cam');
      cam.replaceChildren();
      if (killer && info) cam.append(el('span', '', '🎥 ÖLÜM KAMERASI ·'), this.weaponIcon(info.w), el('span', '', `${WEAPONS[info.w]?.NAME ?? ''} · ${info.dist} m`));
      $('respawn-by').textContent = killer ? `${killer} SENİ VURDU!` : 'ÖLDÜN!';
      $('respawn-hp').textContent = killer ? (killerHp > 0 ? `Canı kaldı: ${killerHp}` : 'O da öldü!') : '';
      $('respawn-time').textContent = seconds > 0 ? `${seconds}` : '...';
    });
  }

  /** rows: [{id, name, team, k, d, rtt}] */
  scoreboard(visible, rows = [], myId = null, scores = null, mode = 'tdm') {
    const sb = $('scoreboard');
    sb.classList.toggle('hidden', !visible);
    if (!visible) return;
    const key = JSON.stringify(rows) + JSON.stringify(scores) + mode;
    this.set('sb', key, () => {
      sb.replaceChildren();
      for (const team of isSolo(mode) ? ['ffa'] : ['red', 'blue']) {
        const box = el('div', `sb-team ${team}`);
        box.append(el('h3', '', team === 'ffa' ? MODES[mode].name : `${TEAM_INFO[team].name} — ${scores ? scores[team] : 0}`));
        const table = el('table');
        const head = el('tr');
        for (const h of ['İSİM', 'K', 'A', 'D', mode === 'gun' ? 'SEVİYE' : 'PUAN', 'PING']) head.append(el('th', '', h));
        table.append(head);
        for (const r of rows.filter((x) => x.team === team).sort((a, b) => b.score - a.score || b.k - a.k)) {
          const tr = el('tr', r.id === myId ? 'me' : '');
          tr.append(
            el('td', '', (r.nemesis ? '☠ ' : '') + (r.bot ? '🤖 ' : '') + r.name),
            el('td', '', r.k),
            el('td', '', r.a),
            el('td', '', r.d),
            el('td', 'sb-score', r.score),
            el('td', '', r.bot ? 'BOT' : r.rtt),
          );
          table.append(tr);
        }
        box.append(table);
        sb.append(box);
      }
      sb.append(el('p', 'sb-note', 'Öldürme +3 · Asist +1 · Ölüm −1 · İntikam +2 · ☠ ezeli düşmanın (asist: 5 sn içinde vurduğun rakibi başkası öldürdü)'));
    });
  }

  // ---------------- Sohbet ----------------

  /** Gelen sohbet satırı. m: {n, tm, t, team, dead} */
  chatLine(m) {
    const log = $('chat-log');
    const row = el('div', 'chat-row');
    if (m.team) row.append(el('span', 'chat-tag', '[TAKIM]'));
    if (m.dead) row.append(el('span', 'chat-dead', '*ÖLÜ*'));
    const name = el('span', `chat-name ${m.tm}`, `${m.n}:`);
    const text = el('span', 'chat-text', m.t);
    name.dataset.noI18n = text.dataset.noI18n = ''; // oyuncunun yazdığı çevrilmez
    row.append(name, text);
    log.append(row);
    while (log.children.length > 8) log.firstChild.remove();
    setTimeout(() => row.classList.add('old'), CHAT_LIFE);
  }

  /** Sohbet yazma kutusu: team=true takım içi */
  chatInput(open, team = false) {
    $('chat').classList.toggle('open', open);
    $('chat-input-row').classList.toggle('hidden', !open);
    $('chat-mode').textContent = team ? 'TAKIM:' : 'HERKES:';
    $('chat-input-row').classList.toggle('team', team);
  }

  end(data, myTeam, names, myId = null, onReplay = null) {
    const e = $('end-screen');
    if (isSolo(data.mode)) {
      // Herkes Tek: kazanan oyuncu
      const w = data.players.find((p) => p.id === data.winnerId);
      const me = data.winnerId && data.winnerId === myId;
      const wName = w ? names.get(w.id) ?? w.name : '';
      e.replaceChildren(
        el('h1', `end-title ${w ? 'ffa' : 'draw'}`, !w ? 'BERABERE!' : me ? 'KAZANDIN!' : `${wName} KAZANDI!`),
        el('p', 'end-sub', !w ? 'Kimse öne geçemedi.' : data.mode === 'tourney' ? (me ? 'TURNUVA ŞAMPİYONU SENSİN!' : 'TURNUVA ŞAMPİYONU!') : me ? 'HERKESİ ALT ETTİN!' : 'Bir dahaki sefere...'),
        el('p', 'end-score', w ? `${data.mode === 'gun' ? `seviye ${w.level + 1}` : `${w.score ?? 0} puan`} · ${w.kills} öldürme` : ''),
      );
    } else if (data.mode === 'hide') {
      const props = data.winner === 'red';
      const won = data.winner === myTeam;
      e.replaceChildren(
        el('h1', `end-title ${props ? 'red' : 'blue'}`, props ? 'SAKLANANLAR KAZANDI!' : 'ARAYANLAR KAZANDI!'),
        el('p', 'end-sub', props ? (won ? 'KİMSE SENİ BULAMADI!' : 'BİRİ ÇOK İYİ SAKLANDI...') : won ? 'HEPSİNİ BULDUNUZ!' : 'HEPİNİZ BULUNDUNUZ...'),
        el('p', 'end-score', `${data.scores.red} SAKLANAN — ${data.scores.blue} ARAYAN`),
      );
    } else if (data.mode === 'zombie') {
      // Zombi modu: kırmızı = insanlar, mavi = zombiler
      const humans = data.winner === 'red';
      const won = data.winner === myTeam;
      e.replaceChildren(
        el('h1', `end-title ${humans ? 'red' : 'zombie'}`, humans ? 'İNSANLAR KAZANDI!' : 'ZOMBİLER KAZANDI!'),
        el('p', 'end-sub', humans ? (won ? 'HAYATTA KALDIN!' : 'BİRİ KAÇMAYI BAŞARDI...') : won ? 'HERKESİ ISIRDINIZ!' : 'KİMSE KAÇAMADI...'),
        el('p', 'end-score', `${data.scores.red} İNSAN — ${data.scores.blue} ZOMBİ`),
      );
    } else {
      const title = data.winner === 'draw' ? 'BERABERE!' : `${TEAM_INFO[data.winner].name} KAZANDI!`;
      const won = data.winner === myTeam;
      e.replaceChildren(
        el('h1', `end-title ${data.winner}`, title),
        el('p', 'end-sub', data.winner === 'draw' ? 'Kimse kazanamadı.' : won ? 'TAKIMIN KAZANDI!' : 'TAKIMIN KAYBETTİ!'),
        el('p', 'end-score', `${data.scores.red} — ${data.scores.blue}`),
      );
    }
    // Maç sonu ödülleri
    const ICON = { score: '⭐', kills: '💀', assists: '🤝', hs: '🎯', caps: '🚩', deaths: '🧲', revenges: '😈' };
    const UNIT = { score: 'puan', kills: 'öldürme', assists: 'asist', hs: 'kafadan', caps: 'bayrak', deaths: 'ölüm', revenges: 'intikam' };
    if (data.awards?.length) {
      const row = el('div', 'awards');
      data.awards.forEach((a, i) => {
        const team = data.players.find((p) => p.id === a.id)?.team ?? 'red';
        const card = el('div', `award ${a.key} ${team}`);
        card.style.animationDelay = `${0.3 + i * 0.25}s`;
        card.append(
          el('span', 'award-icon', ICON[a.key] ?? '★'),
          el('b', 'award-title', a.title),
          el('span', 'award-name', names.get(a.id) ?? a.name),
          el('span', 'award-val', `${a.value} ${UNIT[a.key] ?? ''}`),
          el('small', 'award-desc', a.desc),
        );
        row.append(card);
      });
      e.append(row);
    }
    // Sıradaki harita oylaması (sunucu MAP_VOTE yolladıysa doldurulur)
    e.append(el('div', 'map-vote hidden'));
    this.renderMapVote();
    if (onReplay) {
      const b = el('button', 'btn small end-replay', '▶ EN İYİ ÖLDÜRMEYİ TEKRAR İZLE');
      b.type = 'button';
      b.addEventListener('click', onReplay);
      e.append(b);
    }
    e.append(el('p', 'end-note', 'Lobiye dönülüyor...'));
    e.classList.remove('hidden');
  }

  /** Harita oylaması durumu: {o, c, mine, done, w} ya da null. onPick(haritaId) oy verir. */
  setMapVote(vote, onPick) {
    this.mapVote = vote;
    if (onPick) this.onVotePick = onPick;
    this.renderMapVote();
  }

  renderMapVote() {
    const box = document.querySelector('#end-screen .map-vote');
    if (!box) return;
    const v = this.mapVote;
    box.classList.toggle('hidden', !v);
    if (!v) return;
    const cards = el('div', 'vote-cards');
    v.o.forEach((id, i) => {
      const b = el('button', `map-card map-${id} vote-card`);
      b.type = 'button';
      b.classList.toggle('active', v.mine === id || v.w === id);
      b.classList.toggle('winner', v.w === id);
      b.disabled = !!v.done;
      b.append(el('b', '', MAPS[id]?.name ?? id), el('small', '', `${v.c[i] ?? 0} OY`));
      b.addEventListener('click', () => this.onVotePick?.(id));
      cards.append(b);
    });
    const title = v.done ? `SIRADAKİ HARİTA: ${MAPS[v.w]?.name ?? v.w}` : 'SIRADAKİ HARİTAYA OY VER';
    box.replaceChildren(el('p', 'vote-title', title), cards);
  }

  /** Turnuva skor çubuğu: düellocuların öldürme sayısı */
  setTourneyScores(ka, kb, label) {
    this.set('scores', `tourney|${ka}|${kb}|${label}`, () => {
      $('score-red').textContent = ka;
      $('score-blue').textContent = kb;
      $('score-limit').textContent = label;
    });
  }

  /** Saklambaç skor çubuğu: kalan saklanan / arayan sayısı */
  setHideScores(props, hunters, leftSec) {
    this.set('scores', `hide|${props}|${hunters}|${leftSec}`, () => {
      $('score-red').textContent = props;
      $('score-blue').textContent = hunters;
      $('score-limit').textContent = leftSec > 0 ? `SAKLANMA: ${leftSec} SN` : 'SAKLANAN · BUL ONLARI · ARAYAN';
    });
  }

  /** Saklambaç perdesi: 'hunter' (gözler kapalı, siyah) ya da 'prop' (saklan uyarısı); null: gizle */
  setHideVeil(kind, sec, propName) {
    this.set('hideveil', `${kind}|${sec}|${propName}`, () => {
      const e = $('hide-veil');
      e.classList.toggle('hidden', !kind);
      if (!kind) return;
      e.className = `hide-veil ${kind}`;
      e.replaceChildren(
        el('b', '', kind === 'hunter' ? 'GÖZLERİNİ KAPAT!' : 'SAKLAN!'),
        el('span', '', `${sec}`),
        el('small', '', kind === 'hunter' ? 'Saklananlar yer arıyor… Boşa giden her atış canından gider.' : `ŞU AN: ${propName ?? '?'} · E: başka eşyaya dönüş · Kıpırdama, belli olursun!`),
      );
    });
  }

  /** Turnuva tablosu (null: gizle). roundName(r): tur adı */
  setBracket(t, myId, roundName) {
    const key = t ? JSON.stringify([t.r, t.cur, t.ph]) : 'none';
    this.set('bracket', key, () => {
      const e = $('bracket');
      e.classList.toggle('hidden', !t);
      if (!t) return;
      const cols = t.r.map((round, ri) => {
        const col = el('div', 'br-round');
        col.append(el('h4', '', roundName(ri)));
        round.forEach((m, mi) => {
          const box = el('div', 'br-match');
          if (t.cur && t.cur[0] === ri && t.cur[1] === mi) box.classList.add('live');
          for (const id of [m[0], m[1]]) {
            const row = el('div', 'br-player', id ? (t.n[id] ?? '?') : ri === 0 ? 'BAY' : '…');
            if (id && id === m[2]) row.classList.add('win');
            if (id && m[2] && m[2] !== id) row.classList.add('lose');
            if (id === myId) row.classList.add('me');
            box.append(row);
          }
          col.append(box);
        });
        return col;
      });
      e.replaceChildren(el('h3', '', '🏆 TURNUVA'), el('div', 'br-cols'));
      e.lastChild.append(...cols);
    });
  }

  /** Turnuvada izlerken: kimi izlediğin */
  setSpectate(text) {
    this.set('spectate', text, () => {
      const e = $('spectate-bar');
      e.classList.toggle('hidden', !text);
      if (text) e.replaceChildren(el('b', '', `👁 ${text}`), el('small', '', 'Tıkla: diğer oyuncuyu izle'));
    });
  }

  /** Zombi modu: zombiysem ekran kenarı yeşil */
  setZombie(on) {
    $('zombie-veil').classList.toggle('hidden', !on);
  }

  /** Zombi modu skor çubuğu: kalan insan / zombi sayısı; ilk enfeksiyona kalan saniye */
  setZombieScores(humans, zombies, leftSec, countdown) {
    this.set('scores', `zombie|${humans}|${zombies}|${leftSec}|${countdown}`, () => {
      $('score-red').textContent = humans;
      $('score-blue').textContent = zombies;
      $('score-limit').textContent = countdown || leftSec > 0 ? `ENFEKSİYON: ${leftSec} SN · DAĞILIN!` : 'İNSAN · HAYATTA KAL · ZOMBİ';
    });
  }

  hideEnd() {
    $('end-screen').classList.add('hidden');
  }
}
