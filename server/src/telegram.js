/**
 * Telegram oda bildirimi: biri yeni oda kurduğunda Comic Strike Telegram grubuna mesaj atar.
 *
 * Ayarlar ortam değişkenlerinden okunur (koda yazılmaz):
 *   TELEGRAM_BOT_TOKEN  BotFather'ın verdiği bot jetonu (gizli)
 *   TELEGRAM_CHAT_ID    mesajın gideceği grup (ör. -5512793074)
 *   PUBLIC_URL          (isteğe bağlı) oyunun herkese açık adresi; yoksa Render'ın verdiği
 *                       RENDER_EXTERNAL_URL, o da yoksa odayı kuranın bağlandığı adres kullanılır
 * İkisinden biri eksikse bildirim kapalıdır; oyun normal çalışır, açılışta bir kez log yazılır.
 *
 * Gönderim oda kurma yanıtını bekletmez (arka planda), hata olursa sadece loga yazılır. Jeton
 * hiçbir logda geçmez (Telegram'ın hata metni de jetonu içermez; yine de maskelenir).
 */

const API = (process.env.TELEGRAM_API_URL || 'https://api.telegram.org').replace(/\/+$/, ''); // testte sahte sunucu verilebilir
const TIMEOUT_MS = 8000;
const LINE = '━━━━━━━━━━━━━━';

const token = (process.env.TELEGRAM_BOT_TOKEN || '').trim();
const chatId = (process.env.TELEGRAM_CHAT_ID || '').trim();
const enabled = Boolean(token && chatId && typeof fetch === 'function');

if (!token || !chatId) {
  const missing = [!token && 'TELEGRAM_BOT_TOKEN', !chatId && 'TELEGRAM_CHAT_ID'].filter(Boolean).join(', ');
  console.log(`[telegram] Oda bildirimi kapalı: ${missing} tanımlı değil (oyun normal çalışır).`);
} else if (typeof fetch !== 'function') {
  console.warn('[telegram] Oda bildirimi kapalı: bu Node.js sürümünde fetch yok (Node 18+ gerekir).');
} else {
  console.log('[telegram] Oda bildirimi açık.');
}

/** Hata metinlerinden jetonu çıkar (log güvenliği) */
const mask = (s) => (token ? String(s).split(token).join('***') : String(s));
/** Ağ hatasında asıl sebebi de yaz (ör. ENOTFOUND, ECONNREFUSED) */
const why = (err) => {
  const cause = err?.cause?.code || err?.cause?.message;
  return mask(`${err?.message ?? err}${cause ? ` (${cause})` : ''}`);
};

/** Telegram HTML biçimi için özel karakterler */
const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** Davet bağlantısı: istemci ?oda=KOD görünce katılma ekranını kod dolu açar */
function joinUrl(code, socket) {
  let base = (process.env.PUBLIC_URL || process.env.RENDER_EXTERNAL_URL || '').trim();
  if (!base && socket) {
    const h = socket.handshake?.headers ?? {};
    const host = h['x-forwarded-host'] || h.host;
    const proto = String(h['x-forwarded-proto'] || (socket.handshake?.secure ? 'https' : 'http')).split(',')[0].trim();
    if (host) base = `${proto}://${host}`;
  }
  if (!base) return null;
  return `${base.replace(/\/+$/, '')}/?oda=${encodeURIComponent(code)}`;
}

function buildMessage({ roomName, code, host, players, max, locked, url }) {
  return [
    '🎮 <b>COMIC STRIKE – YENİ ODA AÇILDI!</b>',
    '',
    LINE,
    '',
    `🏠 <b>Oda Adı:</b> ${esc(roomName)} (Kod: <code>${esc(code)}</code>)`,
    '',
    `👤 <b>Odayı Kuran:</b> ${esc(host)}`,
    '',
    `👥 <b>Oyuncular:</b> ${players} / ${max}`,
    '',
    '🟢 <b>Durum:</b> Oyuncu bekleniyor',
    ...(locked ? ['', '🔒 Şifreli oda: şifreyi odayı kurandan iste'] : []),
    '',
    LINE,
    '',
    '🚀 Hemen katıl ve oyuna başla!',
    '',
    url ? `🔗 <b>ODAYA KATIL:</b> ${esc(url)}` : `🔗 <b>ODAYA KATIL:</b> oyunda ODAYA KATIL → <code>${esc(code)}</code>`,
  ].join('\n');
}

async function send(text, url) {
  const body = {
    chat_id: chatId,
    text,
    parse_mode: 'HTML',
    link_preview_options: { is_disabled: true },
  };
  // Tıklanabilir düğme: Telegram sadece https bağlantı kabul eder (yerel denemede eklenmez)
  if (url?.startsWith('https://')) body.reply_markup = { inline_keyboard: [[{ text: '🎮 ODAYA KATIL', url }]] };
  const res = await fetch(`${API}/bot${token}/sendMessage`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  let data = null;
  try {
    data = await res.json();
  } catch {
    /* gövde JSON değil */
  }
  if (!res.ok || !data?.ok) {
    const desc = data?.description ?? `HTTP ${res.status}`;
    const retry = data?.parameters?.retry_after ? ` (${data.parameters.retry_after} sn sonra tekrar denenebilir)` : '';
    throw new Error(`${desc}${retry}`);
  }
}

/**
 * Oda başarıyla kurulduktan sonra çağrılır. Aynı oda için yalnızca bir kez gönderir.
 * Asla hata fırlatmaz ve beklenmez: oda kurma akışını etkilemez.
 */
export function notifyRoomCreated(room, socket) {
  if (!enabled || !room || room.telegramNotified) return;
  room.telegramNotified = true; // mükerrer bildirim engeli (oda nesnesine bağlı; kod sonra başka odaya verilse de karışmaz)
  try {
    const info = room.listing();
    const host = room.players.get(room.hostId)?.name ?? info.name;
    const url = joinUrl(room.code, socket);
    const text = buildMessage({
      roomName: info.name, code: room.code, host, players: info.players, max: info.max, locked: info.locked, url,
    });
    send(text, url)
      .then(() => console.log(`[telegram] ${room.code} odası bildirildi.`))
      .catch((err) => console.warn(`[telegram] ${room.code} bildirimi gönderilemedi: ${why(err)}`));
  } catch (err) {
    console.warn(`[telegram] ${room.code} bildirimi hazırlanamadı: ${why(err)}`);
  }
}
