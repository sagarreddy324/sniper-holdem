import express from 'express';
import { createServer } from 'node:http';
import { Server } from 'socket.io';
import { customAlphabet } from 'nanoid';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { Game } from './game.js';
import { planDrama } from '../shared/drama.js';
import { createStats, recordBuyIn, resetBuyIn, recordLeave, recordHand, statsView } from './stats.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = process.env.PORT || 3001;
const SHOWDOWN_DELAY = 7000;
const UNCONTESTED_DELAY = 3000;
const MAX_PLAYERS = 9;
const makeCode = customAlphabet('ABCDEFGHJKLMNPQRSTUVWXYZ23456789', 5);

const app = express();
const server = createServer(app);
const io = new Server(server, { cors: { origin: '*' } });

// Render sits behind Cloudflare, which overwrites cf-connecting-ip with the real client IP;
// x-forwarded-for keeps caller-supplied entries, so it's only logged as `fwd` for context.
const clientIp = (headers, fallback) => String(headers['cf-connecting-ip'] || headers['true-client-ip'] || fallback || '').trim();
const visitLog = (event, headers, fallbackIp, extra = '') => {
  const fwd = String(headers['x-forwarded-for'] || '');
  console.log(`[visit] ${event} ip=${clientIp(headers, fallbackIp)}${fwd ? ` fwd=${JSON.stringify(fwd.slice(0, 120))}` : ''}${extra} ua=${JSON.stringify(String(headers['user-agent'] || '').slice(0, 160))}`);
};

app.use((req, _res, next) => {
  if (req.method === 'GET' && req.path !== '/health' && !path.extname(req.path) && !req.path.startsWith('/socket.io')) {
    visitLog('page', req.headers, req.socket.remoteAddress, ` host=${req.hostname} url=${req.originalUrl.slice(0, 80)}`);
  }
  next();
});

const REDIRECT_TO = process.env.REDIRECT_TO?.replace(/\/$/, '');
if (REDIRECT_TO) {
  app.use((req, res, next) => (req.path === '/health' ? next() : res.redirect(301, REDIRECT_TO + req.originalUrl)));
}

const dist = path.join(__dirname, '..', 'client', 'dist');
app.use(express.static(dist, {
  setHeaders: (res, file) => { if (file.endsWith('.html')) res.setHeader('Cache-Control', 'no-cache'); },
}));
app.get('/health', (_req, res) => res.json({ ok: true, rooms: rooms.size }));
app.get(/^\/(?!socket\.io).*/, (_req, res) => res.set('Cache-Control', 'no-cache').sendFile(path.join(dist, 'index.html')));

const rooms = new Map();

const DEFAULTS = { startingStack: 1000, smallBlind: 5, bigBlind: 10, turnTime: 30, sniping: true, allowRebuy: true };

function clampInt(v, lo, hi, def) {
  const n = Math.floor(Number(v));
  return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : def;
}

function sanitizeSettings(s = {}, base = DEFAULTS) {
  const startingStack = clampInt(s.startingStack, 20, 1000000, base.startingStack);
  const smallBlind = clampInt(s.smallBlind, 1, startingStack, base.smallBlind);
  const bigBlind = clampInt(s.bigBlind, smallBlind, startingStack, Math.max(base.bigBlind, smallBlind));
  return {
    startingStack,
    smallBlind,
    bigBlind,
    turnTime: clampInt(s.turnTime, 10, 120, base.turnTime),
    sniping: s.sniping === undefined ? base.sniping : !!s.sniping,
    allowRebuy: s.allowRebuy === undefined ? base.allowRebuy : !!s.allowRebuy,
  };
}

function cleanName(n) {
  const name = String(n || '').replace(/\s+/g, ' ').trim().slice(0, 16);
  return name || 'Player';
}

const AVATAR_COUNT = 12;
function cleanAvatar(a) {
  return Number.isInteger(a) && a >= 0 && a < AVATAR_COUNT ? a : null;
}

function createRoom(hostId, settings) {
  let code;
  do code = makeCode(); while (rooms.has(code));
  const room = {
    code,
    hostId,
    settings: sanitizeSettings(settings),
    members: new Map(),
    started: false,
    chat: [],
    timers: {},
    lastActive: Date.now(),
    stats: createStats(),
  };
  room.game = new Game({ ...room.settings }, {
    holdRunout: true,
    onEvent: (ev) => {
      if (ev.type === 'handEnd') recordHand(room.stats, room.game, ev.results);
      io.to(code).emit('event', ev);
    },
  });
  rooms.set(code, room);
  return room;
}

function roomView(room) {
  return {
    code: room.code,
    hostId: room.hostId,
    settings: room.settings,
    started: room.started,
    hands: room.stats.hands,
    members: [...room.members.values()].map((m) => ({ id: m.id, name: m.name, connected: m.sockets.size > 0, rebuys: m.rebuys })),
    chat: room.chat.slice(-40),
  };
}

