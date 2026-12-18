import RAPIER from '@dimforge/rapier3d-compat';
import { MAPS, DEFAULT_MAP } from '@comic-strike/shared/maps.js';
import { Renderer } from './core/Renderer.js';
import { Input } from './core/Input.js';
import { TouchControls } from './ui/Touch.js';
import { Sfx } from './core/Audio.js';
import { Physics } from './world/Physics.js';
import { buildMap, disposeMap } from './world/MapBuilder.js';
import { Network } from './net/Network.js';
import { HUD } from './ui/HUD.js';
import { Menu } from './ui/Menu.js';
import { loadSettings } from './ui/settings.js';
import { Game } from './Game.js';
import { Chat } from './ui/Chat.js';
import { Vote } from './ui/Vote.js';
import { makeWeaponIcons } from './ui/weaponIcons.js';
import { toon } from './fx/Toon.js';
import { initI18n } from './i18n.js';

async function boot() {
  const settings = loadSettings();
  initI18n(settings.lang); // yazılar seçili dile çevrilsin (sonradan eklenenler de)
  const canvas = document.getElementById('game');
  const view = new Renderer(canvas, settings);

  await RAPIER.init();
  const physics = new Physics();
  // Harita yükleyici: maç/lobi haritası değişince eskisini kaldırıp yenisini kurar
  const world = {
    id: null,
    group: null,
    get map() {
      return MAPS[this.id];
    },
    load(id) {
      if (!MAPS[id]) id = DEFAULT_MAP;
      if (id === this.id) return;
      if (this.group) disposeMap(this.group, view.scene, physics);
      this.id = id;
      this.group = buildMap(MAPS[id], view.scene, physics);
      view.setSky(MAPS[id].sky);
      view.refreshShadows(); // statik gölge haritası yeni harita için bir kez çizilsin
      physics.step();
    },
    /** Haritadaki hareketli tren (yoksa undefined) */
    get train() {
      return this.group?.userData.train;
    },
    /** Harita düzenekleri (yoksa undefined) */
    get gadgets() {
      return this.group?.userData.gadgets;
    },
  };
  world.load(DEFAULT_MAP);

  // Çizgi roman fontu canvas yazılarında da kullanılsın diye yüklenmesini bekle (en fazla 1.5 sn)
  try {
    await Promise.race([document.fonts.load('40px Bangers'), new Promise((r) => setTimeout(r, 1500))]);
  } catch {
    /* font yoksa Impact kullanılır */
  }

  const input = new Input(canvas);
  const touch = new TouchControls(input); // telefon / tablet: ekran düğmeleri
  document.body.classList.toggle('touch', input.touch);
  const sfx = new Sfx();
  sfx.setVolume(settings.volume);
  const hud = new HUD();
  const net = new Network();
  const game = new Game({ view, physics, input, sfx, hud, net, settings, world });
  const menu = new Menu({ net, game, input, sfx, settings, view });
  new Chat({ net, input, game, hud });
  new Vote({ net, game, hud });
  // Öldürme akışındaki silah resimleri: oyunun kendi modellerinden bir kez çizilir
  try {
    hud.setWeaponIcons(makeWeaponIcons(view.renderer, game.weapon, [toon('#f1c27d', 'view')]));
  } catch (err) {
    console.warn('Silah ikonları oluşturulamadı', err);
  }
  menu.show('main');
  menu.openInvite(); // ?oda=KOD davet bağlantısı
  menu.touch = touch; // duraklatma menüsündeki HUD'U DÜZENLE için
  window.__comic = { game, menu, view, touch }; // tarayıcı konsolundan hata ayıklamak için

  // Ana döngü
  let last = performance.now();
  let orbit = 0;
  const frame = (now) => {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (game.active) {
      physics.step();
      game.update(dt);
    } else {
      // Menü arkasında haritanın üzerinde yavaşça dönen kamera
      orbit += dt * 0.06;
      const b = world.map.bounds;
      view.camera.position.set(Math.sin(orbit) * b.x * 0.9, 19, Math.cos(orbit) * b.z * 0.85);
      view.camera.rotation.set(0, 0, 0);
      view.camera.lookAt(0, 2, 0);
    }
    view.render(game.active ? game.weapon : null);
    touch.update(game.active && input.locked && game.state !== 'ended', game);
    input.endFrame();
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

boot().catch((err) => {
  console.error(err);
  const m = document.getElementById('loading-msg');
  if (m) m.textContent = `Hata: ${err.message}`;
});
