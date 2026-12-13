import { compareHands, snipeLabel } from '../shared/poker.js';

const LOG_MAX = 100;

export function createStats() {
  return { players: {}, log: [], hands: 0, kills: {}, catKills: {}, catShots: {} };
}

function entry(stats, id, name) {
  if (!stats.players[id]) {
    stats.players[id] = {
      id, name, bought: 0, buyOut: 0, events: [], left: false,
      hands: 0, won: 0, biggest: 0,
      shots: 0, hits: 0, kills: 0, deaths: 0, denied: 0, selfHits: 0,
    };
  }
  if (name) stats.players[id].name = name;
  return stats.players[id];
}

export function recordBuyIn(stats, id, name, amount) {
  const e = entry(stats, id, name);
  e.events.push({ type: e.events.length ? 'rebuy' : 'buy-in', amount, ts: Date.now() });
  e.bought += amount;
  e.left = false;
}

export function resetBuyIn(stats, id, amount) {
  const e = stats.players[id];
  if (!e) return;
  e.bought = amount;
  e.events = [{ type: 'buy-in', amount, ts: e.events[0]?.ts || Date.now() }];
}

export function recordLeave(stats, id, stack) {
  const e = stats.players[id];
  if (!e) return;
  e.buyOut += stack;
  e.events.push({ type: 'cash-out', amount: stack, ts: Date.now() });
  e.left = true;
}

export function recordHand(stats, game, results) {
  stats.hands++;
  const dealt = game.seats.filter((p) => p.inHand);
  for (const p of dealt) entry(stats, p.id, p.name).hands++;

  const nameOf = (id) => stats.players[id]?.name || game.player(id)?.name || 'Player';
  const active = results.uncontested ? [] : dealt.filter((p) => !p.folded && p.best);
  let top = [];
  for (const p of active) {
    if (!top.length || compareHands(p.best, top[0].best) > 0) top = [p];
    else if (compareHands(p.best, top[0].best) === 0) top.push(p);
  }

  const snipes = [];
  const victimsSeen = new Set();
  for (const { playerId, snipe } of results.snipes || []) {
    if (!snipe) {
      snipes.push({ id: playerId, name: nameOf(playerId), label: null, hits: [] });
      continue;
    }
    const shooter = entry(stats, playerId);
    shooter.shots++;
    stats.catShots[snipe.cat] = (stats.catShots[snipe.cat] || 0) + 1;
    const victims = active.filter((v) => v.best.cat === snipe.cat && v.best.rank === snipe.rank);
    if (victims.some((v) => v.id !== playerId)) shooter.hits++;
    for (const v of victims) {
      if (v.id === playerId) {
        shooter.selfHits++;
      } else {
        shooter.kills++;
        const key = `${playerId}>${v.id}`;
        stats.kills[key] = (stats.kills[key] || 0) + 1;
        if (top.includes(v)) shooter.denied++;
      }
      if (!victimsSeen.has(v.id)) {
        victimsSeen.add(v.id);
        entry(stats, v.id).deaths++;
        stats.catKills[v.best.cat] = (stats.catKills[v.best.cat] || 0) + 1;
      }
    }
    snipes.push({ id: playerId, name: nameOf(playerId), label: snipeLabel(snipe), hits: victims.map((v) => nameOf(v.id)) });
  }

  const winners = (results.winners || []).map(({ playerId, amount }) => {
    const e = entry(stats, playerId);
    e.won++;
    e.biggest = Math.max(e.biggest, amount);
    const p = game.player(playerId);
    return { id: playerId, name: nameOf(playerId), amount, label: !results.uncontested && p?.best ? p.best.label : null };
  });

  stats.log.push({
    handNo: game.handNo,
    ts: Date.now(),
    board: [...game.board],
    uncontested: !!results.uncontested,
    winners,
    snipes,
    sniped: (results.sniped || []).map(nameOf),
  });
  if (stats.log.length > LOG_MAX) stats.log.shift();
}

export function statsView(stats, game) {
  const live = game.phase === 'betting' || game.phase === 'sniping' || game.phase === 'runout';
  const players = Object.values(stats.players).map((e) => {
    const p = game.player(e.id);
    const seated = p && !p.leaving && !e.left;
    const stack = seated ? p.stack + (live ? p.committed : 0) : 0;
    return { ...e, stack, left: !seated, net: e.buyOut + stack - e.bought };
  });
  const kills = Object.entries(stats.kills).map(([k, n]) => {
    const [from, to] = k.split('>');
    return { from, to, n };
  });
  return { hands: stats.hands, players, kills, catKills: stats.catKills, catShots: stats.catShots, log: stats.log.slice(-60).reverse() };
}
