// ======================================================================
// CHAOS INDUSTRIAL ARENA — terk edilmiş, askeri amaçlı endüstriyel araştırma ve üretim tesisi.
// Kırmızı takım -Z (güney), mavi takım +Z (kuzey) ucunda doğar; harita Z=0'a göre aynalanır.
// Altı bölge batıdan doğuya, iki takıma da eşit uzaklıkta (Z=0 hattının üstünde) dizilir:
//
//   x -54 ─ -40   D. KESKİN NİŞANCI KULESİ  7 m'lik kule: iki yandan merdiven + doğudan yük asansörü
//   x -40 ─ -15   B. KONTEYNER DEPOSU       renkli konteynerler, üst üste yığınlar, içinden geçilen konteyner
//   x -14 ─  14   A. MERKEZ ARENA           yükseltilmiş platform (nadir silah), bariyerler, zıplama pedleri
//   x  18 ─  38   C. ARAŞTIRMA LABORATUVARI cam bölmeli beyaz-mavi bina: lobi, iki laboratuvar, koridor
//   x  40 ─  54   F. KONTROL MERKEZİ        mor-mavi oda, dev monitörler, komuta kürsüsü (radar)
//   yer altı      E. YERALTI TÜNELLERİ      batı-doğu ana tünel + iki kuzey-güney tünel (kavşaklı)
//
// Takım üsleri ile merkez arasında avlular, batı ve doğuda servis yolları var: her takımın merkeze
// en az dört yolu olur (orta avlu, depo, laboratuvar, tüneller). Doğuşların önündeki duvar ve
// ortadaki platform, iki üssün birbirini doğrudan görmesini engeller.
// Toplanan eşyalar (silah, bomba, can, zırh, mermi, güçlendirme) map.pickups'ta, patlayıcı variller
// map.barrels'ta; davranışları server/src/Pickups.js, sabitleri shared/pickups.js'te.
// Hatırlatma: karakter 0.4 m'lik basamağı kendiliğinden çıkar, zıplama ~1.1 m, çömelince 1.15 m.
// ======================================================================

/** #rrggbb rengini k oranında koyulaştırır (k<1) ya da açar (k>1) */
function shade(hex, k) {
  const n = parseInt(hex.slice(1), 16);
  const c = (v) => Math.max(0, Math.min(255, Math.round(v * k)));
  const r = c((n >> 16) & 255);
  const g = c((n >> 8) & 255);
  const b = c(n & 255);
  return `#${((r << 16) | (g << 8) | b).toString(16).padStart(6, '0')}`;
}

