/**
 * Telefon / tablet için ekran kontrolleri. Input'a sanal tuşlar yollar; oyun kodu klavye-fareden
 * farkını bilmez. Sol alt: hareket joystick'i (sonuna kadar itince koşar). Ekranın sağ yarısı:
 * parmakla bakış. Sağ altta düğmeler. ⏸ menüyü açar.
 */
const BUTTONS = [
  // [kimlik, yazı, tür, değer, sınıf]  tür: key (basılı tut), tap (tek basış), mouse, toggle
  ['fire', '🔫', 'mouse', 0, 'big fire'],
  ['aim', '🎯', 'mouse-toggle', 2, 'aim'],
  ['jump', '⤒', 'key', 'Space', 'jump'],
  ['crouch', '⤓', 'toggle', 'KeyC', 'crouch'],
  ['reload', 'R', 'tap', 'KeyR', 'reload'],
  ['swap', '⇄', 'tap', 'KeyQ', 'swap'],
  ['nade', '💣', 'tap', 'Digit4', 'nade'],
  ['knife', '🔪', 'tap', 'Digit3', 'knife'],
  ['hook', '🪝', 'tap', 'KeyF', 'hook'],
  ['use', 'E', 'tap', 'KeyE', 'use'],
  ['score', '☰', 'key', 'Tab', 'score'],
  ['pause', '⏸', 'pause', null, 'pause'],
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
      b.textContent = label;
      this.bindButton(b, kind, value);
      pad.append(b);
    }
    root.append(pad);
    const rotate = document.createElement('div');
    rotate.className = 't-rotate';
    rotate.textContent = '📱↻ Telefonu yan çevir';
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
