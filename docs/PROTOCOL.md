# Ağ protokolü (Socket.IO)

Mesaj isimleri `shared/protocol.js` içindedir.

## İstemci → Sunucu
| Mesaj | Veri | Not |
|---|---|---|
| `create_room` | `{name, char}` | ack: `{ok, code}`. `char`: karakter id (`max`, `ziggy`, `roxy`, `bones`) |
| `join_room` | `{name, char, code}` | ack: `{ok, code}` veya `{ok:false, error}` |
| `quick_play` | `{name, char}` | Açık bir herkese açık odaya girer, yoksa oluşturur |
| `leave_room` | — | |
| `set_team` | `'red' \| 'blue'` | Sadece lobide |
| `set_ready` | `boolean` | |
| `set_map` | `'city' \| 'pool' \| 'frost'` | Sadece host, lobide |
| `start_match` | — | Sadece host; herkes hazır olmalı |
| `input` | `{l, p:[x,y,z], y, pi, f}` | 30/sn. `l`=life no, `p`=ayak pozisyonu, `y`=yaw, `pi`=pitch, `f`=bayraklar (1 hareket, 2 koşu, 4 havada, 8 çömelmiş, 16 dürbün) |
| `shoot` | `{d:[x,y,z], h?, c?, a?}` | Atış yönü (dağılma dahil). Bıçakta `h:1` ağır saldırı. Yayda `c`: germe oranı 0..1, `a`: ok türü (0 normal, 1 alevli, 2 zehirli) |
| `reload` | — | Elindeki silahı doldurur |
| `switch` | `'rifle' \| 'awp' \| 'knife' \| 'he' \| 'smoke'` | Silah değiştir |
| `throw` | `{d:[x,y,z], c}` | Elindeki bombayı at. `c` 0..1: basılı tutma oranı (uzaklık) |
| `spray` | `{p, n}` | Duvara sticker (nokta + yüzey normali) |
| `set_loadout` | `{primary, pistol, nade}` | Silah seçimi. Doğuştan sonra 10 sn içinde ve ateş etmeden hemen, yoksa sonraki doğuşta |
| `set_mode` | `'tdm' \| 'ctf' \| 'ffa'` | Oyun modu (sadece host, lobide). Herkes Tek'te tüm oyuncuların takımı `ffa` olur |
| `laser` | `{p:[x,y,z] \| null}` | Bazuka lazer noktası (sağ tık basılıyken ~20/sn). `null` = lazer kapandı. Uçuştaki roket bu noktaya döner |
| `fall` | `{v}` | Yere sert iniş hızı (m/s). Hasarı sunucu hesaplar, üst sınırlı (`FALL` sabitleri) |