function broadcast(room) {
  const rv = roomView(room);
  for (const m of room.members.values()) {
    for (const sid of m.sockets) {
      io.to(sid).emit('state', { you: m.id, room: rv, game: room.game.viewFor(m.id), now: Date.now() });
    }
  }
}

function clearTimers(room) {
  clearTimeout(room.timers.turn);
  clearTimeout(room.timers.next);
  room.timers = {};
}

function schedule(room) {
  const g = room.game;
  const id = g.phase === 'betting' ? g.seats[g.toAct]?.id : g.phase === 'sniping' ? g.seats[g.toSnipe]?.id : null;
  const key = `${g.handNo}:${g.phase}:${id}:${g.turnStarted}`;
  if (room.started && room.timerKey === key && (room.timers.turn || room.timers.next)) return;
  clearTimers(room);
  room.timerKey = key;
  if (!room.started) return;
  if (g.phase === 'betting' || g.phase === 'sniping') {
    const member = room.members.get(id);
    const ms = member && member.sockets.size === 0 ? 3000 : room.settings.turnTime * 1000;
    room.timers.turn = setTimeout(() => {
      const p = g.player(id);
      if (p) {
        p.timeouts = (p.timeouts || 0) + 1;
        g.timeout(id);
        if (p.timeouts >= 3) p.sittingOut = true;
      }
      update(room);
    }, ms);
  } else if (g.phase === 'runout') {
    room.timers.next = setTimeout(() => {
      g.finishRunout();
      update(room);
    }, planDrama(g.runoutFrom ?? 0).len);
  } else if (g.phase === 'showdown') {
    room.timers.next = setTimeout(() => {
      applyPendingSettings(room);
      g.startHand();
      update(room);
    }, g.results?.uncontested ? UNCONTESTED_DELAY : SHOWDOWN_DELAY);
  } else if (g.phase === 'waiting' && g.canStartHand()) {
    room.timers.next = setTimeout(() => {
      applyPendingSettings(room);
      if (g.phase === 'waiting') g.startHand();
      update(room);
    }, 1500);
  }
}

function applyPendingSettings(room) {
  if (room.pendingSettings) {
    room.settings = room.pendingSettings;
    room.pendingSettings = null;
    room.game.settings = { ...room.settings };
  }
}

function update(room) {
  room.lastActive = Date.now();
  schedule(room);
  broadcast(room);
}

function addChat(room, entry) {
  room.chat.push({ ...entry, ts: Date.now() });
  if (room.chat.length > 100) room.chat.shift();
}

