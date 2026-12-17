/**
 * Telefon / tablet HUD'u ve ekran kontrolleri. Yerleşim mobil FPS düzenine göre, görünüm oyunun
 * çizgi roman stilinde:
 *   sol üst   : hayatta kalan / leş sayısı, takım listesi (ölü-diri, can)
 *   sol alt   : hareket joystick'i (sonuna kadar itince koşar) + sol ateş düğmesi
 *   sağ üst   : mini harita (HUD'dan), skor tablosu, menü, serbest bakış (göz)
 *   sağ orta  : ateş, nişan, zıpla, eğil
 *   alt orta  : can çubuğu, ana silah / tabanca kartları (resim, mermi), değiştir, doldur, OTO/TEK
 *   sağ alt   : bomba (adetli), bıçak, kanca (bekleme süreli), E
 * Ekranın geri kalanı (sağ yarı) parmakla bakış alanıdır. Input'a sanal tuşlar yollar; oyun kodu
 * klavye-fareden farkını bilmez. Düğmelerin yeri ve boyutu HUD düzenleyicisiyle değiştirilir
 * (duraklatma menüsü → HUD'U DÜZENLE), tarayıcıda saklanır.
 */
import { WEAPONS, SLOT_OF_CAT, TEAM_INFO, PLAYER } from '@comic-strike/shared/constants.js';

// Çizgi roman tarzı mürekkep ikonlar (24x24, kalın yuvarlak uçlu çizgi; dolgu renkleri CSS'ten gelir)
const S = (body) => `<svg viewBox="0 0 24 24" aria-hidden="true">${body}</svg>`;
const ICONS = {
  fire: S('<path class="fill-y" d="M12 1.8l2.1 5.3 5.2-2.6-2.1 5.4 5.6 1.3-5.1 2.9 3.5 4.5-5.7-.9.2 5.7L12 19l-3.7 4.4.2-5.7-5.7.9 3.5-4.5-5.1-2.9 5.6-1.3-2.1-5.4 5.2 2.6z"/><circle class="fill-r" cx="12" cy="12.4" r="3.4"/>'),
  aim: S('<circle cx="12" cy="12" r="7.5"/><path d="M12 1.5v5M12 17.5v5M1.5 12h5M17.5 12h5"/><circle class="fill-k" cx="12" cy="12" r="1.6"/>'),
  jump: S('<path class="fill-w" d="M12 2.5l7 8h-4.2v6.5H9.2v-6.5H5z"/><path d="M7 20.5h2.5M10.8 21.8h2.4M14.5 20.5H17"/>'),
  crouch: S('<path class="fill-w" d="M12 17.5l7-7.5h-4.2V3H9.2v7H5z"/><path d="M3.5 21.5h17"/>'),
  reload: S('<path d="M19.5 12a7.5 7.5 0 1 1-2.4-5.5"/><path class="fill-k" d="M20.5 3v6.2h-6.2z"/>'),
  swap: S('<path d="M3.5 8.5h15M14.5 4.5l4 4-4 4"/><path d="M20.5 15.5h-15M9.5 11.5l-4 4 4 4"/>'),
  nade: S('<circle class="fill-g" cx="11" cy="14.5" r="6.8"/><path d="M8 12.5c.8-1 1.8-1.5 3-1.5"/><path class="fill-k" d="M9 6.2h5.5v2.6H9z"/><path d="M14.5 7c2.4-.4 4.6.7 5 3"/><circle cx="18.6" cy="4.4" r="2"/>'),
  knife: S('<path class="fill-w" d="M3 21l9.6-9.6 2.5 2.5C10 20 6 21.5 3 21z"/><path class="fill-k" d="M13.6 10.4l2.8-2.8 2.5 2.5-2.8 2.8z"/><path d="M17.6 6.4l3-3"/>'),
  hook: S('<path d="M12 2v10.5a4.5 4.5 0 1 1-9 0V11"/><path class="fill-k" d="M1 12.5l2-4.5 2 4.5z"/><path d="M12 2h8.5" stroke-dasharray="2 2.4"/>'),
  use: S('<path class="fill-w" d="M8 21v-3.5L4.6 13c-.9-1.3 1-2.8 2.2-1.6L9 13.6V4.8c0-1.6 2.4-1.6 2.4 0V11V3.6c0-1.6 2.4-1.6 2.4 0V11V5c0-1.6 2.4-1.6 2.4 0v6.5V7.3c0-1.6 2.3-1.6 2.3 0V15c0 3-1.7 4.6-3 6z"/>'),
  score: S('<path class="fill-y" d="M7 3.5h10v4.5a5 5 0 0 1-10 0z"/><path d="M7 5H4c0 3 1.5 4.6 3.6 4.8M17 5h3c0 3-1.5 4.6-3.6 4.8M12 13v4M8 21h8M9.5 17.5h5"/>'),
  pause: S('<path class="fill-k" d="M6.5 4h4v16h-4zM13.5 4h4v16h-4z"/>'),
  eye: S('<path class="fill-w" d="M1.5 12S5.5 5 12 5s10.5 7 10.5 7-4 7-10.5 7S1.5 12 1.5 12z"/><circle class="fill-b" cx="12" cy="12" r="3.6"/><circle class="fill-k" cx="12" cy="12" r="1.5"/><path d="M4 3.5l1.5 2M12 1.5v2.2M20 3.5l-1.5 2"/>'),
  people: S('<circle class="fill-w" cx="8.5" cy="7.5" r="3.2"/><path class="fill-w" d="M2.5 20c0-4 2.7-6.5 6-6.5s6 2.5 6 6.5z"/><circle cx="16.5" cy="8.5" r="2.6"/><path d="M15.5 13.6c3.6-.6 6 1.8 6 5.4h-4.2"/>'),
  skull: S('<path class="fill-w" d="M12 2.5c-5 0-8 3.2-8 7.6 0 2.6 1.2 4.4 3 5.4V19h10v-3.5c1.8-1 3-2.8 3-5.4 0-4.4-3-7.6-8-7.6z"/><circle class="fill-k" cx="8.8" cy="10.5" r="1.9"/><circle class="fill-k" cx="15.2" cy="10.5" r="1.9"/><path d="M10 19v2.5M14 19v2.5M11.2 14.3l.8-1.4.8 1.4"/>'),
};

