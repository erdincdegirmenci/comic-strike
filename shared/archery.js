// ======================================================================
// OKÇULAR VADİSİ — sonbaharda bir ortaçağ vadisi. SADECE YAY + BIÇAK (bomba yok).
// Kırmızı takım -Z, mavi takım +Z tarafında; harita Z=0'a göre aynalanır.
//  · Her takımın üssünde iki taş kule (merdivenle arkadan çıkılır). Kule tepesindeki siper bel hizasında
//    (1.0 m): kuleden bakan, kulenin dibine yakın yerleri de (kule kenarından ~12 m ötesini) görür.
//  · Kulelerin arasında mazgallı alçak sur (aynı yükseklik: arkasından baş uzatıp atılır), surun
//    arkasında çadırlı kamp, saman balyaları, nişan tahtaları ve kamp ateşi.
//  · Orta saha: tepecikler, yıkık kemer, ahşap gözcü iskelesi, devrik araba, sonbahar ağaçları.
//  · Tam ortada vadiyi kesen sığ dere (içinde yürüyen az az can kaybeder) ve üç köprü.
// Uzun görüş hatları, eğik atış için yükseklik farkları ve bol yarım siper: okçuluk için tasarlandı.
// Hatırlatma: karakter 0.4 m'lik basamağı kendiliğinden çıkar, zıplama ~1.1 m, çömelince 1.15 m.
// ======================================================================