export function chaosArena(builder) {
  const { boxes, pads, box, rect, wall, stairs, pad, tunnel, finish, exits } = builder();
  const BX = 54; // sınır duvarı X
  const BZ = 40; // sınır duvarı Z
  const NM = { mirror: false };
  const DECO = { solid: false };
  const C = {
    floor: '#c9c3b6',
    arenaFloor: '#e0cfb1',
    depotFloor: '#b7bec6',
    towerFloor: '#c4b8a2',
    labFloor: '#e8f1f8',
    ctrlFloor: '#c8b6e2',
    line: '#ffd23f',
    hazard: '#f4a20c',
    wall: '#9aa3ad',
    wallCap: '#f77f00',
    concrete: '#b5aea4',
    concrete2: '#cfc8bd',
    orange: '#f77f00',
    yellow: '#ffd23f',
    steel: '#adb5bd',
    steelDark: '#6c757d',
    cont1: '#2a6fdb',
    cont2: '#e63946',
    cont3: '#ffb703',
    cont4: '#3a86ff',
    cont5: '#43aa8b',
    cont6: '#8d99ae',
    contRust: '#c8553d',
    wood: '#c97b3d',
    wood2: '#a8652f',
    metalCrate: '#5c677d',
    sand: '#c2b280',
    fence: '#7d8794',
    tank: '#e9ecef',
    tankBand: '#f77f00',
    pipe: '#e9c46a',
    pipe2: '#2a9d8f',
    shed: '#f4a259',
    shedRoof: '#3d405b',
    labWall: '#f8f9fa',
    labWall2: '#dee7ef',
    labBlue: '#2a6fdb',
    labCyan: '#4cc9f0',
    labRoof: '#cfd8e3',
    glass: '#a8dadc',
    bench: '#ffffff',
    benchTop: '#3a86ff',
    rack: '#343a40',
    ctrlWall: '#5a189a',
    ctrlWall2: '#7b2cbf',
    ctrlRoof: '#3c096c',
    screen: '#3a0ca3',
    screenGlow: '#72efdd',
    console: '#4361ee',
    deck: '#9d4edd',
    towerWall: '#7f8c8d',
    barrel: '#d62828',
    barrelHoop: '#6a040f',
    lamp: '#fff3b0',
    red: '#e63946',
    blue: '#2a6fdb',
  };

  // ---------------- Zemin ve sınırlar ----------------
  // Zemin 1 m kalın levha (y -1..0): altından tüneller geçer
  box(0, 0, BX * 2, BZ * 2, 1, C.floor, { y: -1, mirror: false });
  box(0, -BZ, BX * 2 + 1, 1, 5, C.wall);
  box(0, -BZ, BX * 2 + 1.6, 1.6, 0.35, C.wallCap, { y: 5 });
  box(0, -BZ + 0.52, BX * 2 - 1, 0.04, 0.5, C.hazard, DECO);
  for (const sx of [-1, 1]) {
    box(sx * BX, 0, 1, BZ * 2 + 1, 5, C.wall, NM);
    box(sx * BX, 0, 1.6, BZ * 2 + 1.6, 0.35, C.wallCap, { y: 5, mirror: false });
    box(sx * (BX - 0.52), 0, 0.04, BZ * 2 - 1, 0.5, C.hazard, { ...DECO, mirror: false });
  }
  // Duvar boyunca borular (dekor)
  box(0, -BZ + 0.75, BX * 2 - 2, 0.35, 0.35, C.pipe, { ...DECO, y: 3.6 });
  box(0, -BZ + 0.75, BX * 2 - 2, 0.25, 0.25, C.pipe2, { ...DECO, y: 3.1 });

  // Bölge zeminleri (boya, dekor)
  const paint = (x0, x1, z0, z1, color, o = {}) => rect(x0, x1, z0, z1, 0, 0.02, color, { ...DECO, mirror: false, ...o });
  paint(-14, 14, -12.5, 12.5, C.arenaFloor);
  paint(-39.5, -15.5, -20, 20, C.depotFloor);
  paint(-53.5, -39.5, -12, 12, C.towerFloor);
  paint(18, 38, -12, 12, C.labFloor);
  paint(40, 53.5, -10, 10, C.ctrlFloor);
  rect(-12, 12, -39.5, -28.5, 0, 0.025, C.red, { ...DECO, mirrorColor: C.blue });
  // Şerit çizgileri: üsten merkeze ve servis yollarına
  for (let z = -26.5; z < -13; z += 2.6) box(0, z, 0.25, 1.3, 0.03, C.line, DECO);
  for (let x = -50; x < 50; x += 2.6) if (Math.abs(x) > 15.5) box(x, -22.5, 1.3, 0.25, 0.03, C.line, DECO);
  // Merkez arenanın kenar çizgisi
  rect(-14, 14, -12.55, -12.3, 0, 0.03, C.hazard, DECO);

  // ---------------- Patlayıcı variller ----------------
  const barrels = [];
  /** Patlayıcı varil: katı kutu + dekor çemberler; Z≠0 ise aynalanır. Davranışı server/src/Pickups.js */
  const barrel = (x, z, o = {}) => {
    const list = o.mirror === false || z === 0 ? [z] : [z, -z];
    for (const zz of list) {
      box(x, zz, 0.8, 0.8, 1.1, C.barrel, NM);
      box(x, zz, 0.86, 0.86, 0.08, C.barrelHoop, { ...DECO, ...NM, y: 0.28 });
      box(x, zz, 0.86, 0.86, 0.08, C.barrelHoop, { ...DECO, ...NM, y: 0.78 });
      box(x, zz, 0.5, 0.5, 0.02, C.yellow, { ...DECO, ...NM, y: 1.1 });
      barrels.push({ id: barrels.length, c: [x, 0, zz], min: [x - 0.4, 0, zz - 0.4], max: [x + 0.4, 1.1, zz + 0.4] });
    }
  };

  // ---------------- Toplanabilir eşya noktaları ----------------
  const pickups = [];
  /** k: 'w' | 'hp' | 'hp2' | 'armor' | 'ammo' | 'pu'; pool: rastgele seçilecek silah / güçlendirme listesi */
  const item = (x, y, z, k, pool, o = {}) => {
    const { mirror = true, ...rest } = o;
    pickups.push({ p: [x, y, z], k, pool, ...rest });
    if (mirror && z !== 0) pickups.push({ p: [x, y, -z], k, pool, ...rest });
  };
  const RIFLES = ['rifle', 'carbine', 'smg', 'shotgun'];
  const PISTOLS = ['popper', 'revolver', 'cannon'];
  const NADES = ['he', 'flash', 'smoke', 'molotov', 'poison', 'mine', 'frost', 'decoy'];
  const RARE = ['bazooka', 'awp', 'flamer', 'freezer'];

  // ======================================================================
  // A. MERKEZ ARENA (x -14..14, z -12.5..12.5) — turuncu, gri, sarı
  // ======================================================================
  // Yükseltilmiş platform (üstü 2.05 m): batı ve doğudan merdiven, güney ve kuzeyden zıplama pedi
  box(0, 0, 8, 8, 1.85, C.concrete, NM);
  box(0, 0, 8.2, 8.2, 0.2, C.orange, { y: 1.85, mirror: false });
  for (let i = -3; i <= 3; i++) box(i * 1.15, -4.12, 0.55, 0.04, 0.2, i % 2 ? C.yellow : C.steelDark, { ...DECO, y: 1.85 });
  stairs(-7.6, 0, 'x', 1, 2.4, 3.5, 2.05, C.steel, NM);
  stairs(7.6, 0, 'x', -1, 2.4, 3.5, 2.05, C.steel, NM);
  // Platform üstü: üslere bakan bel hizası siperler + köşe sandıkları
  box(0, -3.6, 5.2, 0.4, 1.0, C.yellow, { y: 2.05 });
  box(0, -3.6, 5.3, 0.5, 0.08, C.orange, { ...DECO, y: 3.05 });
  for (const sx of [-1, 1]) box(sx * 3.3, -3.25, 0.9, 0.9, 0.9, C.metalCrate, { y: 2.05 });
  // Nadir silah kürsüsü (dekor halka)
  box(0, 0, 1.8, 1.8, 0.06, C.yellow, { ...DECO, ...NM, y: 2.05 });
  box(0, 0, 1.2, 1.2, 0.07, C.orange, { ...DECO, ...NM, y: 2.05 });
  pad(0, -8, [0, 13, 5.2]);
  // Platformun üstünden geçen sarı vinç köprüsü + tabela
  box(0, -11, 0.8, 0.8, 7.8, C.orange);
  box(0, 0, 0.9, 22.8, 0.8, C.orange, { y: 7, mirror: false });
  box(0, 0, 5.2, 0.25, 1.3, C.yellow, { ...DECO, ...NM, y: 5.5 });
  for (let i = -2; i <= 2; i++) box(i * 1.0, 0, 0.45, 0.3, 1.31, i % 2 ? C.steelDark : C.yellow, { ...DECO, ...NM, y: 5.5 });
  for (const sx of [-1, 1]) box(sx * 2.2, 0, 0.06, 0.06, 0.7, C.steelDark, { ...DECO, ...NM, y: 6.8 });
  // Beton bariyerler ve metal siperler
  for (const sx of [-1, 1]) {
    box(sx * 8, -7, 3, 0.8, 1.1, C.concrete);
    box(sx * 8, -7, 3.05, 0.85, 0.12, C.yellow, { ...DECO, y: 0.5 });
    box(sx * 10.5, -2.6, 0.8, 3, 1.1, C.concrete);
    box(sx * 10.5, -2.6, 0.85, 3.05, 0.12, C.yellow, { ...DECO, y: 0.5 });
    box(sx * 5, -10.6, 2.6, 0.8, 1.1, C.concrete2);
    box(sx * 11, -8.6, 1.4, 1.4, 1.4, C.orange);
    box(sx * 11, -8.6, 1.45, 1.45, 0.1, C.steelDark, { ...DECO, y: 1.4 });
    // Arenanın alçak çevre duvarları (girişler: güney/kuzey ortası ve batı/doğu ortası)
    rect(sx * 13.85, sx * 14.15, -12.5, -5, 0, 1.2, C.concrete);
    rect(sx * 6, sx * 14, -12.65, -12.35, 0, 1.2, C.concrete);
    rect(sx * 13.8, sx * 14.2, -12.5, -5, 1.2, 0.1, C.orange, DECO);
    // Lamba direkleri
    box(sx * 13.3, -11.6, 0.3, 0.3, 5.5, C.steelDark);
    box(sx * 12.8, -11.6, 1.2, 0.5, 0.25, C.lamp, { ...DECO, y: 5.4 });
  }
  barrel(-12.4, -6.2);
  barrel(12.4, -6.2);
  // Eşyalar: platformda nadir silah, çevresinde güçlendirmeler, merdiven dibinde mermi
  item(0, 2.05, 0, 'w', RARE, { rare: true });
  item(-11.8, 0, 0, 'pu', ['dd', 'shield', 'speed']);
  item(11.8, 0, 0, 'pu', ['dd', 'shield', 'speed']);
  item(-5.8, 0, -3.4, 'ammo');
  item(5.8, 0, -3.4, 'ammo');
  item(-8, 0, -9.4, 'nade', NADES);
  // Böcek (2 hak): atınca yerde koşup en yakın rakibi ısırır (server/src/Bugs.js)
  item(-5.8, 0, -5.6, 'nade', ['bug']);
  item(5.8, 0, 5.6, 'nade', ['bug'], { mirror: false });
  item(8, 0, -9.4, 'nade', NADES);

  // ======================================================================
  // B. KONTEYNER DEPOSU (x -39.5..-15.5, z -20..20) — metalik gri, mavi, sarı
  // ======================================================================
  const CL = 6.1;
  const CW = 2.45;
  const CH = 2.6;
  /** Konteyner: along 'x' | 'z' uzun kenar yönü; nervürler ve üst kenar dekor */
  const cont = (cx, cz, along, color, o = {}) => {
    const y = o.y ?? 0;
    const w = along === 'x' ? CL : CW;
    const d = along === 'x' ? CW : CL;
    const mo = o.mirror === undefined ? {} : { mirror: o.mirror };
    box(cx, cz, w, d, CH, color, { ...mo, y });
    box(cx, cz, w + 0.06, d + 0.06, 0.12, shade(color, 0.75), { ...mo, ...DECO, y: y + CH - 0.14 });
    const rib = shade(color, 0.82);
    for (let i = -2; i <= 2; i++) {
      const off = i * 1.15;
      if (along === 'x') box(cx + off, cz, 0.12, d + 0.05, CH - 0.4, rib, { ...mo, ...DECO, y: y + 0.18 });
      else box(cx, cz + off, w + 0.05, 0.12, CH - 0.4, rib, { ...mo, ...DECO, y: y + 0.18 });
    }
    // kapı tarafı: kilit çubukları
    const ex = along === 'x' ? cx + CL / 2 + 0.02 : cx;
    const ez = along === 'x' ? cz : cz + CL / 2 + 0.02;
    for (const s of [-0.5, 0.5]) {
      if (along === 'x') box(ex, cz + s, 0.05, 0.08, CH - 0.3, C.steelDark, { ...mo, ...DECO, y: y + 0.15 });
      else box(cx + s, ez, 0.08, 0.05, CH - 0.3, C.steelDark, { ...mo, ...DECO, y: y + 0.15 });
    }
  };
  /** İçinden geçilen konteyner (iki ucu açık, X yönünde): gizli geçit */
  const hollow = (cx, cz, color) => {
    box(cx, cz - CW / 2 + 0.08, CL, 0.16, CH, color);
    box(cx, cz + CW / 2 - 0.08, CL, 0.16, CH, color);
    box(cx, cz, CL, CW, 0.16, color, { y: CH - 0.16 });
    box(cx, cz, CL, CW, 0.12, shade(color, 0.75), { ...DECO, y: CH - 0.12 });
    box(cx, cz, CL - 0.2, CW - 0.4, 0.02, shade(color, 0.6), DECO);
    for (let i = -2; i <= 2; i++) box(cx + i * 1.15, cz, 0.12, CW + 0.05, CH - 0.4, shade(color, 0.82), { ...DECO, y: 0.18 });
  };

  cont(-19.6, -5, 'z', C.cont1);
  cont(-24, -11, 'x', C.cont2);
  cont(-29, -4, 'z', C.cont5);
  cont(-29, -4, 'z', C.cont3, { y: CH }); // iki katlı yığın: üstüne pedle çıkılır
  cont(-34.5, -12, 'z', C.cont4);
  cont(-21, -17.5, 'x', C.cont3);
  cont(-30, -18.5, 'x', C.cont1);
  // Batı çiti (kule bahçesiyle depo arası): ortada geniş geçit, içinden konteyner geçer
  wall('x', -39.5, -20, -5, 3.2, [{ a: -16.3, b: -13.7, y0: 0, y1: CH }], C.fence);
  rect(-39.7, -39.3, -20, -5, 3.2, 0.12, C.hazard, DECO);
  hollow(-39.5, -15, C.contRust);
  // Konteynerin üstüne tırmanma: sandık basamakları (0.9 → 1.8 → 2.6)
  box(-25.3, -9.3, 0.95, 0.95, 1.8, C.wood);
  box(-25.3, -8.35, 0.95, 0.95, 0.9, C.wood2);
  // Yığının üstüne zıplama pedi (doğuya, yığına doğru fırlatır)
  pad(-33.5, -4, [3.9, 16, 0]);
  // Sandıklar
  box(-17.4, -12.6, 1.1, 1.1, 1.1, C.wood);
  box(-17.4, -12.6, 0.9, 0.9, 0.9, C.wood2, { y: 1.1 });
  box(-31.8, -9.4, 1.2, 1.2, 1.0, C.metalCrate);
  box(-26, -15, 1.1, 1.1, 1.1, C.wood);
  box(-36.6, -5.6, 1.2, 1.2, 1.2, C.metalCrate);
  box(-24.6, -1.4, 1.0, 1.0, 1.0, C.wood, NM);
  box(-23.4, 1.6, 1.0, 1.0, 1.0, C.wood2, NM);
  // Paletler (dekor)
  box(-27.5, -15.6, 1.2, 1.0, 0.15, C.wood2, DECO);
  barrel(-31.6, -16.3);
  barrel(-30.7, -15.9);
  barrel(-17.4, -15.2);
  // Depo lambaları
  for (const x of [-33, -23]) {
    box(x, -19.6, 0.3, 0.3, 5, C.steelDark);
    box(x, -19.1, 0.5, 1.2, 0.25, C.lamp, { ...DECO, y: 4.9 });
  }
  item(-26, 0, -7, 'w', RIFLES);
  item(-36.6, 0, -8, 'w', RIFLES);
  item(-29, CH * 2, -4, 'w', ['lmg']); // yığının tepesinde ağır makineli
  item(-19, 0, -12, 'ammo');
  item(-22.5, 0, -14.4, 'ammo');
  item(-27.6, 0, -16.4, 'nade', NADES);

  // ======================================================================
  // D. KESKİN NİŞANCI KULESİ (x -54..-39.5) — platform 7 m
  // ======================================================================
  const TX = -46;
  const TOP = 7.0;
  box(TX, 0, 5, 5, 0.3, C.towerWall, { y: TOP - 0.3, mirror: false });
  for (const px of [-1, 1]) {
    for (const pz of [-1, 1]) {
      box(TX + px * 2.35, pz * 2.35, 0.3, 0.3, TOP - 0.3, C.steelDark, NM);
      box(TX + px * 2.35, pz * 2.35, 0.2, 0.2, 2.4, C.steelDark, { ...NM, y: TOP });
    }
    // çapraz destekler (dekor)
    for (let y = 1.2; y < TOP - 1; y += 1.8) box(TX + px * 2.35, 0, 0.12, 4.4, 0.12, C.steel, { ...DECO, ...NM, y });
  }
  box(TX, 0, 5.8, 5.8, 0.25, C.orange, { y: TOP + 2.4, mirror: false });
  // Korkuluk siperleri (1.05 m): batı tam; doğuda asansör, güney/kuzeyde merdiven boşluğu
  box(TX - 2.4, 0, 0.2, 5, 1.05, C.towerWall, { y: TOP, mirror: false });
  box(TX + 2.4, -1.9, 0.2, 1.2, 1.05, C.towerWall, { y: TOP });
  box(TX - 1.6, -2.4, 1.8, 0.2, 1.05, C.towerWall, { y: TOP });
  box(TX + 1.6, -2.4, 1.8, 0.2, 1.05, C.towerWall, { y: TOP });
  box(TX, -2.4, 5.0, 0.26, 0.1, C.yellow, { ...DECO, y: TOP + 1.05 });
  // Merdivenler: güneyden ve (aynalanınca) kuzeyden
  stairs(TX, -11.5, 'z', 1, 1.4, 9, TOP, C.steel);
  rect(TX - 0.78, TX - 0.7, -11.5, -2.5, 0, 0.9, C.yellow, DECO);
  // Asansör kılavuz direkleri ve zemin işareti
  for (const s of [-1, 1]) box(-41.0, s * 1.45, 0.2, 0.2, TOP + 2.2, C.yellow, NM);
  box(-42.2, 0, 2.8, 2.8, 0.03, C.hazard, { ...DECO, ...NM });
  // Kule dibinde siperler
  box(-41.5, -6.2, 2.4, 0.8, 1.0, C.sand);
  box(-50.8, -6.5, 0.8, 2.4, 1.0, C.sand);
  box(-44, -14.5, 1.5, 1.5, 1.5, C.concrete);
  box(-51.2, -14, 1.2, 1.2, 1.2, C.metalCrate);
  barrel(-52.2, -3.6);
  item(-47.5, TOP, -1.4, 'w', ['awp'], { mirror: false });
  item(-43.5, 0, -8.2, 'ammo');
  item(-50.8, 0, -10.5, 'hp');

  // ======================================================================
  // Batı servis yolu (x -54..-15, z -40..-20): yakıt tankları, kulübe, tünel girişi
  // ======================================================================
  box(-48, -32, 4, 4, 3.2, C.tank);
  box(-48, -32, 4.06, 4.06, 0.3, C.tankBand, { ...DECO, y: 2.2 });
  box(-48, -32, 3.2, 3.2, 0.4, C.steel, { y: 3.2 });
  box(-45.3, -32, 1.4, 0.4, 0.4, C.pipe, { y: 1.6 });
  // Kulübe (içine girilir): kuzeyde kapı, doğuda pencere
  const shed = (cx, cz) => {
    wall('z', cz - 2.35, cx - 3.5, cx + 3.5, 3.2, [], C.shed);
    wall('z', cz + 2.35, cx - 3.5, cx + 3.5, 3.2, [{ a: cx - 0.8, b: cx + 0.8, y0: 0, y1: 2.4 }], C.shed);
    wall('x', cx - 3.35, cz - 2.2, cz + 2.2, 3.2, [], C.shed);
    wall('x', cx + 3.35, cz - 2.2, cz + 2.2, 3.2, [{ a: cz - 0.7, b: cz + 0.7, y0: 1.05, y1: 2.2 }], C.shed);
    box(cx, cz, 7.3, 5.3, 0.3, C.shedRoof, { y: 3.2 });
    box(cx - 2.2, cz - 1.5, 1.6, 0.8, 0.9, C.wood2);
  };
  shed(-31, -33);
  box(-38, -26, 1.2, 1.2, 1.2, C.wood);
  box(-38, -26, 1.0, 1.0, 1.0, C.wood2, { y: 1.2 });
  box(-17.5, -30.5, 1.4, 1.4, 1.2, C.metalCrate);
  box(-43, -24, 2.6, 0.8, 1.1, C.concrete);
  item(-35.5, 0, -30, 'hp');
  item(-31, 0, -33.5, 'armor');

  // ======================================================================
  // ÜSLER (x -12..12, z -40..-28) ve güney avlusu (z -27..-12.5)
  // ======================================================================
  // Doğuş önü siper duvarı: iki üs birbirini görmesin
  box(0, -27.2, 14, 0.8, 2.4, C.concrete);
  box(0, -27.2, 14.2, 1.0, 0.15, C.orange, { ...DECO, y: 2.4 });
  // Üs arkasında hangar kapısı (dekor) ve yükleme rampaları
  box(0, -39.47, 10, 0.06, 4.2, C.steelDark, DECO);
  for (let i = -4; i <= 4; i++) box(i * 1.1, -39.42, 0.5, 0.04, 4.0, i % 2 ? C.hazard : C.steel, DECO);
  for (const sx of [-1, 1]) {
    box(sx * 10.8, -37.3, 2.4, 4, 0.8, C.concrete2);
    box(sx * 11.2, -30, 1.2, 1.2, 1.2, C.wood);
  }
  // Avlu siperleri
  box(-9, -20, 2.6, 0.8, 1.1, C.concrete);
  box(5.5, -22, 0.8, 2.6, 1.1, C.concrete);
  box(-4, -23.5, 1.1, 1.1, 1.1, C.wood);
  box(3.5, -17, 1.2, 1.2, 1.2, C.metalCrate);
  box(-5.5, -15.5, 1.0, 1.0, 1.0, C.wood2);
  // Avlunun üstünden geçen boru köprüsü (dekor)
  for (const sx of [-1, 1]) box(sx * 14.5, -19, 0.4, 0.4, 4.4, C.steelDark);
  box(0, -19, 29.4, 0.35, 0.35, C.pipe, { ...DECO, y: 4.2 });
  box(0, -19.4, 29.4, 0.25, 0.25, C.pipe2, { ...DECO, y: 4.25 });
  item(-13.5, 0, -22, 'w', PISTOLS);
  item(13.5, 0, -22, 'w', PISTOLS);
  item(1.5, 0, -24.5, 'hp');
  item(-1.5, 0, -24.5, 'nade', ['bug']);

  // ======================================================================
  // C. ARAŞTIRMA LABORATUVARI (x 18..38, z -12..12) — beyaz ve mavi
  // ======================================================================
  const LH = 3.8;
  // Dış duvarlar (güney yarı; kuzey yarı aynalanır). Pencereler cam, kapılar açık.
  wall('x', 18.15, -12, 0, LH, [
    { a: -7, b: -5, y0: 0, y1: 2.5 },
    { a: -11, b: -8.5, y0: 1.0, y1: 2.6 },
    { a: -3.6, b: -1.4, y0: 1.0, y1: 2.6 },
  ], C.labWall);
  wall('z', -11.85, 18, 38, LH, [
    { a: 26.5, b: 29.5, y0: 0, y1: 2.8 },
    { a: 20, b: 24, y0: 1.0, y1: 2.6 },
    { a: 32, b: 36, y0: 1.0, y1: 2.6 },
  ], C.labWall);
  wall('x', 37.85, -12, 0, LH, [
    { a: -1.3, b: 0, y0: 0, y1: 2.5 },
    { a: -9, b: -5, y0: 1.0, y1: 2.6 },
  ], C.labWall);
  box(18.15, -9.75, 0.12, 2.5, 1.6, C.glass, { y: 1.0, glass: true });
  box(18.15, -2.5, 0.12, 2.2, 1.6, C.glass, { y: 1.0, glass: true });
  box(22, -11.85, 4, 0.12, 1.6, C.glass, { y: 1.0, glass: true });
  box(34, -11.85, 4, 0.12, 1.6, C.glass, { y: 1.0, glass: true });
  box(37.85, -7, 0.12, 4, 1.6, C.glass, { y: 1.0, glass: true });
  box(28, 0, 20.4, 24.4, 0.3, C.labRoof, { y: LH, mirror: false });
  box(28, 0, 6, 6, 0.12, C.labCyan, { ...DECO, ...NM, y: LH + 0.3 });
  // Mavi şerit ve büyük kapı çerçevesi (dekor)
  box(28, -12.03, 20.2, 0.06, 0.35, C.labBlue, { ...DECO, y: 3.15 });
  box(17.97, 0, 0.06, 24.2, 0.35, C.labBlue, { ...DECO, ...NM, y: 3.15 });
  box(28, -12.08, 3.6, 0.1, 0.3, C.hazard, { ...DECO, y: 2.8 });
  for (const x of [26.35, 29.65]) box(x, -12.08, 0.3, 0.1, 2.8, C.hazard, DECO);
  box(28, -12.3, 3.2, 0.3, 0.5, C.steelDark, { ...DECO, y: 3.15 }); // yarı açık panjur
  for (const z of [-6, -6.4]) box(17.9, z - 0.2, 0.1, 0.1, 2.5, C.labBlue, DECO);
  // İç bölmeler: ortada koridor (cam duvarlar), güneyde iki laboratuvar (kuzeyde aynası)
  wall('z', -1.6, 25, 37.7, 3.5, [
    { a: 27, b: 28.6, y0: 0, y1: 2.4 },
    { a: 33.8, b: 35.4, y0: 0, y1: 2.4 },
  ], C.glass, { glass: true });
  wall('x', 31.5, -11.7, -1.75, LH, [{ a: -8.2, b: -6.8, y0: 0, y1: 2.4 }], C.labWall2);
  rect(25, 25.3, -11.7, -1.75, 0, LH, C.labWall2);
  // Lobi: resepsiyon, saksılar, bekleme bankı
  box(22, -8.5, 3, 0.8, 1.05, C.labWall2);
  box(22, -8.5, 3.05, 0.85, 0.06, C.labBlue, { ...DECO, y: 1.05 });
  box(19, -11.1, 0.6, 0.6, 1.2, '#52b788');
  box(24.2, -4.8, 2.2, 0.6, 0.5, C.labBlue);
  // Laboratuvar A: deney masaları, bilgisayarlar, kriyo tüpü
  const bench = (x, z, w, d) => {
    box(x, z, w, d, 0.95, C.bench);
    box(x, z, w + 0.04, d + 0.04, 0.06, C.benchTop, { ...DECO, y: 0.95 });
    box(x - w / 4, z, 0.5, 0.3, 0.35, C.rack, { ...DECO, y: 1.01 });
    box(x - w / 4, z - 0.16, 0.44, 0.02, 0.28, C.labCyan, { ...DECO, y: 1.05 });
  };
  bench(28.2, -6.5, 3.2, 1.0);
  bench(34.5, -9.6, 2.6, 0.9);
  box(26.2, -10.6, 1.0, 1.0, 2.4, C.glass, { glass: true });
  box(26.2, -10.6, 0.5, 0.5, 2.0, C.labCyan, { ...DECO, y: 0.2 });
  box(26.2, -10.6, 1.1, 1.1, 0.25, C.steel, { y: 2.4 });
  // Laboratuvar B: sunucu dolapları ve cam tank
  box(37.1, -7, 0.9, 3.2, 2.2, C.rack);
  for (let y = 0.5; y < 2.1; y += 0.4) box(36.63, -7, 0.04, 2.8, 0.06, C.labCyan, { ...DECO, y });
  box(33, -4.6, 1.4, 1.4, 2.6, C.glass, { glass: true });
  box(33, -4.6, 0.6, 0.6, 2.2, '#80ffdb', { ...DECO, y: 0.2 });
  item(21.5, 0, -6, 'hp');
  item(28.2, 0, -9.4, 'hp2');
  item(35.5, 0, -6.2, 'armor');
  item(31, 0, 0, 'armor', null, { mirror: false });

  // ======================================================================
  // F. KONTROL MERKEZİ (x 40..53.5, z -10..10) — mor ve mavi
  // ======================================================================
  const FH = 4.4;
  wall('x', 40.15, -10, 0, FH, [
    { a: -1.3, b: 0, y0: 0, y1: 2.6 },
    { a: -8, b: -4, y0: 1.1, y1: 2.8 },
  ], C.ctrlWall);
  wall('z', -9.85, 40, 53.5, FH, [{ a: 46, b: 49, y0: 0, y1: 3.0 }], C.ctrlWall);
  box(40.15, -6, 0.12, 4, 1.7, C.glass, { y: 1.1, glass: true });
  box(46.85, 0, 13.6, 20.3, 0.3, C.ctrlRoof, { y: FH, mirror: false });
  // Dış süsler: mor şerit, endüstriyel kapı çerçevesi, çatıda radar anteni
  box(46.75, -10.03, 13.5, 0.06, 0.4, C.ctrlWall2, { ...DECO, y: 3.5 });
  box(47.5, -10.08, 3.6, 0.1, 0.3, C.hazard, { ...DECO, y: 3.0 });
  for (const x of [45.85, 49.15]) box(x, -10.08, 0.3, 0.1, 3.0, C.hazard, DECO);
  box(47, 0, 0.4, 0.4, 1.6, C.steel, { ...NM, y: FH + 0.3 });
  box(47, 0, 3.2, 0.25, 1.6, C.labCyan, { ...DECO, ...NM, y: FH + 1.7 });
  box(47, 0, 2.4, 0.6, 1.0, C.steel, { ...DECO, ...NM, y: FH + 2.0 });
  // Lab ile kontrol merkezi arası kısa kapalı geçit (çatı)
  box(39, 0, 2.2, 3.2, 0.25, C.ctrlRoof, { y: 3.0, mirror: false });
  // İçerisi: komuta kürsüsü, dev monitörler, konsollar, sunucu dolapları
  box(51.5, 0, 4, 9, 0.8, C.deck, NM);
  box(49.2, 0, 0.6, 9, 0.4, C.ctrlWall2, NM);
  box(53.45, 0, 0.08, 8, 2.3, C.screen, { ...DECO, ...NM, y: 1.6 });
  for (let i = -3; i <= 3; i++) box(53.4, i * 1.1, 0.06, 0.8, 0.5 + ((i + 3) % 3) * 0.35, C.screenGlow, { ...DECO, ...NM, y: 2.0 });
  box(53.45, -7, 0.08, 3.6, 1.6, C.screen, { ...DECO, y: 1.6 });
  box(53.4, -7, 0.06, 3.0, 1.1, C.console, { ...DECO, y: 1.85 });
  box(53.4, 0, 0.1, 8.4, 0.12, C.labCyan, { ...DECO, ...NM, y: 4.0 });
  box(46, -3.6, 0.9, 3, 1.0, C.console);
  box(46.3, -3.6, 0.1, 2.6, 0.45, C.screenGlow, { ...DECO, y: 1.0 });
  box(44, 0, 0.9, 2.4, 1.0, C.console, NM);
  box(44.3, 0, 0.1, 2.0, 0.45, C.screenGlow, { ...DECO, ...NM, y: 1.0 });
  box(42.5, -9.2, 3, 0.8, 2.4, C.rack);
  for (let y = 0.5; y < 2.2; y += 0.45) box(42.5, -8.78, 2.6, 0.04, 0.06, '#c77dff', { ...DECO, y });
  // Tavan ışık şeritleri (dekor)
  for (const z of [-6, -2]) box(46.5, z, 11, 0.3, 0.06, C.labCyan, { ...DECO, y: FH - 0.08 });
  item(51.5, 0.8, 0, 'pu', ['radar'], { mirror: false });
  item(44, 0, -6.6, 'pu', ['shield', 'speed', 'dd']);
  item(42.2, 0, -3, 'hp');

  // ======================================================================
  // Doğu servis yolu (x 14..54, z -40..-12): soğutma tankı, kulübe, borular
  // ======================================================================
  box(48, -32, 4, 4, 3.5, C.tank);
  box(48, -32, 4.06, 4.06, 0.3, '#7b2cbf', { ...DECO, y: 2.5 });
  box(48, -32, 3.2, 3.2, 0.4, C.steel, { y: 3.5 });
  shed(30, -33);
  box(41, -24, 2.6, 0.8, 1.1, C.concrete);
  box(22, -27, 1.2, 1.2, 1.2, C.metalCrate);
  box(36, -17, 1.1, 1.1, 1.1, C.wood);
  box(36, -17, 0.9, 0.9, 0.9, C.wood2, { y: 1.1 });
  barrel(17.4, -14.4);
  barrel(41.3, -14.8);
  barrel(42.2, -15.4);
  for (const x of [24, 44]) {
    box(x, -21, 0.3, 0.3, 5, C.steelDark);
    box(x, -20.5, 0.5, 1.2, 0.25, C.lamp, { ...DECO, y: 4.9 });
  }
  item(30, 0, -33.5, 'hp2');
  item(44.5, 0, -27, 'w', RIFLES);
  item(23.5, 0, -17.5, 'ammo');

  // ======================================================================
  // E. YERALTI TÜNELLERİ — koyu gri ve kırmızı
  // Ana tünel batıdan (kule bahçesi) laboratuvar lobisine; iki kuzey-güney tünel ana tünelle kesişir.
  // ======================================================================
  const TC = { color: '#6b6f76', wall: '#3d4047', lamp: '#ff595e', stairColor: '#7f8590', rail: '#d62828' };
  tunnel({ axis: 'x', at: 0, from: -38, to: 24, gaps: [[-23.5, -20.5], [8.5, 11.5]], ...TC });
  tunnel({ axis: 'z', at: -22, from: -27, to: 27, gaps: [[-1.5, 1.5]], ...TC });
  tunnel({ axis: 'z', at: 10, from: -24, to: 24, gaps: [[-1.5, 1.5]], ...TC });
  const F = -3.2; // tünel zemini
  // Tünel duvarlarında kırmızı uyarı şeritleri (dekor)
  for (const x of [-30, -12, 2, 16]) for (const s of [-1, 1]) box(x, s * 1.48, 1.6, 0.04, 0.3, C.red, { ...DECO, ...NM, y: F + 1.0 });
  item(-30, F, 0, 'nade', NADES, { mirror: false });
  item(0, F, 0, 'nade', NADES, { mirror: false });
  item(17, F, 0, 'nade', NADES, { mirror: false });
  item(-22, F, -12, 'nade', NADES);
  item(10, F, -12, 'nade', NADES);
  item(-12, F, 0, 'ammo', null, { mirror: false });
  item(10, F, 0, 'hp', null, { mirror: false });
  finish();

  // ---------------- Yük asansörü (hareketli platform): kule bahçesinden kule tepesine ----------------
  const lift = {
    id: 'liftT',
    kind: 'lift',
    path: [[-42.2, 0.3, 0], [-42.2, TOP, 0]],
    speed: 2.0,
    dwell: 3,
    phase: 0,
    deck: { x0: -1.2, x1: 1.2, z0: -1.2, z1: 1.2, y: 0 },
    parts: [
      { min: [-1.2, -0.3, -1.2], max: [1.2, 0, 1.2], color: C.steel },
      { min: [-1.26, -0.34, -1.26], max: [1.26, -0.26, 1.26], color: C.yellow, deco: true },
      { min: [-1.1, 0, 1.08], max: [1.1, 0.06, 1.18], color: C.hazard, deco: true },
      { min: [-1.1, 0, -1.18], max: [1.1, 0.06, -1.08], color: C.hazard, deco: true },
    ],
  };

  // ---------------- Doğuş noktaları ----------------
  // Takım: kırmızı güney üssü, mavi kuzey üssü (aynalı)
  const list = [[-8, -34], [-4, -35.5], [0, -34], [4, -35.5], [8, -34], [-6, -31], [6, -31], [0, -31]];
  // Herkes Tek: haritanın her bölgesine dağılmış, ortaya bakar
  const ffa = [
    [-46, -18], [-46, 18], [-30, -26], [30, 26], [0, -20], [0, 20], [-24, 0], [21, -3.5],
    [21, 3.5], [34.2, -7.4], [34.2, 7.4], [46.5, -6.5], [46.5, 6.5], [-46, -28], [42, 28], [-36, 26],
    [-10, -34], [10, 34],
  ].map(([x, z]) => [x, 0.1, z, Math.atan2(x, z)]);
  // Kule tepesinde de doğulabilir (FFA)
  ffa.push([TX + 0.6, TOP + 0.1, 0.8, -Math.PI / 2]); // doğuya (haritaya) bakar

  return {
    id: 'chaos',
    name: 'CHAOS INDUSTRIAL ARENA',
    boxes,
    pads,
    gadgets: { movers: [lift] },
    pickups,
    barrels,
    spawns: {
      ffa,
      red: list.map(([x, z]) => [x, 0.1, z, Math.PI]),
      blue: list.map(([x, z]) => [x, 0.1, -z, 0]),
    },
    flags: { red: [0, 0.1, -37.8], blue: [0, 0.1, 37.8] },
    botExits: exits,
    bounds: { x: BX - 0.6, z: BZ - 0.6, minY: -5, maxY: 22 },
    sky: '#9bd1f2',
  };
}