io.on('connection', (socket) => {
  let room = null;
  let me = null;
  const logSocket = (event, extra) => visitLog(event, socket.handshake.headers, socket.handshake.address, extra);

  const fail = (ack, error) => typeof ack === 'function' && ack({ error });
  const ok = (ack, data = {}) => typeof ack === 'function' && ack({ ok: true, ...data });

  function attach(r, playerId, name, avatar) {
    let m = r.members.get(playerId);
    if (!m) {
      if (r.members.size >= MAX_PLAYERS) return 'Room is full';
      m = { id: playerId, name, sockets: new Set(), rebuys: 0 };
      r.members.set(playerId, m);
      r.game.addPlayer(playerId, name, r.settings.startingStack);
      recordBuyIn(r.stats, playerId, name, r.settings.startingStack);
      addChat(r, { system: true, text: `${name} joined` });
    } else if (name) {
      m.name = name;
      const p = r.game.player(playerId);
      if (p) p.name = name;
    }
    m.sockets.add(socket.id);
    const p = r.game.player(playerId);
    if (avatar !== undefined) m.avatar = cleanAvatar(avatar);
    if (p) p.avatar = m.avatar ?? null;
    if (p) p.timeouts = 0;
    room = r;
    me = m;
    socket.join(r.code);
    return null;
  }

  socket.on('create', ({ playerId, name, settings, avatar } = {}, ack) => {
    if (typeof playerId !== 'string' || playerId.length < 8) return fail(ack, 'Bad player id');
    const r = createRoom(playerId, settings);
    attach(r, playerId, cleanName(name), avatar);
    logSocket('create', ` room=${r.code} name=${JSON.stringify(me.name)}`);
    ok(ack, { code: r.code });
    if (process.env.AUTO_BOTS) {
      spawn(process.execPath, [path.join(__dirname, '../scripts/bots.js'), r.code, process.env.AUTO_BOTS, `http://localhost:${PORT}`], { stdio: 'ignore' });
    }
    update(r);
  });

  socket.on('join', ({ code, playerId, name, avatar } = {}, ack) => {
    const r = rooms.get(String(code || '').toUpperCase().trim());
    if (!r) return fail(ack, 'Room not found');
    if (typeof playerId !== 'string' || playerId.length < 8) return fail(ack, 'Bad player id');
    const isNew = !r.members.has(playerId);
    const err = attach(r, playerId, name ? cleanName(name) : r.members.get(playerId)?.name || 'Player', avatar);
    if (err) return fail(ack, err);
    logSocket(isNew ? 'join' : 'rejoin', ` room=${r.code} name=${JSON.stringify(me.name)} players=${r.members.size}`);
    ok(ack, { code: r.code });
    update(r);
  });

  const guard = (fn) => (data, ack) => {
    if (!room || !me) return fail(ack, 'Not in a room');
    const r = room;
    const res = fn(data || {}, ack);
    if (res?.error) return fail(ack, res.error);
    ok(ack);
    update(r);
  };

  socket.on('start', guard(() => {
    if (room.hostId !== me.id) return { error: 'Only the host can start' };
    if (!room.game.canStartHand()) return { error: 'Need at least 2 players with chips' };
    if (!room.started) logSocket('start', ` room=${room.code} players=${room.members.size}`);
    room.started = true;
    if (room.game.phase === 'waiting') room.game.startHand();
  }));

  socket.on('action', guard((a) => {
    const p = room.game.player(me.id);
    if (p) p.timeouts = 0;
    return room.game.act(me.id, a);
  }));

  socket.on('snipe', guard(({ snipe }) => {
    const p = room.game.player(me.id);
    if (p) p.timeouts = 0;
    return room.game.snipe(me.id, snipe ?? null);
  }));

  socket.on('settings', guard((s) => {
    if (room.hostId !== me.id) return { error: 'Only the host can change settings' };
    const next = sanitizeSettings(s, room.settings);
    const g = room.game;
    if (g.phase === 'waiting' || g.phase === 'showdown') {
      room.settings = next;
      g.settings = { ...next };
      if (!room.started) {
        for (const p of g.seats) {
          p.stack = next.startingStack;
          resetBuyIn(room.stats, p.id, next.startingStack);
        }
      }
    } else {
      room.pendingSettings = next;
    }
    addChat(room, { system: true, text: 'Host updated the table settings' });
  }));

  socket.on('sit', guard(({ out }) => {
    const p = room.game.player(me.id);
    if (!p) return { error: 'Not seated' };
    p.sittingOut = !!out;
    p.timeouts = 0;
  }));

  socket.on('rebuy', guard(() => {
    const p = room.game.player(me.id);
    if (!p) return { error: 'Not seated' };
    if (!room.settings.allowRebuy) return { error: 'Rebuys are off' };
    if (p.stack > 0 || (p.inHand && room.game.phase !== 'showdown' && room.game.phase !== 'waiting')) return { error: 'You still have chips' };
    p.stack = room.settings.startingStack;
    p.sittingOut = false;
    me.rebuys++;
    recordBuyIn(room.stats, me.id, me.name, p.stack);
    addChat(room, { system: true, text: `${me.name} rebought for ${p.stack}` });
  }));

  socket.on('kick', guard(({ playerId }) => {
    if (room.hostId !== me.id) return { error: 'Only the host can kick' };
    if (playerId === me.id) return { error: 'Cannot kick yourself' };
    const m = room.members.get(playerId);
    if (!m) return { error: 'No such player' };
    for (const sid of m.sockets) io.to(sid).emit('kicked');
    room.members.delete(playerId);
    recordLeave(room.stats, playerId, room.game.player(playerId)?.stack ?? 0);
    room.game.removePlayer(playerId);
    addChat(room, { system: true, text: `${m.name} was removed by the host` });
  }));

  socket.on('chat', guard(({ text }) => {
    const t = String(text || '').trim().slice(0, 200);
    if (!t) return { error: 'Empty' };
    addChat(room, { from: me.name, playerId: me.id, text: t });
  }));

  socket.on('stats', (_d, ack) => {
    if (!room || typeof ack !== 'function') return;
    ack({ ok: true, stats: statsView(room.stats, room.game) });
  });

  socket.on('react', ({ emoji } = {}) => {
    if (!room || !me) return;
    const allowed = ['👍', '😂', '😱', '🔥', '🎯', '😎', '🤡', '💀'];
    if (!allowed.includes(emoji)) return;
    io.to(room.code).emit('react', { playerId: me.id, emoji });
  });

  socket.on('leave', guard(() => {
    room.members.delete(me.id);
    recordLeave(room.stats, me.id, room.game.player(me.id)?.stack ?? 0);
    room.game.removePlayer(me.id);
    addChat(room, { system: true, text: `${me.name} left` });
    socket.leave(room.code);
    if (room.hostId === me.id) {
      const next = room.members.values().next().value;
      if (next) room.hostId = next.id;
    }
    const r = room;
    room = null;
    me = null;
    if (r.members.size === 0) {
      clearTimers(r);
      rooms.delete(r.code);
      r.started = false;
    }
  }));

  socket.on('disconnect', () => {
    if (!room || !me) return;
    me.sockets.delete(socket.id);
    update(room);
  });
});

setInterval(() => {
  const now = Date.now();
  for (const [code, r] of rooms) {
    const anyone = [...r.members.values()].some((m) => m.sockets.size > 0);
    if (!anyone && now - r.lastActive > 30 * 60 * 1000) {
      clearTimers(r);
      rooms.delete(code);
    }
  }
}, 60 * 1000);

server.listen(PORT, () => console.log(`Sniper Hold'em server on :${PORT}`));