export function archeryMap(builder) {
  const { boxes, pads, box, rect, stairs } = builder();
  const C = {
    grass: '#a3b56c',
    grass2: '#93a75f',
    dirt: '#c9a46b',
    dirt2: '#b8925c',
    stone: '#c2b49a',
    stone2: '#a8997f',
    stoneDark: '#7d705d',
    wood: '#8b5a2b',
    wood2: '#a26a36',
    darkWood: '#5b3a22',
    hay: '#e2c06a',
    hay2: '#cfa94f',
    canvas: '#efe2c4',
    riverBed: '#7f8f78',
    bank: '#9a8a6a',
    water: '#5fa8c9',
    rock: '#9a958c',
    rock2: '#b3ada2',
    trunk: '#6b4a2f',
    leafA: '#e07a2f',
    leafB: '#d9a43a',
    leafC: '#b8473b',
    leafD: '#c98b2e',
    red: '#c4493d',
    blue: '#3e6c9c',
    white: '#f6efdd',
    ember: '#ff8a1c',
  };
  const BX = 34; // yarı genişlik (X)
  const BZ = 54; // yarı uzunluk (Z)
  const RZ = 3.5; // derenin yarı genişliği (kıyı basamağı dahil)
  const TH = 7; // kule tepesi (platform) yüksekliği
  const PH = 1.3; // sur ve iskele siperi: ayakta sadece baş görünür (baş 1.26–1.74), çömelen saklanır
  // Kule siperi bel hizasında: göz 1.55, siperin dış kenarına yatay ~0.75 m (gövde yarıçapı 0.35 + duvar 0.4).
  // Zemin, kule kenarından (TH + 1.55) × 0.75 / (1.55 − PT) ≈ 11.7 m ötede görünmeye başlar (1.3 m'de ~29 m idi).
  const PT = 1.0;
  const deco = { solid: false };
  const nm = { mirror: false };
  const team = (o = {}) => ({ ...o, mirrorColor: C.blue }); // kırmızı taraftaki takım rengi, aynada mavi

  // ---------------- Zemin ve dere ----------------
  rect(-BX - 2, BX + 2, -BZ - 2, -RZ, -1, 1, C.grass); // iki yakadaki çimen (aynalı)
  rect(-BX - 2, BX + 2, -RZ, -RZ + 1, -1, 0.7, C.bank); // kıyı basamağı (üstü -0.3)
  rect(-BX - 2, BX + 2, -RZ + 1, RZ - 1, -1, 0.4, C.riverBed, nm); // dere yatağı (üstü -0.6)
  // Çimen lekeleri ve toprak yollar (görünüm, zemin rengi)
  for (const [x, z, w, d] of [[-14, -20, 8, 5], [16, -27, 6, 7], [-25, -10, 6, 6], [4, -14, 7, 4], [24, -9, 5, 4]]) {
    rect(x - w / 2, x + w / 2, z - d / 2, z + d / 2, 0, 0.01, C.grass2, deco);
  }
  rect(-1.6, 1.6, -BZ, -RZ, 0, 0.012, C.dirt, deco); // orta yol (kamptan köprüye)
  for (const x of [-22, 22]) rect(x - 1.2, x + 1.2, -34, -RZ, 0, 0.012, C.dirt2, deco); // yan yollar
  rect(-22, 22, -38.2, -36.6, 0, 0.012, C.dirt2, deco); // surun önündeki yol

  // ---------------- Sınır: ahşap kazıklı çit ----------------
  const PAL = 3.2;
  box(0, -BZ - 0.3, BX * 2 + 1.2, 0.6, PAL, C.darkWood); // uç (aynalı)
  box(-BX - 0.3, 0, 0.6, BZ * 2 + 1.2, PAL, C.darkWood, nm);
  box(BX + 0.3, 0, 0.6, BZ * 2 + 1.2, PAL, C.darkWood, nm);
  for (let x = -BX; x <= BX; x += 1.2) box(x, -BZ + 0.05, 0.35, 0.2, PAL + 0.45, C.wood, { ...deco }); // sivri kazık uçları
  for (let z = -BZ; z <= BZ; z += 1.2) for (const x of [-BX, BX]) box(x + Math.sign(x) * -0.05, z, 0.2, 0.35, PAL + 0.45, C.wood, { ...deco, ...nm });

  // ---------------- Köprüler ----------------
  // Orta köprü (korkuluklu) ve iki yan köprü (korkuluksuz). Güverte üstü 0.25.
  const bridge = (x, w, rails) => {
    rect(x - w / 2, x + w / 2, -RZ - 0.8, RZ + 0.8, -1, 1.25, C.wood2, nm);
    for (let z = -RZ - 0.6; z <= RZ + 0.6; z += 0.55) rect(x - w / 2, x + w / 2, z - 0.03, z + 0.03, 0.25, 0.01, C.darkWood, { ...deco, ...nm });
    for (const sx of [-1, 1]) {
      rect(x + sx * (w / 2) - 0.15, x + sx * (w / 2) + 0.15, -RZ - 0.8, RZ + 0.8, -1, 1.2, C.darkWood, { ...deco, ...nm }); // kiriş
      if (!rails) continue;
      rect(x + sx * (w / 2 - 0.1) - 0.08, x + sx * (w / 2 - 0.1) + 0.08, -RZ - 0.6, RZ + 0.6, 0.25, 0.9, C.wood, nm); // korkuluk
      for (const z of [-RZ - 0.6, 0, RZ + 0.6]) rect(x + sx * (w / 2 - 0.1) - 0.12, x + sx * (w / 2 - 0.1) + 0.12, z - 0.12, z + 0.12, 0.25, 1.1, C.darkWood, nm);
    }
  };
  bridge(0, 5, true);
  bridge(-20, 4, false);
  bridge(20, 4, false);

  // ---------------- Kuleler (her takımda iki) ----------------
  // Taş gövde (dolu), tepede çevresi siperli platform; arkadaki (-Z) merdivenden çıkılır, siperin arka
  // ortasında merdiven ağzı boş. Siper: PT = 1.0 m (bel hizası) → kuleden aşağısı da görünür.
  const TS = 6.4; // kule genişliği
  const tower = (cx, cz) => {
    const h = TS / 2;
    rect(cx - h, cx + h, cz - h, cz + h, 0, TH, C.stone);
    rect(cx - h - 0.25, cx + h + 0.25, cz - h - 0.25, cz + h + 0.25, 0, 0.8, C.stone2); // taban
    rect(cx - h - 0.12, cx + h + 0.12, cz - h - 0.12, cz + h + 0.12, TH - 0.35, 0.35, C.stone2); // üst bant
    // Taş derzleri ve okçu delikleri (görünüm)
    for (let y = 1.6; y < TH - 0.5; y += 1.1) {
      rect(cx - h - 0.02, cx + h + 0.02, cz - h - 0.02, cz + h + 0.02, y, 0.05, C.stone2, deco);
    }
    for (const [ox, oz] of [[0, h], [h, 0], [-h, 0]]) {
      const x0 = cx + ox;
      const z0 = cz + oz;
      if (ox === 0) rect(x0 - 0.12, x0 + 0.12, z0 - 0.03, z0 + 0.03, 3.4, 1.1, C.stoneDark, deco);
      else rect(x0 - 0.03, x0 + 0.03, z0 - 0.12, z0 + 0.12, 3.4, 1.1, C.stoneDark, deco);
    }
    // Siper (arka kenarın ortasında merdiven ağzı)
    const P = 0.4;
    const GAP = 0.9;
    rect(cx - h, cx + h, cz + h - P, cz + h, TH, PT, C.stone2); // ön (düşmana bakan)
    rect(cx - h, cx - h + P, cz - h, cz + h - P, TH, PT, C.stone2);
    rect(cx + h - P, cx + h, cz - h, cz + h - P, TH, PT, C.stone2);
    rect(cx - h + P, cx - GAP, cz - h, cz - h + P, TH, PT, C.stone2); // arka, ağzın iki yanı
    rect(cx + GAP, cx + h - P, cz - h, cz - h + P, TH, PT, C.stone2);
    rect(cx - h, cx + h, cz + h - P - 0.03, cz + h + 0.03, TH + PT, 0.08, C.stoneDark, deco); // siper başlığı
    // Platform zemini (ahşap tahta, görünüm) ve köşede bayrak direği
    rect(cx - h + P, cx + h - P, cz - h + P, cz + h - P, TH, 0.02, C.wood2, deco);
    rect(cx + h - 0.65, cx + h - 0.5, cz - h + 0.5, cz - h + 0.65, TH, 3.2, C.darkWood);
    rect(cx + h - 0.5, cx + h + 0.9, cz - h + 0.55, cz - h + 0.6, TH + 2.1, 1.0, C.red, team(deco)); // sancak
    // Merdiven: arkadan (-Z), duvara dik, tepeye kadar; yanında ahşap korkuluk
    const run = 9.6;
    stairs(cx, cz - h - run, 'z', 1, 1.6, run, TH, C.stone2);
    rect(cx - 0.9, cx - 0.8, cz - h - run, cz - h, 0, TH + 0.9, C.wood, deco);
  };
  for (const x of [-22, 22]) tower(x, -40);

  // ---------------- Sur: kuleler arasında, mazgallı alçak taş duvar ----------------
  // Yükseklik PH (1.3 m): arkasında ayakta duran okçunun başı görünür. Üç geçit.
  const WZ = -35.5;
  const wallSeg = (x0, x1) => {
    rect(x0, x1, WZ - 0.4, WZ + 0.4, 0, PH, C.stone);
    rect(x0, x1, WZ - 0.45, WZ + 0.45, PH, 0.1, C.stone2, deco);
    for (let x = x0 + 0.6; x < x1 - 0.3; x += 1.6) rect(x - 0.35, x + 0.35, WZ - 0.4, WZ + 0.4, PH, 0.45, C.stone2); // mazgal dişleri
  };
  wallSeg(-18.5, -12);
  wallSeg(-8, -2.2);
  wallSeg(2.2, 8);
  wallSeg(12, 18.5);

  // ---------------- Kamp (surun arkası) ----------------
  // Çadırlar: dikdörtgen gövde + çatı (iki yana eğimli basamaklar), takım rengi şerit
  const tent = (cx, cz, w, d) => {
    rect(cx - w / 2, cx + w / 2, cz - d / 2, cz + d / 2, 0, 1.6, C.canvas);
    for (let i = 0; i < 4; i++) {
      const k = (i + 1) / 5;
      rect(cx - (w / 2) * (1 - k), cx + (w / 2) * (1 - k), cz - d / 2, cz + d / 2, 1.6 + i * 0.3, 0.3, i % 2 ? C.canvas : C.red, team());
    }
    rect(cx - 0.5, cx + 0.5, cz + d / 2 - 0.02, cz + d / 2 + 0.02, 0, 1.3, C.darkWood, deco); // kapı
  };
  tent(-11, -48, 4, 3.4);
  tent(11, -48, 4, 3.4);
  tent(-5, -52, 3.4, 2.6);
  // Kamp ateşi (görünüm): taş halka + kütükler + kor
  for (let a = 0; a < 8; a++) {
    const ang = (a / 8) * Math.PI * 2;
    box(Math.cos(ang) * 0.9, -44 + Math.sin(ang) * 0.9, 0.35, 0.35, 0.25, C.rock);
  }
  box(0, -44, 1.1, 0.2, 0.2, C.darkWood, { ...deco, y: 0.1 });
  box(0, -44, 0.2, 1.1, 0.2, C.darkWood, { ...deco, y: 0.15 });
  box(0, -44, 0.5, 0.5, 0.25, C.ember, { ...deco, y: 0.2 });
  // Silah sehpaları (yaylar dayalı) ve ok fıçıları
  for (const x of [-15, 15]) {
    rect(x - 1.2, x + 1.2, -45.3, -45.1, 0, 1.4, C.darkWood);
    for (let k = -2; k <= 2; k++) rect(x + k * 0.45 - 0.03, x + k * 0.45 + 0.03, -45.1, -44.9, 0.2, 1.3, C.wood2, deco);
    box(x + 2, -44.6, 0.7, 0.7, 0.9, C.wood);
    for (let k = 0; k < 5; k++) box(x + 2 + (k - 2) * 0.1, -44.6, 0.03, 0.03, 0.5, C.white, { ...deco, y: 0.9 });
  }
  // Nişan tahtaları (kamp kenarında): halkalı daire görünümü (iç içe kareler)
  const target = (x, z) => {
    rect(x - 0.08, x + 0.08, z - 0.6, z - 0.45, 0, 1.6, C.darkWood);
    rect(x - 0.08, x + 0.08, z + 0.45, z + 0.6, 0, 1.6, C.darkWood);
    rect(x - 0.05, x + 0.05, z - 0.7, z + 0.7, 0.8, 1.4, C.hay);
    const rings = [[0.6, C.white], [0.45, C.red], [0.3, C.white], [0.15, C.red]];
    rings.forEach(([r, col], i) => rect(x + 0.05 + i * 0.005, x + 0.06 + i * 0.005, z - r, z + r, 1.5 - r, r * 2, col, deco));
  };
  target(-30, -46);
  target(-30, -42);
  // Saman balyaları (siper)
  const hay = (x, z, rot = false) => {
    if (rot) rect(x - 0.6, x + 0.6, z - 1, z + 1, 0, 0.9, C.hay);
    else rect(x - 1, x + 1, z - 0.6, z + 0.6, 0, 0.9, C.hay);
    rect(x - (rot ? 0.6 : 1) - 0.01, x + (rot ? 0.6 : 1) + 0.01, z - 0.04, z + 0.04, 0, 0.91, C.hay2, deco);
  };
  for (const [x, z, r] of [[-6, -41, false], [6, -41, false], [-28, -30, true], [28, -30, true]]) hay(x, z, r);

  // ---------------- Orta saha ----------------
  // Ağaçlar: taç yere yakın başlar (içine / altına girilmez)
  const tree = (x, z, col, s = 1) => {
    rect(x - 0.25, x + 0.25, z - 0.25, z + 0.25, 0, 1.0, C.trunk);
    box(x, z, 2.6 * s, 2.6 * s, 2.0 * s, col, { y: 0.95 });
    box(x, z, 1.6 * s, 1.6 * s, 1.0 * s, col === C.leafC ? C.leafA : C.leafB, { y: 0.95 + 2.0 * s });
  };
  for (const [x, z, col, sc] of [
    [-30, -22, C.leafA, 1.1], [-27, -14, C.leafC, 1], [29, -18, C.leafB, 1.1], [26, -26, C.leafA, 0.9],
    [-9, -27, C.leafD, 0.9], [10, -9, C.leafC, 1], [-17, -7, C.leafB, 0.9], [31, -7, C.leafD, 1],
  ]) tree(x, z, col, sc);
  // Düşen yapraklar (görünüm)
  for (let i = 0; i < 40; i++) {
    const x = Math.sin(i * 12.9898) * 30;
    const z = -6 - Math.abs(Math.cos(i * 78.233)) * 26;
    rect(x - 0.18, x + 0.18, z - 0.12, z + 0.12, 0.012, 0.004, [C.leafA, C.leafB, C.leafC][i % 3], deco);
  }
  // Batı tepesi: üç kat basamaklı tepecik (üstü 1.2), üstünde yıkık kemer
  for (let k = 0; k < 3; k++) {
    const r = 5.5 - k * 1.5;
    rect(-14 - r, -14 + r, -19 - r * 0.8, -19 + r * 0.8, 0, 0.4 * (k + 1), k % 2 ? C.grass2 : C.grass);
  }
  rect(-16, -15, -19.5, -18.5, 1.2, 3, C.stone); // kemer ayakları
  rect(-13, -12, -19.5, -18.5, 1.2, 2.2, C.stone);
  rect(-16, -12, -19.5, -18.5, 4.2, 0.6, C.stone2); // kiriş (bir ucu kırık)
  rect(-12, -11.2, -19.5, -18.5, 1.2, 0.5, C.stone2); // yerdeki taş
  // Doğu: ahşap gözcü iskelesi (üstü 2.4, siperi PH), basamaklarla çıkılır
  rect(13, 17, -23, -19, 2.15, 0.25, C.wood2);
  for (const [x, z] of [[13.15, -22.85], [16.85, -22.85], [13.15, -19.15], [16.85, -19.15]]) rect(x - 0.15, x + 0.15, z - 0.15, z + 0.15, 0, 2.15, C.darkWood);
  rect(13, 17, -19.2, -19, 2.4, PH, C.wood); // düşmana bakan siper
  rect(13, 13.2, -23, -19, 2.4, PH * 0.7, C.wood);
  rect(16.8, 17, -21, -19, 2.4, PH * 0.7, C.wood);
  stairs(15, -23 - 3.6, 'z', 1, 1.4, 3.6, 2.4, C.wood2);
  // Devrik araba, çitler, kayalar (yarım siperler)
  rect(3, 6.5, -16, -14.6, 0, 1.1, C.wood); // araba kasası (yan yatmış)
  box(2.7, -16.3, 0.2, 1.2, 1.2, C.darkWood, { y: 0.1 }); // tekerlek
  box(6.8, -16.3, 0.2, 1.2, 1.2, C.darkWood, { y: 0.1 });
  for (const [x0, x1, z] of [[-6, 0, -9], [22, 28, -13], [-30, -24, -31]]) {
    rect(x0, x1, z - 0.08, z + 0.08, 0, 1.0, C.wood);
    for (let x = x0; x <= x1; x += 1.5) rect(x - 0.1, x + 0.1, z - 0.1, z + 0.1, 0, 1.15, C.darkWood);
  }
  for (const [x, z, w, d, h] of [[-3, -24, 1.8, 1.4, 1.2], [21, -5.5, 2.4, 1.8, 1.4], [-24, -5.5, 1.6, 1.6, 1.1], [8, -29, 2.2, 1.4, 1.3], [-31, -4.8, 1.4, 1.2, 0.9]]) {
    box(x, z, w, d, h, C.rock);
    box(x + 0.2, z - 0.1, w * 0.6, d * 0.6, h * 0.35, C.rock2, { y: h });
  }
  // Dere kıyısında kırık sütunlar (orta köprünün iki yanında)
  for (const x of [-5, 5]) {
    box(x, -4.6, 0.9, 0.9, 2.2, C.stone);
    box(x + 0.3, -4.2, 0.6, 0.6, 0.5, C.stone2, { ...deco, y: 0 });
  }
  // Dere kenarı sazlıklar (görünüm)
  for (let x = -32; x <= 32; x += 3.7) if (Math.abs(x) > 3 && Math.abs(Math.abs(x) - 20) > 2.5) box(x, -RZ - 0.25, 0.5, 0.3, 0.7, C.grass2, { ...deco, y: 0 });

  // ---------------- Doğuş ve bayraklar ----------------
  const list = [[-8, -49], [-4, -50], [0, -49.5], [4, -50], [8, -49], [-2, -46.5], [2, -46.5], [0, -52]];
  const ffa = [
    [-22, -30], [22, -30], [-21, -19], [15, -21], [0, -12], [-28, -9], [28, -9], [8, -22],
    [-22, 30], [22, 30], [-21, 19], [15, 21], [0, 12], [28, 9], [-28, 9], [-8, 22],
  ].map(([x, z]) => [x, 0.1, z, Math.atan2(x, z)]);
  // Kule tepelerinde de doğulur (FFA): platformun ortası
  for (const x of [-22, 22]) for (const z of [-40, 40]) ffa.push([x, TH + 0.1, z, Math.atan2(x, z)]);
  return {
    id: 'archery',
    name: 'OKÇULAR VADİSİ',
    desc: 'SADECE YAY + BIÇAK · KULELER · DERE',
    arsenal: ['bow', 'knife'], // sabit silahlar: seçim yok, bomba yok; yay sadece bu haritada
    boxes,
    pads,
    spawns: {
      ffa,
      red: list.map(([x, z]) => [x, 0.1, z, Math.PI]),
      blue: list.map(([x, z]) => [x, 0.1, -z, 0]),
    },
    flags: { red: [0, 0.1, -46], blue: [0, 0.1, 46] },
    bounds: { x: BX - 0.6, z: BZ - 0.6, minY: -5, maxY: 30 },
    sky: '#f0c987',
    water: { min: [-BX - 2, -1, -RZ], max: [BX + 2, -0.25, RZ], color: C.water },
  };
}