## Sunucu → İstemci
| Mesaj | Veri |
|---|---|
| `room_state` | `{code, hostId, state, isPublic, scores, minPlayers, maxPlayers, maxPerTeam, players:[{id,name,team,ready,kills,deaths}]}` |
| `notice` | metin (ör. "Herkes hazır değil.") |
| `match_start` | `{map, roster, scores, scoreLimit, timeLeft, countdown}` |
| `snapshot` | 20/sn: `{t, st, tl, cd, s:[red,blue], h?:[tutanTakım(-1 boş), çekişmeli], p:[[id,x,y,z,yaw,pitch,hp,alive,flags,rtt,kills,deaths,weaponIndex,assists,revenges,level], ...]}` |
| `respawn` | `{id, p, yaw, life, ammo:{rifle,awp}, reserve:{rifle,awp}, nades:{he,smoke}, pr}` — `pr`: kalan doğuş koruması (ms). Snapshot bayraklarında `32` = korumalı |
| `correction` | `{p, l}`: sunucu hareketini kabul etmedi, bu konuma dön |
| `shot` | `{id, o, e, w}`: başka bir oyuncu ateş etti (iz ve ses için) |
| `hit` | `{v, d, h, k, pt}`: sadece ateş edene, isabet onayı |
| `damaged` | `{hp, from}`: sadece vurulana |
| `kill` | `{k, v, h, w, s}`: herkese, kill feed ve skor (`w` silah) |
| `ammo` | `{w, ammo, res}`: reload tamamlandı |
| `reward` | `{hp?, reserve, w, kill?}`: Herkes Tek öldürme ödülü (`kill:1`) ya da şarjör bitmesin diye verilen yedek |
| `flag` | `{team, ev, by, s}`: CTF bayrak olayı — `ev`: `take` (kapıldı) · `drop` (taşıyıcı öldü) · `return` (üsse döndü) · `capture` (sayı). Snapshot'ta `f: [[durum, taşıyıcıId, x, y, z] ×2]` (durum 0 üste, 1 taşınıyor, 2 yerde) |
| `grenade` | `{g, t, id, o, v, a?}`: bomba / roket / ok atıldı; herkes `shared/grenade.js` ile aynı yörüngeyi hesaplar (ok: `stepArrow`, yer çekimli) |
| `rocket` | `{g, p, v}`: güdümlü roket yön değiştirdi (en sık 20/sn); istemci konum/hızı bununla düzeltir |
| `boom` | `{g, t, p}`: bomba patladı / sis açıldı. Okta (`t:'bow'`) `a` ok türü, `hit:1` oyuncuya çarptı (yoksa duvara saplandı) |
| `arrows` | `{a:[normal, alevli, zehirli], kill?}`: ok sayıları (öldürme ödülü: her türden +10) |
| `shout` | `{id, p, n}`: her 10. okta "YA HAK!" narası (`n`: atılan ok sayısı) |
| `sprayed` | `{id, c, p, n}`: sticker yapıştırıldı |
| `loadout` | `{loadout, ammo, nades, now, pick?}`: silah seçimi kaydedildi (`now` = hemen uygulandı). `pick`: yerden silah / bomba toplandı (CHAOS haritası) |
| `drop` | `{id, p, k?, w?, r?}`: yerde eşya belirdi. `k`: yok = mermi kutusu · `hp` · `hp2` büyük can · `armor` · `w` silah/bomba (`w` silah id, `r:1` nadir) · `pu` güçlendirme (`w`: `speed`/`shield`/`dd`/`radar`) · `barrel` dolu varilin lambası |
| `pickup` | `{id, by}`: eşya alındı / kaybolduysa `by:null`. Toplayana ek bilgi: `hp`, `reserve`, `ar` (zırh), `pu` + `ms`, `w` |
| `map_vote` | `{o:[harita], c:[oy], done?, w?}`: maç sonu harita oylaması (istemci oyu: `map_vote` 'haritaId') |
| `infect` | `{id, first?, last?}`: zombi modu: oyuncu zombi oldu / ilk zombiler / son insan |
| `bug` | `{id, o, tm, p, yaw, hp}`: böcek yere indi (Kaos haritası; `o` atan oyuncu) |
| `bugs` | `{b:[[id, x, y, z, yaw], ...]}`: böceklerin konumu (10 Hz) |
| `bug_end` | `{id, by, p}`: böcek öldü (`by`: öldüren, `null`: süresi doldu) |
| `match_end` | `{winner, scores, players, awards, best}`: `best` maçın en iyi öldürmesinin tekrarı (yoksa `null`): `{k, v, kn, vn, kc, vc, kt, vt, w, h, d, mk, rv, score, frames: [[ms, katil[8], kurban[8]], ...]}`; kare: `[x, y, z, yaw, pitch, flags, silahIndeksi, canlı]`, `ms` öldürmeye göre |
| `sping` | ack ile ping ölçümü |

## Oda durumları
`lobby → countdown (3 sn) → playing → ended (8 sn) → lobby`

## Kanca, donma, flaş

| Mesaj | Yön | İçerik |
| --- | --- | --- |
| `hook` | istemci → sunucu | `{p}` kancanın saplandığı nokta (menzil ve bekleme süresi sunucuda denetlenir) |
| `unhook` | istemci → sunucu | kanca bırakıldı |
| `hooked` | sunucu → herkes | `{id, p}` halat; `p = null` bırakıldı |
| `frozen` | sunucu → oyuncu | `{ms}` dondun |
| `blind` | sunucu → oyuncu | `{ms, k}` flaş körlüğü süresi ve şiddeti |

`kill` mesajında ayrıca `sr` (katilin serisi), `mk` (art arda öldürme), `se` (biten kurban serisi), `rv` (bu öldürme bir intikam) ve `nm` (katil artık kurbanın ezeli düşmanı) vardır. Snapshot bayraklarına `FROZEN` eklendi.

## Sahte kopya ve Silah Yarışı (sunucu → istemci)

| Mesaj | İçerik |
| --- | --- |
| `decoy` | `{id, o, n, c, tm, p, yaw, w, rem}` sahte kopya dikildi (`rem`: kalan süre, ms) |
| `decoy_end` | `{id, by}` kopya vuruldu (`by`) ya da süresi doldu (`by = null`) |
| `gun` | `{loadout, ammo, reserve, nades, level}` Silah Yarışı'nda yeni silah / seviye |

## Oyuncak tren

Tren için ağ mesajı yoktur: konumu yalnızca sunucu saatinden hesaplanır (`shared/train.js`), istemci ve sunucu aynı sonucu bulur.
