// Dev helper: node scripts/bots.js <ROOM_CODE> [count] [url]
import { io } from 'socket.io-client';
import { possibleOpponentHands } from '../shared/poker.js';

const [code, count = '3', url = 'http://localhost:3001'] = process.argv.slice(2);
if (!code) {
  console.log('usage: node scripts/bots.js <ROOM_CODE> [count] [url]');
  process.exit(1);
}
const NAMES = ['Viper', 'Ghost', 'Hawk', 'Raven', 'Cobra', 'Wolf', 'Lynx', 'Falcon'];

for (let i = 0; i < Number(count); i++) {
  const s = io(url, { transports: ['websocket'] });
  const playerId = `bot${i}${Math.random().toString(36).slice(2, 10)}`;
  let busyKey = null;
  s.on('connect', () => s.emit('join', { code, playerId, name: NAMES[i % NAMES.length], avatar: (i * 5 + 1) % 12 }, (r) => r.error && console.log('join error', r.error)));
  s.on('state', ({ you, game, room }) => {
    const me = game.players.find((p) => p.id === you);
    if (room.started && me && me.stack === 0 && room.settings.allowRebuy && game.phase === 'showdown') s.emit('rebuy', {}, () => {});
    const key = `${game.handNo}-${game.phase}-${game.turnStarted}`;
    if (busyKey === key) return;
    if (game.legal) {
      busyKey = key;
      setTimeout(() => {
        const l = game.legal;
        const r = Math.random();
        let a;
        if (r < 0.12 && !l.canCheck) a = { type: 'fold' };
        else if (r < 0.75 || !l.canRaise) a = { type: l.canCheck ? 'check' : 'call' };
        else a = { type: 'raise', amount: Math.min(l.maxRaiseTo, l.minRaiseTo + Math.floor(Math.random() * 3) * room.settings.bigBlind) };
        s.emit('action', a, () => {});
      }, 900 + Math.random() * 1200);
    } else if (game.phase === 'sniping' && game.toSnipeId === you) {
      busyKey = key;
      setTimeout(() => {
        const possible = [...possibleOpponentHands(game.board, me.hole).entries()].sort((a, b) => b[1] - a[1]);
        const pick = Math.random() < 0.7 && possible.length ? possible[Math.floor(Math.random() * Math.min(4, possible.length))][0] : null;
        const snipe = pick ? { cat: Number(pick.split(':')[0]), rank: Number(pick.split(':')[1]) } : null;
        s.emit('snipe', { snipe }, () => {});
      }, 1500 + Math.random() * 1000);
    }
  });
}
