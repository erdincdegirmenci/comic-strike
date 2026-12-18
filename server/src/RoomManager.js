import { MSG } from '@comic-strike/shared/protocol.js';
import { CHARACTER_IDS } from '@comic-strike/shared/constants.js';
import { Room } from './Room.js';
import { notifyRoomCreated } from './telegram.js';

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // karışan karakterler (0/O, 1/I) yok
const MAX_ROOMS = Number(process.env.MAX_ROOMS) || 50; // aynı anda en fazla oda (sunucu belleği / işlemcisi korunur)
// Paket sınırı (jeton kovası): normal oyun saniyede ~60 paket yollar (girdi 30 + atış + lazer…).
// Kova RATE_BURST paket alır, saniyede RATE_PER_SEC dolar; boşken gelen paketler yok sayılır.
const RATE_PER_SEC = 120;
const RATE_BURST = 240;
const FLOOD_KICK = 600; // 10 sn içinde bu kadar paket yok sayılırsa bağlantı kesilir
const ROOM_OP_MS = 800; // oda kur / katıl / hızlı oyna arası en az bekleme
const PASS_TRIES = 5; // bir dakikada en fazla yanlış şifre denemesi
const PASS_WINDOW = 60000;

function cleanName(name) {
  const n = typeof name === 'string' ? name.replace(/[<>&"'`]/g, '').trim().slice(0, 16) : '';
  return n || `Player${Math.floor(Math.random() * 900 + 100)}`;
}

function cleanPassword(p) {
  return typeof p === 'string' ? p.trim().slice(0, 24) : '';
}

function cleanChar(c) {
  return CHARACTER_IDS.includes(c) ? c : CHARACTER_IDS[Math.floor(Math.random() * CHARACTER_IDS.length)];
}

/** Tüm odaları yönetir ve socket olaylarını ilgili odaya yönlendirir. */
export class RoomManager {
  constructor(io) {
    this.io = io;
    this.rooms = new Map();
    io.on('connection', (socket) => this.onConnection(socket));
  }

  get count() {
    return this.rooms.size;
  }

  newCode() {
    let code;
    do {
      code = Array.from({ length: 5 }, () => CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)]).join('');
    } while (this.rooms.has(code));
    return code;
  }

  createRoom(isPublic, opts = {}) {
    const code = this.newCode();
    const room = new Room(code, this.io, isPublic, () => {
      this.rooms.delete(code);
      console.log(`[room] ${code} kapandı`);
    });
    room.password = opts.password ?? '';
    room.ff = !!opts.ff;
    this.rooms.set(code, room);
    console.log(`[room] ${code} oluşturuldu (${room.password ? 'şifreli' : 'herkese açık'}${room.ff ? ', takım ateşi' : ''})`);
    return room;
  }

  leave(socket) {
    const room = socket.data.room;
    if (room) {
      socket.data.room = null;
      room.removePlayer(socket.id);
    }
  }

  /** Bağlantı başına paket sınırı: aşırı paket (flood) yollayanın paketleri düşer, sürerse bağlantı kesilir */
  limitRate(socket) {
    let tokens = RATE_BURST;
    let last = Date.now();
    let dropped = 0;
    let windowStart = last;
    socket.use((_packet, next) => {
      const now = Date.now();
      tokens = Math.min(RATE_BURST, tokens + ((now - last) / 1000) * RATE_PER_SEC);
      last = now;
      if (now - windowStart > 10000) {
        windowStart = now;
        dropped = 0;
      }
      if (tokens >= 1) {
        tokens -= 1;
        return next();
      }
      if (++dropped === FLOOD_KICK) {
        console.warn(`[!] Çok fazla paket, bağlantı kesildi: ${socket.id}`);
        socket.disconnect(true);
      }
      // next() çağrılmaz: paket yok sayılır
    });
  }

  onConnection(socket) {
    console.log(`[+] Bağlandı: ${socket.id}`);
    const reply = (cb) => (typeof cb === 'function' ? cb : () => {});
    this.limitRate(socket);
    let lastRoomOp = 0;
    const passFails = []; // yanlış şifre zamanları (kaba kuvvet denemesine karşı)
    /** Oda işlemleri arka arkaya yapılamaz (oda kurup bozmayla sunucu yorulmasın) */
    const roomOpOk = (cb) => {
      const now = Date.now();
      if (now - lastRoomOp < ROOM_OP_MS) {
        reply(cb)({ ok: false, error: 'Biraz yavaş, tekrar dene.' });
        return false;
      }
      lastRoomOp = now;
      return true;
    };

    // Açık oda listesi (ana menünün yanında)
    socket.on(MSG.LIST_ROOMS, (_data, cb) => {
      const list = [...this.rooms.values()].filter((r) => r.size > 0).map((r) => r.listing());
      reply(cb)(list);
    });

    socket.on(MSG.CREATE_ROOM, (data, cb) => {
      if (!roomOpOk(cb)) return;
      if (this.rooms.size >= MAX_ROOMS) return reply(cb)({ ok: false, error: 'Sunucu dolu, biraz sonra dene.' });
      const password = data?.locked ? cleanPassword(data?.password) : '';
      if (data?.locked && !password) return reply(cb)({ ok: false, error: 'Şifreli oda için bir şifre yaz.' });
      this.leave(socket);
      // Oluşturulan her oda listede görünür; şifreliyse girerken şifre sorulur
      const room = this.createRoom(!password, { password, ff: !!data?.ff });
      room.addPlayer(socket, cleanName(data?.name), cleanChar(data?.char), data?.loadout);
      reply(cb)({ ok: true, code: room.code });
      // Oda kuruldu ve kurucu içeride: Telegram grubuna haber ver (arka planda, yanıtı bekletmez)
      notifyRoomCreated(room, socket);
    });

    socket.on(MSG.JOIN_ROOM, (data, cb) => {
      if (!roomOpOk(cb)) return;
      const code = String(data?.code ?? '').trim().toUpperCase().slice(0, 8);
      const room = this.rooms.get(code);
      if (!room) return reply(cb)({ ok: false, error: 'Oda bulunamadı.' });
      if (socket.data.room === room) return reply(cb)({ ok: true, code });
      if (!room.canJoin()) return reply(cb)({ ok: false, error: 'Oda dolu.' });
      if (room.password && cleanPassword(data?.password) !== room.password) {
        const now = Date.now();
        while (passFails.length && now - passFails[0] > PASS_WINDOW) passFails.shift();
        if (passFails.length >= PASS_TRIES) return reply(cb)({ ok: false, needPassword: true, error: 'Çok fazla yanlış şifre. Bir dakika bekle.' });
        if (data?.password) passFails.push(now);
        return reply(cb)({ ok: false, needPassword: true, error: data?.password ? 'Şifre yanlış.' : 'Bu oda şifreli. Şifreyi yaz.' });
      }
      this.leave(socket);
      room.addPlayer(socket, cleanName(data?.name), cleanChar(data?.char), data?.loadout);
      reply(cb)({ ok: true, code });
    });

    socket.on(MSG.QUICK_PLAY, (data, cb) => {
      if (!roomOpOk(cb)) return;
      this.leave(socket);
      let room = [...this.rooms.values()].find((r) => r.isPublic && !r.password && r.canJoin());
      if (!room && this.rooms.size >= MAX_ROOMS) return reply(cb)({ ok: false, error: 'Sunucu dolu, biraz sonra dene.' });
      const created = !room;
      if (!room) room = this.createRoom(true);
      room.addPlayer(socket, cleanName(data?.name), cleanChar(data?.char), data?.loadout);
      reply(cb)({ ok: true, code: room.code });
      // Hızlı oyna yeni oda açtıysa o da bildirilir (var olan odaya girişte bildirim yok)
      if (created) notifyRoomCreated(room, socket);
    });

    socket.on(MSG.LEAVE_ROOM, () => this.leave(socket));

    // Oyun içi olaylar → oyuncunun bulunduğu odaya
    const forward = (event, method) =>
      socket.on(event, (data) => {
        try {
          socket.data.room?.[method](socket.id, data);
        } catch (err) {
          console.error(`[hata] ${event}:`, err);
        }
      });
    forward(MSG.SET_TEAM, 'onSetTeam');
    forward(MSG.SET_READY, 'onSetReady');
    forward(MSG.SET_MAP, 'onSetMap');
    forward(MSG.SET_MODE, 'onSetMode');
    forward(MSG.START_MATCH, 'onStartMatch');
    forward(MSG.INPUT, 'onInput');
    forward(MSG.SHOOT, 'onShoot');
    forward(MSG.RELOAD, 'onReload');
    forward(MSG.SWITCH, 'onSwitch');
    forward(MSG.THROW, 'onThrow');
    forward(MSG.SPRAY, 'onSpray');
    forward(MSG.SET_LOADOUT, 'onSetLoadout');
    forward(MSG.FALL, 'onFall');
    forward(MSG.MARK, 'onMark');
    forward(MSG.ADD_BOT, 'onAddBot');
    forward(MSG.REMOVE_BOT, 'onRemoveBot');
    forward(MSG.SET_LIMITS, 'onSetLimits');
    forward(MSG.SET_FF, 'onSetFF');
    forward(MSG.MOVE_BOT, 'onMoveBot');
    forward(MSG.HOOK, 'onHook');
    forward(MSG.UNHOOK, 'onUnhook');
    forward(MSG.RESTART_REQUEST, 'onRestartRequest');
    forward(MSG.VOTE, 'onVote');
    forward(MSG.CHAT, 'onChat');
    forward(MSG.INTERACT, 'onInteract');
    forward(MSG.LASER, 'onLaser');
    forward(MSG.MAP_VOTE, 'onMapVote');
    forward(MSG.SET_BOT_LEVEL, 'onSetBotLevel');
    forward(MSG.SET_PROP, 'onSetProp');

    socket.on('disconnect', () => {
      this.leave(socket);
      console.log(`[-] Ayrıldı: ${socket.id}`);
    });
  }
}