// [kimlik, erişilebilirlik adı, tür, değer, sınıf]  tür: key (basılı tut), tap (tek basış), mouse, toggle
// Bunlar serbest duran düğmeler; silah paneli ve bilgi kutusu ayrıca kurulur.
const BUTTONS = [
  ['fire', 'ATEŞ', 'mouse', 0, 'big fire'],
  ['fire2', 'ATEŞ', 'mouse', 0, 'fire fire2'],
  ['aim', 'NİŞAN', 'mouse-toggle', 2, 'aim'],
  ['jump', 'ZIPLA', 'key', 'Space', 'jump'],
  ['crouch', 'EĞİL', 'toggle', 'KeyC', 'crouch'],
  ['nade', 'BOMBA', 'nade', null, 'nade eq'],
  ['knife', 'BIÇAK', 'tap', 'Digit3', 'knife eq'],
  ['hook', 'KANCA', 'tap', 'KeyF', 'hook eq'],
  ['use', 'E', 'tap', 'KeyE', 'use eq'],
  ['eye', 'SERBEST BAKIŞ', 'eye', null, 'eye'],
  ['score', 'SKOR', 'key', 'Tab', 'score top'],
  ['pause', 'MENÜ', 'pause', null, 'pause top'],
];
// Düzenleyicide taşınabilen parçalar (düğmeler + gruplar), görünen adlarıyla
const EDITABLE = {
  fire: 'ATEŞ', fire2: 'SOL ATEŞ', aim: 'NİŞAN', jump: 'ZIPLA', crouch: 'EĞİL', nade: 'BOMBA', knife: 'BIÇAK',
  hook: 'KANCA', use: 'E TUŞU', eye: 'SERBEST BAKIŞ', score: 'SKOR', pause: 'MENÜ', weapons: 'SİLAH PANELİ',
  info: 'TAKIM BİLGİSİ', stick: 'JOYSTICK',
};
const LAYOUT_KEY = 'comic-strike-hud-layout';
const LOOK_SENS = 1.7; // parmağın 1 pikseli farenin kaç pikseli gibi
const RUN_AT = 0.92; // joystick bu kadar itilince koşar
const STICK_R = 60;

const el = (tag, cls, text) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
};

export class TouchControls {
  constructor(input) {
    this.input = input;
    this.visible = false;
    this.editing = false;
    this.toggles = new Set();
    this.semi = false; // OTO/TEK: otomatik silahı tek atışa çevirir (Game okur)
    this.cache = {};
    this.layout = this.loadLayout();
    this.build();
    this.applyLayout();
  }

  // ---------------- Kurulum ----------------

