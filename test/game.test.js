import { describe, it, expect } from 'vitest';
import { bestHand, possibleOpponentHands, newDeck } from '../shared/poker.js';
import { Game } from '../server/game.js';
import { createStats, recordBuyIn, recordHand, recordLeave, statsView } from '../server/stats.js';

const settings = { smallBlind: 5, bigBlind: 10, sniping: true };

function rig(game, holes, board) {
  game.seats.forEach((p, i) => { if (holes[i]) p.hole = holes[i]; });
  const used = new Set([...holes.flat(), ...board]);
  const burns = newDeck().filter((c) => !used.has(c)).slice(0, 3);
  // pops: burn, flop x3, burn, turn, burn, river
  game.deck = [board[4], burns[2], board[3], burns[1], board[2], board[1], board[0], burns[0]];
}

function setup(n, stacks) {
  const g = new Game({ ...settings });
  for (let i = 0; i < n; i++) g.addPlayer(`p${i}`, `P${i}`, stacks ? stacks[i] : 1000);
  return g;
}

function checkDown(g) {
  while (g.phase === 'betting') {
    const id = g.seats[g.toAct].id;
    const l = g.legalActions(id);
    expect(g.act(id, { type: l.canCheck ? 'check' : 'call' }).ok).toBe(true);
  }
}

const total = (g) => g.seats.reduce((s, p) => s + p.stack, 0);

describe('hand evaluation', () => {
  it('ranks categories and snipe keys', () => {
    expect(bestHand(['As', 'Ks', 'Qs', 'Js', 'Ts', '2d', '3c']).label).toBe('Royal Flush');
    expect(bestHand(['Ah', '2s', '3d', '4c', '5h', 'Kd', '9c']).label).toBe('5-high Straight');
    expect(bestHand(['9h', '9s', '9d', '4c', '4h', '4d', 'Kc']).label).toBe('9s Full House');
    expect(bestHand(['9h', '9s', '4d', '4c', 'Kh', 'Kd', '2c']).label).toBe('Kings-up Two Pair');
    expect(bestHand(['2h', '7h', '9h', 'Jh', '3h', 'Kd', '4c']).label).toBe('J-high Flush');
    expect(bestHand(['2h', '7d', '9h', 'Jc', '3h', 'Kd', '4c']).label).toBe('K-high');
  });

  it('lists possible opponent hands', () => {
    const m = possibleOpponentHands(['2h', '7h', '9h', 'Jc', '3d'], ['Ah', 'Kd']);
    expect(m.has('5:13')).toBe(true); // K-high flush possible (Kh is unseen? no: Kd held, Kh unseen)
    expect(m.has('7:2')).toBe(false); // four 2s impossible (needs 3 more 2s, only 2 hole cards)
  });
});

