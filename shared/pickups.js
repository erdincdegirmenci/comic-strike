// Haritaya yerleştirilen toplanabilir eşyalar (şimdilik CHAOS INDUSTRIAL ARENA'da: map.pickups / map.barrels).
// Mevcut mermi / can kutusu sistemini (MSG.DROP / MSG.PICKUP, üstünden geçince otomatik alma) genişletir:
// aynı mesajlar, aynı istemci kutu katmanı (fx/Drops.js), sadece yeni eşya türleri (k) eklenir.
//
// Eşya türleri (DROP mesajındaki k):
//   (boş) mermi kutusu · 'hp' küçük can · 'hp2' büyük can · 'armor' zırh
//   'w'   silah / bomba (w = silah id; r = 1 ise nadir silah)
//   'pu'  güçlendirme (w = 'speed' | 'shield' | 'dd' | 'radar')
//   'barrel' patlayıcı varilin üstündeki uyarı lambası (toplanmaz: varil patlayınca söner, dolunca yanar)

export const ITEMS = {
  RADIUS: 1.3, // eşyaya bu kadar yaklaşınca (yatayda) alınır
  HEIGHT: 1.8, // dikeyde bu kadar fark olabilir
  HP_SMALL: 25,
  HP_BIG: 60,
  ARMOR: 50, // bir zırh paketi
  ARMOR_MAX: 100,
  ARMOR_ABSORB: 0.5, // zırh varken hasarın bu kadarını zırh karşılar
  AMMO_MAGS: 2, // mermi kutusu: ana silah + tabancaya şarjör
  DROP_LIFE: 20000, // ölen oyuncunun düşürdüğü silah yerde bu kadar kalır
  // Eşya alındıktan sonra aynı noktada yeniden çıkma süresi (ms)
  RESPAWN: { w: 20000, rare: 45000, nade: 18000, hp: 15000, hp2: 25000, armor: 25000, ammo: 12000, pu: 35000 },
};

// Güçlendirmeler: süre (ms) ve etkisi
export const POWER = {
  speed: { NAME: 'HIZ', MS: 10000, MULT: 1.35, color: '#00f5d4' },
  shield: { NAME: 'ENERJİ KALKANI', MS: 10000, TAKE: 0.3, color: '#9b5de5' }, // alınan hasar %30'a iner
  dd: { NAME: 'ÇİFT HASAR', MS: 12000, MULT: 2, color: '#ff5a1f' },
  radar: { NAME: 'RADAR', MS: 9000, RANGE: 45, EVERY: 1500, color: '#4cc9f0' }, // yakındaki rakipler işaretlenir
};
export const POWER_IDS = Object.keys(POWER);

// Patlayıcı varil: vurulunca / patlamaya yakalanınca patlar (KABOOM bombasıyla aynı hasar), sonra dolar
export const BARREL = { RESPAWN: 25000, CHAIN_DELAY: 180, SIZE: 0.8, HEIGHT: 1.1 };