  build() {
    const root = el('div');
    root.id = 'touch-ui';
    root.className = 'hidden';
    // Bakış alanı (sağ taraf) ve joystick alanı (sol alt) en altta; düğmeler üstte
    const look = el('div', 't-look');
    const stick = el('div', 't-stick');
    const base = el('div', 't-base');
    base.dataset.edit = 'stick';
    const knob = el('div', 't-knob');
    base.append(knob);
    stick.append(base);
    root.append(look, stick);
    this.base = base;
    this.knob = knob;

    root.append(this.buildInfo(), this.buildWeapons());

    const pad = el('div', 't-buttons');
    this.btn = {};
    for (const [id, label, kind, value, cls] of BUTTONS) {
      const b = el('button', `t-btn ${cls}`);
      b.type = 'button';
      b.dataset.id = id;
      b.dataset.edit = id;
      b.setAttribute('aria-label', label);
      b.innerHTML = ICONS[id === 'fire2' ? 'fire' : id];
      if (kind === 'nade' || id === 'hook') b.append(el('i', 't-count'));
      this.bindButton(b, kind, value);
      pad.append(b);
      this.btn[id] = b;
    }
    root.append(pad);
    root.append(this.buildRotate(), this.buildEditor());
    document.body.append(root);
    this.root = root;
    this.bindStick(stick);
    this.bindLook(look);
    // Ateş düğmelerine basılıyken parmak kaydırılırsa bakış da döner (mobil FPS alışkanlığı)
    this.bindLook(this.btn.fire, true);
    this.bindLook(this.btn.fire2, true);
    this.bindLook(this.btn.eye, true);
    root.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  /** Sol üst: hayatta / leş sayaçları ve takım listesi */
  buildInfo() {
    const box = el('div', 't-info');
    box.dataset.edit = 'info';
    const chips = el('div', 't-chips');
    const alive = el('span', 't-chip alive');
    alive.innerHTML = ICONS.people;
    this.aliveVal = el('b', '', '0');
    alive.append(el('small', '', 'HAYATTA'), this.aliveVal);
    const kills = el('span', 't-chip kills');
    kills.innerHTML = ICONS.skull;
    this.killVal = el('b', '', '0');
    kills.append(el('small', '', 'LEŞ'), this.killVal);
    chips.append(alive, kills);
    this.teamList = el('ul', 't-team');
    box.append(chips, this.teamList);
    return box;
  }

  /** Alt orta: can çubuğu + silah kartları + değiştir / doldur / OTO-TEK */
  buildWeapons() {
    const box = el('div', 't-weapons');
    box.dataset.edit = 'weapons';
    const hp = el('div', 't-hp');
    this.hpVal = el('b', '', '100');
    const bar = el('div', 't-hp-bar');
    this.hpFill = el('i');
    bar.append(this.hpFill);
    const stam = el('div', 't-stam');
    this.stamFill = el('i');
    stam.append(this.stamFill);
    hp.append(el('span', 't-hp-label', 'HP'), this.hpVal, bar, stam);

    const row = el('div', 't-wrow');
    this.cards = [0, 1].map((i) => {
      const c = el('button', 't-card');
      c.type = 'button';
      const num = el('em', 't-slot', String(i + 1));
      const img = el('img');
      img.alt = '';
      const name = el('span', 't-wname');
      const ammo = el('b', 't-ammo');
      c.append(num, img, name, ammo);
      this.bindTap(c, () => this.selectCard(i));
      return { c, img, name, ammo, id: null };
    });
    const swap = el('button', 't-mini swap');
    swap.type = 'button';
    swap.innerHTML = ICONS.swap;
    swap.setAttribute('aria-label', 'DEĞİŞTİR');
    this.bindTap(swap, () => this.tapKey('KeyQ'));
    const side = el('div', 't-wside');
    this.reloadBtn = el('button', 't-mini reload');
    this.reloadBtn.type = 'button';
    this.reloadBtn.innerHTML = ICONS.reload;
    this.reloadBtn.setAttribute('aria-label', 'DOLDUR');
    this.bindTap(this.reloadBtn, () => this.tapKey('KeyR'));
    this.modeBtn = el('button', 't-mode', 'OTO');
    this.modeBtn.type = 'button';
    this.bindTap(this.modeBtn, () => {
      if (this.modeBtn.classList.contains('off')) return;
      this.semi = !this.semi;
      this.cache.mode = null;
    });
    side.append(this.reloadBtn, this.modeBtn);
    row.append(this.cards[0].c, swap, this.cards[1].c, side);
    this.swapBtn = swap;
    box.append(hp, row);
    return box;
  }

  /** Dik tutulunca uyarı: yazılı çizgi roman paneli; "DİKEY DEVAM ET" ile bu oturumda bir daha çıkmaz */
  buildRotate() {
    const rotate = el('div', 't-rotate');
    rotate.innerHTML = `<div class="t-rotate-box">
      <svg class="t-rotate-phone" viewBox="0 0 64 64" aria-hidden="true">
        <path class="arc" d="M50 14a26 26 0 0 1 6 22"/><path class="tip" d="M58.5 30.5l-2.5 7-5.5-5z"/>
        <g class="phone"><rect x="20" y="8" width="24" height="44" rx="5"/><rect class="scr" x="24" y="14" width="16" height="30" rx="1.5"/><circle cx="32" cy="48" r="1.6"/></g>
      </svg>
      <b>TELEFONU YAN ÇEVİR</b>
      <small>Yatay ekranda görüş daha geniş, kontroller daha rahat</small>
      <button type="button" class="btn small">DİKEY DEVAM ET</button>
    </div>`;
    rotate.querySelector('button').addEventListener('click', (e) => {
      e.stopPropagation();
      document.body.classList.add('rotate-ok');
    });
    for (const ev of ['touchstart', 'touchmove', 'pointerdown']) rotate.addEventListener(ev, (e) => e.stopPropagation());
    return rotate;
  }

  // ---------------- Düğme davranışları ----------------

  tapKey(code) {
    this.input.virtualKey(code, true);
    setTimeout(() => this.input.virtualKey(code, false), 60);
  }

  /** Dokunma + fare (masaüstünde ?touch=1 ile denemek için) ile tek basış */
  bindTap(b, fn) {
    const down = (e) => {
      e.preventDefault();
      if (this.editing) return;
      b.classList.add('on');
      fn();
    };
    const up = (e) => {
      e.preventDefault();
      b.classList.remove('on');
    };
    b.addEventListener('touchstart', down, { passive: false });
    b.addEventListener('touchend', up, { passive: false });
    b.addEventListener('touchcancel', up, { passive: false });
    b.addEventListener('mousedown', down);
    b.addEventListener('mouseup', up);
    b.addEventListener('mouseleave', () => b.classList.remove('on'));
  }

  bindButton(b, kind, value) {
    const input = this.input;
    const down = (e) => {
      e.preventDefault();
      if (this.editing) return;
      b.classList.add('on');
      if (kind === 'key') input.virtualKey(value, true);
      else if (kind === 'tap') this.tapKey(value);
      else if (kind === 'nade') this.tapKey('Digit4');
      else if (kind === 'mouse') {
        // TEK modunda otomatik silah: her basış bir atış (Game.touchSemi okur)
        input.virtualMouse(value, true);
      } else if (kind === 'toggle' || kind === 'mouse-toggle') {
        const on = !this.toggles.has(value);
        if (on) this.toggles.add(value);
        else this.toggles.delete(value);
        if (kind === 'toggle') input.virtualKey(value, on);
        else input.virtualMouse(value, on);
        b.classList.toggle('latched', on);
      } else if (kind === 'eye') this.freeLook(true);
      else if (kind === 'pause') input.unlock();
    };
    const up = (e) => {
      e.preventDefault();
      b.classList.remove('on');
      if (this.editing) return;
      if (kind === 'key') input.virtualKey(value, false);
      else if (kind === 'mouse') input.virtualMouse(value, false);
      else if (kind === 'eye') this.freeLook(false);
    };
    b.addEventListener('touchstart', down, { passive: false });
    b.addEventListener('touchend', up, { passive: false });
    b.addEventListener('touchcancel', up, { passive: false });
    b.addEventListener('mousedown', down);
    b.addEventListener('mouseup', up);
  }

  /** Serbest bakış: göz basılıyken etrafa bak, bırakınca bakış eski yönüne döner */
  freeLook(on) {
    const lp = this.game?.local;
    if (!lp) return;
    if (on) {
      this.eyeFrom = [lp.yaw, lp.pitch];
      this.btn.eye.classList.add('latched');
      document.body.classList.add('free-look');
    } else if (this.eyeFrom) {
      [lp.yaw, lp.pitch] = this.eyeFrom;
      this.eyeFrom = null;
      this.btn.eye.classList.remove('latched');
      document.body.classList.remove('free-look');
    }
  }

  /** Silah kartı: o yuvadaki silahı ele al (zaten eldeyse dokunuş şarjör değiştirir) */
  selectCard(i) {
    const id = this.cards[i].id;
    const wp = this.game?.weapon;
    if (!id || !wp) return;
    if (wp.current === id) return this.tapKey('KeyR');
    const slot = SLOT_OF_CAT[WEAPONS[id].cat];
    if (slot) this.tapKey(`Digit${slot}`);
  }

  bindStick(zone) {
    let id = null;
    let cx = 0;
    let cy = 0;
    const set = (x, y) => {
      const dx = x - cx;
      const dy = y - cy;
      const len = Math.hypot(dx, dy);
      const k = len > STICK_R ? STICK_R / len : 1;
      this.knob.style.transform = `translate(${dx * k}px, ${dy * k}px)`;
      const nx = (dx * k) / STICK_R;
      const ny = (dy * k) / STICK_R;
      const input = this.input;
      input.virtualKey('KeyW', ny < -0.35);
      input.virtualKey('KeyS', ny > 0.35);
      input.virtualKey('KeyA', nx < -0.35);
      input.virtualKey('KeyD', nx > 0.35);
      const run = ny < -RUN_AT * 0.9 && Math.hypot(nx, ny) > RUN_AT;
      input.virtualKey('ShiftLeft', run);
      this.base.classList.toggle('run', run);
    };
    const release = () => {
      id = null;
      this.knob.style.transform = '';
      this.base.classList.remove('active', 'run');
      this.base.style.left = '';
      this.base.style.top = '';
      for (const k of ['KeyW', 'KeyS', 'KeyA', 'KeyD', 'ShiftLeft']) this.input.virtualKey(k, false);
    };
    zone.addEventListener('touchstart', (e) => {
      e.preventDefault();
      if (id !== null || this.editing) return;
      const t = e.changedTouches[0];
      id = t.identifier;
      // Joystick parmağın değdiği yere gelir; bırakınca yerine (ayarlanan konuma) döner
      const r = zone.getBoundingClientRect();
      cx = t.clientX;
      cy = t.clientY;
      const home = this.base.getBoundingClientRect();
      const hx = home.left + home.width / 2;
      const hy = home.top + home.height / 2;
      this.base.style.left = `${this.base.offsetLeft + (t.clientX - hx)}px`;
      this.base.style.top = `${this.base.offsetTop + (t.clientY - hy)}px`;
      void r;
      this.base.classList.add('active');
      set(cx, cy);
    }, { passive: false });
    zone.addEventListener('touchmove', (e) => {
      e.preventDefault();
      for (const t of e.changedTouches) if (t.identifier === id) set(t.clientX, t.clientY);
    }, { passive: false });
    const end = (e) => {
      for (const t of e.changedTouches) if (t.identifier === id) release();
    };
    zone.addEventListener('touchend', end);
    zone.addEventListener('touchcancel', end);
  }

  /** Parmakla bakış: dokunuşun kayması fare hareketi gibi. passive: düğmenin kendi olaylarına dokunma */
  bindLook(zone, passive = false) {
    const last = new Map();
    zone.addEventListener('touchstart', (e) => {
      if (!passive) e.preventDefault();
      for (const t of e.changedTouches) last.set(t.identifier, [t.clientX, t.clientY]);
      if (!passive) this.tapAt = performance.now();
    }, { passive: false });
    zone.addEventListener('touchmove', (e) => {
      if (!passive) e.preventDefault();
      if (this.editing) return;
      for (const t of e.changedTouches) {
        const p = last.get(t.identifier);
        if (!p) continue;
        this.input.addLook((t.clientX - p[0]) * LOOK_SENS, (t.clientY - p[1]) * LOOK_SENS);
        last.set(t.identifier, [t.clientX, t.clientY]);
      }
    }, { passive: false });
    const end = (e) => {
      for (const t of e.changedTouches) last.delete(t.identifier);
      // Bakış alanına kısa dokunuş: izleyiciyken diğer oyuncuya geçmek için (ateş etmez)
      if (!passive && performance.now() - (this.tapAt ?? 0) < 200) this.input.tapped = true;
    };
    zone.addEventListener('touchend', end);
    zone.addEventListener('touchcancel', end);
  }

  // ---------------- Her kare ----------------

  /** show: oyun sürüyor ve "kilitli"; game: durum okumak için (silah, can, takım) */
  update(show, game) {
    this.game = game;
    if (game) game.touchSemi = this.semi;
    show = (show && this.input.touch) || this.editing;
    if (show !== this.visible) {
      this.visible = show;
      this.root.classList.toggle('hidden', !show);
      document.body.classList.toggle('touch-play', show);
      if (!show) this.releaseAll();
    }
    if (show && game?.weapon) this.refresh(game);
  }

  releaseAll() {
    for (const v of this.toggles) {
      if (v === 2) this.input.virtualMouse(2, false);
      else this.input.virtualKey(v, false);
    }
    this.toggles.clear();
    for (const b of this.root.querySelectorAll('.latched')) b.classList.remove('latched');
    if (this.eyeFrom) this.freeLook(false);
  }

  /** Değişen parçayı yeniden çiz (key aynıysa dokunma) */
  set(key, value, fn) {
    if (this.cache[key] === value) return;
    this.cache[key] = value;
    fn();
  }

  refresh(g) {
    const wp = g.weapon;
    const alive = g.alive && g.state !== 'ended';
    this.root.classList.toggle('dead', !alive && !this.editing);
    // Can ve stamina
    const hp = alive ? Math.max(0, Math.round(g.hp)) : 0;
    this.set('hp', hp, () => {
      this.hpVal.textContent = hp;
      this.hpFill.style.width = `${(hp / PLAYER.MAX_HP) * 100}%`;
      this.hpFill.parentElement.classList.toggle('low', hp < PLAYER.MAX_HP * 0.3);
    });
    const st = g.local ? Math.round((g.local.stamina / PLAYER.STAMINA_MAX) * 40) / 40 : 1;
    this.set('stam', `${st}|${g.local?.exhausted}`, () => {
      this.stamFill.style.width = `${st * 100}%`;
      this.stamFill.parentElement.classList.toggle('tired', !!g.local?.exhausted);
    });

    // Silah kartları: ana silah ve tabanca (Silah Yarışı'nda tek silah)
    const guns = wp.owned.filter((id) => ['primary', 'pistol'].includes(WEAPONS[id].cat) || wp.loadout.only);
    const slots = [guns[0] ?? null, wp.loadout.only ? null : (guns[1] ?? null)];
    const ammoOf = (id) => {
      const w = WEAPONS[id];
      if (w.kind === 'gun') return `${wp.ammo[id] ?? 0}<small>/${wp.reserve[id] ?? 0}</small>`;
      if (w.kind === 'bow') return `${wp.arrows[wp.arrowType] ?? 0}<small> OK</small>`;
      if (w.kind === 'grenade') return `×${wp.nades[id] ?? 0}`;
      return '∞';
    };
    slots.forEach((id, i) => {
      const card = this.cards[i];
      const key = id ? `${id}|${ammoOf(id)}|${wp.current === id}|${wp.reloading}|${!!g.hud?.icons?.[id]}` : 'none';
      this.set(`card${i}`, key, () => {
        card.id = id;
        card.c.classList.toggle('hidden', !id);
        if (!id) return;
        const w = WEAPONS[id];
        const active = wp.current === id;
        const icon = g.hud?.icons?.[id];
        card.img.classList.toggle('hidden', !icon);
        if (icon && card.img.src !== icon) card.img.src = icon;
        card.name.textContent = w.NAME;
        card.ammo.innerHTML = active && wp.reloading ? '<small>DOLDURULUYOR</small>' : ammoOf(id);
        card.c.classList.toggle('active', active);
        const empty = w.kind === 'gun' && !(wp.ammo[id] > 0) && !(wp.reserve[id] > 0);
        card.c.classList.toggle('empty', empty);
        card.c.classList.toggle('low', w.kind === 'gun' && wp.ammo[id] <= Math.max(1, Math.floor(w.MAG_SIZE / 6)));
      });
    });
    this.swapBtn.classList.toggle('off', !wp.quickSwitchTarget);
    const def = wp.def;
    const canReload = def.kind === 'gun' && !wp.reloading && wp.ammo[wp.current] < def.MAG_SIZE && wp.reserve[wp.current] > 0;
    this.reloadBtn.classList.toggle('off', !canReload);
    this.reloadBtn.classList.toggle('spin', !!wp.reloading);
    const autoGun = def.kind === 'gun' && def.AUTO;
    this.set('mode', `${autoGun}|${this.semi}`, () => {
      this.modeBtn.textContent = !autoGun ? 'TEK' : this.semi ? 'TEK' : 'OTO';
      this.modeBtn.classList.toggle('off', !autoGun);
      this.modeBtn.classList.toggle('semi', autoGun && this.semi);
    });

    // Ekipman: bomba (adet), bıçak, kanca (bekleme)
    const nadeId = wp.slotWeapon(4);
    const nadeN = nadeId ? (wp.nades[nadeId] ?? 0) : 0;
    this.set('nade', `${nadeId}|${nadeN}|${wp.current === nadeId}`, () => {
      const b = this.btn.nade;
      b.classList.toggle('hidden', !nadeId);
      b.querySelector('.t-count').textContent = nadeN;
      b.classList.toggle('empty', nadeN <= 0);
      b.classList.toggle('active', wp.current === nadeId);
      b.dataset.name = nadeId ? WEAPONS[nadeId].NAME : '';
    });
    const hasKnife = wp.owned.includes('knife');
    this.set('knife', `${hasKnife}|${wp.current === 'knife'}`, () => {
      this.btn.knife.classList.toggle('hidden', !hasKnife);
      this.btn.knife.classList.toggle('active', wp.current === 'knife');
    });
    const cd = alive ? Math.max(0, Math.ceil(((g.nextHook ?? 0) - performance.now()) / 1000)) : 0;
    this.set('hook', cd, () => {
      this.btn.hook.querySelector('.t-count').textContent = cd > 0 ? cd : '';
      this.btn.hook.classList.toggle('cool', cd > 0);
    });

    this.refreshInfo(g);
  }

  /** Sol üst: takımlı modlarda takım arkadaşları, takımsız modlarda ilk 4 oyuncu */
  refreshInfo(g) {
    const roster = [...(g.roster?.values() ?? [])];
    const isAlive = (p) => (p.id === g.myId ? g.alive : g.remotes?.get(p.id)?.alive !== false);
    const kills = (p) => g.stats?.get(p.id)?.k ?? 0;
    const solo = ['ffa', 'gun', 'tourney'].includes(g.mode);
    const total = roster.length;
    const living = roster.filter(isAlive).length;
    let rows;
    if (solo) rows = roster.slice().sort((a, b) => kills(b) - kills(a)).slice(0, 4);
    else rows = roster.filter((p) => p.team === g.team).sort((a, b) => (a.id === g.myId ? -1 : b.id === g.myId ? 1 : 0)).slice(0, 4);
    const hp = Math.round(g.alive ? g.hp : 0);
    const key = `${living}/${total}|${kills({ id: g.myId })}|${solo}|${g.team}|${rows.map((p) => `${p.id}:${p.name}:${isAlive(p)}:${kills(p)}`).join(',')}|${hp}`;
    this.set('info', key, () => {
      this.aliveVal.textContent = `${living}/${total}`;
      this.killVal.textContent = kills({ id: g.myId });
      this.teamList.replaceChildren();
      for (const p of rows) {
        const me = p.id === g.myId;
        const on = isAlive(p);
        const li = el('li', `${on ? '' : 'down'}${me ? ' me' : ''}`);
        const color = solo ? (me ? '#e2b65a' : '#f6efdd') : TEAM_INFO[p.team]?.color ?? '#f6efdd';
        li.style.setProperty('--c', color);
        const dot = el('i', 't-dot');
        if (!on) dot.innerHTML = ICONS.skull;
        li.append(dot, el('span', 't-name', p.name));
        if (me && on) {
          const bar = el('em', 't-mini-hp');
          const f = el('i');
          f.style.width = `${(hp / PLAYER.MAX_HP) * 100}%`;
          bar.append(f);
          li.append(bar);
        }
        li.append(el('b', 't-k', String(kills(p))));
        this.teamList.append(li);
      }
    });
  }

  // ---------------- HUD düzenleyici ----------------

  loadLayout() {
    try {
      return JSON.parse(localStorage.getItem(LAYOUT_KEY)) ?? {};
    } catch {
      return {};
    }
  }

  /** Her parça için kaydırma (px) ve boyut CSS değişkenleriyle uygulanır */
  applyLayout(layout = this.layout) {
    for (const node of this.root.querySelectorAll('[data-edit]')) {
      const l = layout[node.dataset.edit];
      node.style.setProperty('--dx', `${l?.x ?? 0}px`);
      node.style.setProperty('--dy', `${l?.y ?? 0}px`);
      node.style.setProperty('--s', String(l?.s ?? 1));
    }
  }

  buildEditor() {
    const bar = el('div', 't-editbar');
    bar.innerHTML = `
      <b>HUD DÜZENLE</b>
      <small class="t-edit-hint">Sürükle: taşı · Dokun: seç</small>
      <span class="t-edit-sel"></span>
      <span class="t-edit-size">
        <button type="button" class="btn small" data-e="minus">−</button>
        <em class="t-edit-pct">100%</em>
        <button type="button" class="btn small" data-e="plus">+</button>
      </span>
      <button type="button" class="btn small alt" data-e="reset">SIFIRLA</button>
      <button type="button" class="btn small alt" data-e="cancel">VAZGEÇ</button>
      <button type="button" class="btn small" data-e="save">KAYDET</button>`;
    for (const ev of ['touchstart', 'pointerdown', 'mousedown']) bar.addEventListener(ev, (e) => e.stopPropagation());
    bar.addEventListener('click', (e) => {
      const a = e.target.closest('[data-e]')?.dataset.e;
      if (!a) return;
      if (a === 'minus' || a === 'plus') this.resizeSel(a === 'plus' ? 0.1 : -0.1);
      else if (a === 'reset') {
        this.draft = {};
        this.applyLayout(this.draft);
        this.selectEdit(this.sel);
      } else if (a === 'cancel') this.endEdit(false);
      else if (a === 'save') this.endEdit(true);
    });
    this.editBar = bar;
    return bar;
  }

  /** Düzenleyiciyi aç: done() kapanınca çağrılır (duraklatma menüsüne dönmek için) */
  edit(done) {
    this.editing = true;
    this.onEditDone = done;
    this.draft = structuredClone(this.layout);
    this.releaseAll();
    this.root.classList.add('editing');
    document.body.classList.add('hud-editing');
    this.update(true, this.game);
    this.selectEdit('fire');
    if (!this.editBound) this.bindEditDrag();
  }

  endEdit(save) {
    if (save) {
      this.layout = this.draft;
      try {
        localStorage.setItem(LAYOUT_KEY, JSON.stringify(this.layout));
      } catch {
        /* kayıt yapılamadı: bu oturumda yine geçerli */
      }
    }
    this.applyLayout(this.layout);
    this.editing = false;
    this.root.classList.remove('editing');
    document.body.classList.remove('hud-editing');
    for (const n of this.root.querySelectorAll('.sel')) n.classList.remove('sel');
    this.update(false, this.game);
    this.onEditDone?.();
  }

  selectEdit(id) {
    this.sel = id;
    for (const n of this.root.querySelectorAll('[data-edit]')) n.classList.toggle('sel', n.dataset.edit === id);
    this.editBar.querySelector('.t-edit-sel').textContent = EDITABLE[id] ?? '';
    const s = this.draft?.[id]?.s ?? 1;
    this.editBar.querySelector('.t-edit-pct').textContent = `${Math.round(s * 100)}%`;
  }

  resizeSel(d) {
    if (!this.sel) return;
    const l = (this.draft[this.sel] ??= { x: 0, y: 0, s: 1 });
    l.s = Math.round(Math.max(0.6, Math.min(1.6, (l.s ?? 1) + d)) * 10) / 10;
    this.applyLayout(this.draft);
    this.selectEdit(this.sel);
  }

  /** Düzenleme modunda parçaları parmakla / fareyle sürükle */
  bindEditDrag() {
    this.editBound = true;
    let drag = null;
    const start = (x, y, target) => {
      if (!this.editing) return false;
      const node = target.closest?.('[data-edit]');
      if (!node || !this.root.contains(node)) return false;
      const id = node.dataset.edit;
      this.selectEdit(id);
      const l = (this.draft[id] ??= { x: 0, y: 0, s: 1 });
      drag = { id, x, y, ox: l.x ?? 0, oy: l.y ?? 0 };
      return true;
    };
    const move = (x, y) => {
      if (!drag) return;
      const l = this.draft[drag.id];
      l.x = Math.round(drag.ox + x - drag.x);
      l.y = Math.round(drag.oy + y - drag.y);
      this.applyLayout(this.draft);
    };
    const end = () => {
      drag = null;
    };
    // Yakalama aşamasında: düğmelerin kendi olayları düzenlemede çalışmasın
    this.root.addEventListener('touchstart', (e) => {
      if (!this.editing || this.editBar.contains(e.target)) return;
      const t = e.changedTouches[0];
      if (start(t.clientX, t.clientY, e.target)) {
        e.preventDefault();
        e.stopPropagation();
      }
    }, { capture: true, passive: false });
    this.root.addEventListener('touchmove', (e) => {
      if (!drag) return;
      e.preventDefault();
      e.stopPropagation();
      const t = e.changedTouches[0];
      move(t.clientX, t.clientY);
    }, { capture: true, passive: false });
    this.root.addEventListener('touchend', end, true);
    this.root.addEventListener('mousedown', (e) => {
      if (!this.editing || this.editBar.contains(e.target)) return;
      if (start(e.clientX, e.clientY, e.target)) {
        e.preventDefault();
        e.stopPropagation();
      }
    }, true);
    window.addEventListener('mousemove', (e) => move(e.clientX, e.clientY));
    window.addEventListener('mouseup', end);
  }
}