describe('game flow', () => {
  it('snipe knocks the best hand to last', () => {
    const g = setup(2);
    g.startHand();
    rig(g, [['Ah', 'Ad'], ['Kh', 'Qd']], ['As', '7c', '2d', '9s', '4h']);
    checkDown(g);
    expect(g.phase).toBe('sniping');
    const first = g.seats[g.toSnipe].id;
    const p1Snipes = first === 'p1';
    if (p1Snipes) {
      g.snipe('p1', { cat: 3, rank: 14 });
      g.snipe('p0', null);
    } else {
      g.snipe('p0', null);
      g.snipe('p1', { cat: 3, rank: 14 });
    }
    expect(g.phase).toBe('showdown');
    expect(g.results.sniped).toEqual(['p0']);
    expect(g.results.winners[0].playerId).toBe('p1');
    expect(total(g)).toBe(2000);
  });

  it('without snipes best hand wins; everyone sniped splits', () => {
    const g = setup(2);
    g.startHand();
    rig(g, [['Ah', 'Ad'], ['Kh', 'Qd']], ['As', '7c', '2d', '9s', '4h']);
    checkDown(g);
    g.snipe(g.seats[g.toSnipe].id, { cat: 3, rank: 14 });
    g.snipe(g.seats[g.toSnipe].id, { cat: 0, rank: 14 });
    expect(g.results.sniped.sort()).toEqual(['p0', 'p1']);
    expect(g.seats[0].stack).toBe(1000);
    expect(g.seats[1].stack).toBe(1000);
  });

  it('fold wins uncontested with no snipe phase', () => {
    const g = setup(3);
    g.startHand();
    g.act(g.seats[g.toAct].id, { type: 'fold' });
    g.act(g.seats[g.toAct].id, { type: 'fold' });
    expect(g.phase).toBe('showdown');
    expect(g.results.uncontested).toBe(true);
    expect(total(g)).toBe(3000);
  });

  it('builds side pots correctly', () => {
    const g = setup(3, [100, 300, 1000]);
    g.startHand();
    // dealer p0, sb p1, bb p2, p0 acts first
    rig(g, [['Ah', 'Ad'], ['Kh', 'Kd'], ['Qh', 'Qd']], ['2s', '7c', '8d', '9s', '3h']);
    g.act('p0', { type: 'allin' });
    g.act('p1', { type: 'allin' });
    g.act('p2', { type: 'call' });
    expect(g.phase).toBe('sniping');
    while (g.phase === 'sniping') g.snipe(g.seats[g.toSnipe].id, null);
    expect(g.seats[0].stack).toBe(300);
    expect(g.seats[1].stack).toBe(400);
    expect(g.seats[2].stack).toBe(700);
  });

  it('holds an all-in runout before sniping when asked', () => {
    const g = new Game({ ...settings }, { holdRunout: true });
    ['p0', 'p1'].forEach((id) => g.addPlayer(id, id, 1000));
    g.startHand();
    g.act(g.seats[g.toAct].id, { type: 'allin' });
    g.act(g.seats[g.toAct].id, { type: 'call' });
    expect(g.phase).toBe('runout');
    expect(g.board).toHaveLength(5);
    expect(g.runoutFrom).toBe(0);
    expect(g.snipe('p0', null).error).toBeTruthy();
    g.finishRunout();
    expect(g.phase).toBe('sniping');
  });

  it('returns an uncalled all-in excess instead of making it a side pot', () => {
    const g = new Game({ ...settings }, { holdRunout: true });
    g.addPlayer('big', 'big', 1000);
    g.addPlayer('short', 'short', 300);
    g.startHand();
    const big = g.player('big');
    const short = g.player('short');
    if (g.seats[g.toAct] === short) g.act('short', { type: 'call' });
    g.act('big', { type: 'allin' });
    g.act('short', { type: 'call' });
    expect(g.phase).toBe('runout');
    expect(short.committed).toBe(300);
    expect(big.committed).toBe(300);
    expect(big.stack).toBe(700);
    expect(g.potBreakdown()).toBeNull();
    g.finishRunout();
    g.snipe(g.seats[g.toSnipe].id, null);
    g.snipe(g.seats[g.toSnipe].id, null);
    expect(g.results.pots).toHaveLength(1);
    expect(total(g)).toBe(1300);
  });

  it('shows side pots only when contested', () => {
    const g = new Game({ ...settings }, {});
    g.addPlayer('a', 'a', 1000);
    g.addPlayer('b', 'b', 1000);
    g.addPlayer('c', 'c', 200);
    g.startHand();
    const c = g.player('c');
    while (g.seats[g.toAct] !== c) g.act(g.seats[g.toAct].id, { type: 'call' });
    g.act('c', { type: 'allin' });
    expect(g.potBreakdown()).toBeNull();
    while (g.phase === 'betting' && g.seats[g.toAct].committed < 200) {
      const id = g.seats[g.toAct].id;
      g.act(id, { type: 'raise', amount: 400 }).error && g.act(id, { type: 'call' });
    }
    expect(g.potBreakdown()?.length).toBe(2);
    while (g.phase === 'betting') {
      const id = g.seats[g.toAct].id;
      g.act(id, { type: id === 'b' ? 'fold' : 'check' });
    }
    expect(g.player('b').folded).toBe(true);
    expect(g.potBreakdown()).toEqual([600, 400]);
  });

  it('awards the pot when all-in players leave during a held runout', () => {
    const g = new Game({ ...settings }, { holdRunout: true });
    ['p0', 'p1', 'p2'].forEach((id) => g.addPlayer(id, id, 1000));
    g.startHand();
    const first = g.seats[g.toAct].id;
    g.act(first, { type: 'fold' });
    g.act(g.seats[g.toAct].id, { type: 'allin' });
    g.act(g.seats[g.toAct].id, { type: 'call' });
    expect(g.phase).toBe('runout');
    const [a, b] = g.seats.filter((p) => p.id !== first);
    g.removePlayer(a.id);
    expect(g.phase).toBe('showdown');
    expect(b.stack).toBe(3000 - g.seats.find((p) => p.id === first).stack - a.stack);
    expect(total(g)).toBe(3000);
  });

  it('conserves chips over many random hands', () => {
    let seed = 42;
    const rng = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const g = new Game({ ...settings }, { rng });
    for (let i = 0; i < 6; i++) g.addPlayer(`p${i}`, `P${i}`, 500);
    for (let h = 0; h < 400 && g.canStartHand(); h++) {
      g.startHand();
      let guard = 0;
      while (g.phase === 'betting' || g.phase === 'sniping') {
        if (guard++ > 200) throw new Error('stuck');
        if (g.phase === 'sniping') {
          const r = rng();
          g.snipe(g.seats[g.toSnipe].id, r < 0.5 ? null : { cat: Math.floor(rng() * 4), rank: 10 + Math.floor(rng() * 5) });
          continue;
        }
        const id = g.seats[g.toAct].id;
        const l = g.legalActions(id);
        const r = rng();
        let res;
        if (r < 0.15) res = g.act(id, { type: 'fold' });
        else if (r < 0.6) res = g.act(id, { type: l.canCheck ? 'check' : 'call' });
        else if (r < 0.9 && l.canRaise) res = g.act(id, { type: 'raise', amount: l.minRaiseTo + Math.floor(rng() * 50) });
        else if (l.canRaise) res = g.act(id, { type: 'allin' });
        else res = g.act(id, { type: l.canCheck ? 'check' : 'call' });
        expect(res.error).toBeUndefined();
      }
      expect(total(g)).toBe(3000);
      g.seats.forEach((p) => expect(p.stack).toBeGreaterThanOrEqual(0));
    }
  });

  it('player leaving mid-hand folds and is removed next hand', () => {
    const g = setup(3);
    g.startHand();
    const actor = g.seats[g.toAct].id;
    const other = g.seats.find((p) => p.id !== actor && p.inHand).id;
    g.removePlayer(other);
    expect(g.player(other).folded).toBe(true);
    checkDown(g);
    while (g.phase === 'sniping') g.snipe(g.seats[g.toSnipe].id, null);
    g.startHand();
    expect(g.player(other)).toBeUndefined();
  });
});

