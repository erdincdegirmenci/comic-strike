/**
 * Telefon / tablet için ekran kontrolleri. Input'a sanal tuşlar yollar; oyun kodu klavye-fareden
 * farkını bilmez. Sol alt: hareket joystick'i (sonuna kadar itince koşar). Ekranın sağ yarısı:
 * parmakla bakış. Sağ altta düğmeler. ⏸ menüyü açar.
 */
// Çizgi roman tarzı mürekkep ikonlar (24x24, kalın yuvarlak uçlu çizgi; dolgu renkleri CSS'ten gelir)
const S = (body) => `<svg viewBox="0 0 24 24" aria-hidden="true">${body}</svg>`;
const ICONS = {
  // Ateş: patlama yıldızı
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
};
const BUTTONS = [
  // [kimlik, erişilebilirlik adı, tür, değer, sınıf]  tür: key (basılı tut), tap (tek basış), mouse, toggle
  ['fire', 'ATEŞ', 'mouse', 0, 'big fire'],
  ['aim', 'NİŞAN', 'mouse-toggle', 2, 'aim'],
  ['jump', 'ZIPLA', 'key', 'Space', 'jump'],
  ['crouch', 'EĞİL', 'toggle', 'KeyC', 'crouch'],
  ['reload', 'R', 'tap', 'KeyR', 'reload'],
  ['swap', 'Q', 'tap', 'KeyQ', 'swap'],
  ['nade', 'BOMBA', 'tap', 'Digit4', 'nade'],
  ['knife', 'BIÇAK', 'tap', 'Digit3', 'knife'],
  ['hook', 'KANCA', 'tap', 'KeyF', 'hook'],
  ['use', 'E', 'tap', 'KeyE', 'use'],
  ['score', null, 'key', 'Tab', 'score'],
  ['pause', null, 'pause', null, 'pause'],
];
const LOOK_SENS = 1.7; // parmağın 1 pikseli farenin kaç pikseli gibi
const RUN_AT = 0.92; // joystick bu kadar itilince koşar

export class TouchControls {
  constructor(input) {
    this.input = input;
    this.visible = false;
    this.toggles = new Set();
    this.build();
  }

  build() {
    const root = document.createElement('div');
    root.id = 'touch-ui';
    root.className = 'hidden';
    // Bakış alanı (sağ yarı) ve joystick alanı (sol yarı) en altta; düğmeler üstte
    const look = document.createElement('div');
    look.className = 't-look';
    const stick = document.createElement('div');
    stick.className = 't-stick';
    const base = document.createElement('div');
    base.className = 't-base';
    const knob = document.createElement('div');
    knob.className = 't-knob';
    base.append(knob);
    stick.append(base);
    root.append(look, stick);
    this.base = base;
    this.knob = knob;
    const pad = document.createElement('div');
    pad.className = 't-buttons';
    for (const [id, label, kind, value, cls] of BUTTONS) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `t-btn ${cls}`;
      b.dataset.id = id;
      b.setAttribute('aria-label', label ?? id);
      b.innerHTML = ICONS[id]; // sadece ikon: etiketler çeviride uzayıp düğmeden taşıyordu
      this.bindButton(b, kind, value);
      pad.append(b);
    }
    root.append(pad);
    // Dik tutulunca uyarı: yazılı çizgi roman paneli (dönen telefon çizimi + açıklama). "DİKEY DEVAM ET"
    // ile bu oturumda bir daha çıkmaz.
    const rotate = document.createElement('div');
    rotate.className = 't-rotate';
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
    root.append(rotate);
    document.body.append(root);
    this.root = root;
    this.bindStick(stick);
    this.bindLook(look);
    // Ateş düğmesine basılıyken parmak kaydırılırsa bakış da döner
    this.bindLook(pad.querySelector('.fire'), true);
    root.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  bindButton(b, kind, value) {
    const input = this.input;
    const down = (e) => {
      e.preventDefault();
      b.classList.add('on');
      if (kind === 'key') input.virtualKey(value, true);
      else if (kind === 'tap') {
        input.virtualKey(value, true);
        setTimeout(() => input.virtualKey(value, false), 60);
      } else if (kind === 'mouse') input.virtualMouse(value, true);
      else if (kind === 'toggle' || kind === 'mouse-toggle') {
        const on = !this.toggles.has(value);
        if (on) this.toggles.add(value);
        else this.toggles.delete(value);
        if (kind === 'toggle') input.virtualKey(value, on);
        else input.virtualMouse(value, on);
        b.classList.toggle('latched', on);
      } else if (kind === 'pause') input.unlock();
    };
    const up = (e) => {
      e.preventDefault();
      b.classList.remove('on');
      if (kind === 'key') input.virtualKey(value, false);
      else if (kind === 'mouse') input.virtualMouse(value, false);
    };
    b.addEventListener('touchstart', down, { passive: false });
    b.addEventListener('touchend', up, { passive: false });
    b.addEventListener('touchcancel', up, { passive: false });
    // Fareyle de denenebilsin (masaüstünde ?touch=1)
    b.addEventListener('mousedown', down);
    b.addEventListener('mouseup', up);
  }

  bindStick(zone) {
    let id = null;
    let cx = 0;
    let cy = 0;
    const R = 60;
    const set = (x, y) => {
      const dx = x - cx;
      const dy = y - cy;
      const len = Math.hypot(dx, dy);
      const k = len > R ? R / len : 1;
      this.knob.style.transform = `translate(${dx * k}px, ${dy * k}px)`;
      const nx = (dx * k) / R;
      const ny = (dy * k) / R;
      const input = this.input;
      input.virtualKey('KeyW', ny < -0.35);
      input.virtualKey('KeyS', ny > 0.35);
      input.virtualKey('KeyA', nx < -0.35);
      input.virtualKey('KeyD', nx > 0.35);
      input.virtualKey('ShiftLeft', ny < -RUN_AT * 0.9 && Math.hypot(nx, ny) > RUN_AT);
    };
    const release = () => {
      id = null;
      this.knob.style.transform = '';
      this.base.classList.remove('active');
      for (const k of ['KeyW', 'KeyS', 'KeyA', 'KeyD', 'ShiftLeft']) this.input.virtualKey(k, false);
    };
    zone.addEventListener('touchstart', (e) => {
      e.preventDefault();
      if (id !== null) return;
      const t = e.changedTouches[0];
      id = t.identifier;
      // Joystick parmağın değdiği yerde belirir
      const r = zone.getBoundingClientRect();
      cx = t.clientX;
      cy = t.clientY;
      this.base.style.left = `${t.clientX - r.left}px`;
      this.base.style.top = `${t.clientY - r.top}px`;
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

  /** Her kare: oyun sürüyor ve "kilitliyse" kontroller görünür */
  update(show) {
    show = show && this.input.touch;
    if (show === this.visible) return;
    this.visible = show;
    this.root.classList.toggle('hidden', !show);
    document.body.classList.toggle('touch-play', show);
    if (!show) {
      // Gizlenirken basılı kalan her şeyi bırak
      for (const v of this.toggles) {
        if (v === 2) this.input.virtualMouse(2, false);
        else this.input.virtualKey(v, false);
      }
      this.toggles.clear();
      for (const b of this.root.querySelectorAll('.latched')) b.classList.remove('latched');
    }
  }
}