describe('room stats', () => {
  it('records kills, self-snipes, denied pots and the hand log', () => {
    const g = setup(3);
    const stats = createStats();
    g.seats.forEach((p) => recordBuyIn(stats, p.id, p.name, 1000));
    g.onEvent = (ev) => { if (ev.type === 'handEnd') recordHand(stats, g, ev.results); };
    g.startHand();
    rig(g, [['Ah', 'Ad'], ['Kh', 'Qd'], ['7h', '7d']], ['As', '7c', '2d', '9s', '4h']);
    checkDown(g);
    const plan = { p0: null, p1: { cat: 3, rank: 14 }, p2: { cat: 3, rank: 7 } };
    while (g.phase === 'sniping') {
      const id = g.seats[g.toSnipe].id;
      g.snipe(id, plan[id]);
    }
    const P = stats.players;
    expect(P.p1).toMatchObject({ shots: 1, hits: 1, kills: 1, denied: 1, won: 1 });
    expect(P.p2).toMatchObject({ shots: 1, hits: 0, kills: 0, selfHits: 1, deaths: 1 });
    expect(P.p0.deaths).toBe(1);
    expect(stats.kills).toEqual({ 'p1>p0': 1 });
    expect(stats.catKills[3]).toBe(2);
    expect(stats.log[0].winners[0].id).toBe('p1');
    expect(stats.log[0].snipes.find((s) => s.id === 'p1').hits).toEqual(['P0']);
    const view = statsView(stats, g);
    expect(view.players.reduce((s, p) => s + p.net, 0)).toBe(0);
    recordLeave(stats, 'p1', g.player('p1').stack);
    g.removePlayer('p1');
    const after = statsView(stats, g);
    const p1 = after.players.find((p) => p.id === 'p1');
    expect(p1).toMatchObject({ left: true, stack: 0 });
    expect(p1.net).toBe(p1.buyOut - 1000);
    expect(after.players.reduce((s, p) => s + p.net, 0)).toBe(0);
  });
});
