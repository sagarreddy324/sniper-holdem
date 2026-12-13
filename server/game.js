import { randomInt } from 'node:crypto';
import { newDeck, bestHand, compareHands, isValidSnipe, snipeMatches, snipeLabel } from '../shared/poker.js';

const STREETS = ['preflop', 'flop', 'turn', 'river'];

function shuffle(arr, rng) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = rng ? Math.floor(rng() * (i + 1)) : randomInt(i + 1);
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export class Game {
  constructor(settings, { rng, onEvent, holdRunout = false } = {}) {
    this.settings = settings;
    this.rng = rng;
    this.holdRunout = holdRunout;
    this.onEvent = onEvent || (() => {});
    this.seats = []; // { id, name, stack, ... }
    this.dealer = -1;
    this.handNo = 0;
    this.phase = 'waiting'; // waiting | betting | sniping | showdown
    this.board = [];
    this.pots = [];
    this.log = [];
    this.results = null;
  }

  addPlayer(id, name, stack) {
    const p = {
      id, name, stack, hole: [], bet: 0, committed: 0,
      folded: false, allIn: false, inHand: false, needAct: false,
      raiseLocked: false, lastAction: null, snipe: undefined, sittingOut: false,
    };
    this.seats.push(p);
    return p;
  }

  removePlayer(id) {
    const idx = this.seats.findIndex((p) => p.id === id);
    if (idx < 0) return;
    const p = this.seats[idx];
    if (this.phase === 'betting' || this.phase === 'sniping' || this.phase === 'runout') {
      p.sittingOut = true;
      p.leaving = true;
      if (p.inHand && !p.folded) this.forceFold(p);
      return;
    }
    this.seats.splice(idx, 1);
    if (this.dealer >= idx && this.dealer > 0) this.dealer--;
  }

  purgeLeavers() {
    for (const p of [...this.seats]) if (p.leaving) this.removePlayer(p.id);
  }

  player(id) {
    return this.seats.find((p) => p.id === id);
  }

  emit(type, data = {}) {
    const ev = { type, ...data };
    this.log.push(ev);
    if (this.log.length > 50) this.log.shift();
    this.onEvent(ev);
  }

  eligibleToDeal() {
    return this.seats.filter((p) => p.stack > 0 && !p.sittingOut);
  }

  nextIdx(from, pred) {
    const n = this.seats.length;
    for (let k = 1; k <= n; k++) {
      const i = (from + k + n) % n;
      if (pred(this.seats[i], i)) return i;
    }
    return -1;
  }

  canStartHand() {
    return this.eligibleToDeal().length >= 2;
  }

  startHand() {
    this.purgeLeavers();
    if (!this.canStartHand()) {
      this.phase = 'waiting';
      return false;
    }
    this.handNo++;
    this.deck = shuffle(newDeck(), this.rng);
    this.board = [];
    this.results = null;
    this.snipes = [];
    for (const p of this.seats) {
      Object.assign(p, {
        hole: [], bet: 0, committed: 0, folded: false, allIn: false,
        inHand: p.stack > 0 && !p.sittingOut, needAct: false, raiseLocked: false,
        lastAction: null, snipe: undefined, revealed: false, best: null, sniped: false, acted: false,
      });
    }
    const inHand = (p) => p.inHand;
    this.dealer = this.nextIdx(this.dealer < 0 ? -1 : this.dealer, inHand);
    const headsUp = this.seats.filter(inHand).length === 2;
    const sbIdx = headsUp ? this.dealer : this.nextIdx(this.dealer, inHand);
    const bbIdx = this.nextIdx(sbIdx, inHand);
    this.sbIdx = sbIdx;
    this.bbIdx = bbIdx;
    this.phase = 'betting';
    this.street = 'preflop';
    this.currentBet = 0;
    this.minRaise = this.settings.bigBlind;
    this.postBlind(this.seats[sbIdx], this.settings.smallBlind, 'SB');
    this.postBlind(this.seats[bbIdx], this.settings.bigBlind, 'BB');
    this.currentBet = Math.max(this.settings.bigBlind, this.seats[sbIdx].bet, this.seats[bbIdx].bet);
    for (let r = 0; r < 2; r++) {
      let i = sbIdx;
      do {
        if (this.seats[i].inHand) this.seats[i].hole.push(this.deck.pop());
        i = (i + 1) % this.seats.length;
      } while (i !== sbIdx);
    }
    for (const p of this.seats) if (p.inHand && !p.allIn) p.needAct = true;
    this.emit('handStart', { handNo: this.handNo, dealer: this.seats[this.dealer].id });
    this.toAct = this.nextIdx(bbIdx, (p) => p.inHand && !p.folded && !p.allIn);
    this.afterAction();
    return true;
  }

  postBlind(p, amount, label) {
    const amt = Math.min(amount, p.stack);
    p.stack -= amt;
    p.bet += amt;
    p.committed += amt;
    if (p.stack === 0) p.allIn = true;
    p.lastAction = { type: label, amount: amt };
  }

  activePlayers() {
    return this.seats.filter((p) => p.inHand && !p.folded);
  }

  legalActions(id) {
    const p = this.player(id);
    if (this.phase !== 'betting' || !p || this.seats[this.toAct] !== p) return null;
    const toCall = Math.min(this.currentBet - p.bet, p.stack);
    const maxTotal = p.bet + p.stack;
    const minRaiseTo = this.currentBet === 0 ? Math.min(this.settings.bigBlind, maxTotal) : Math.min(this.currentBet + this.minRaise, maxTotal);
    const othersCanAct = this.activePlayers().some((o) => o !== p && !o.allIn);
    const canRaise = !p.raiseLocked && maxTotal > this.currentBet && othersCanAct;
    return {
      canCheck: toCall === 0,
      toCall,
      canRaise,
      minRaiseTo,
      maxRaiseTo: maxTotal,
      isBet: this.currentBet === 0,
    };
  }

  act(id, action) {
    const legal = this.legalActions(id);
    if (!legal) return { error: 'Not your turn' };
    const p = this.player(id);
    const type = action?.type;
    if (type === 'fold') {
      p.folded = true;
      p.needAct = false;
      p.lastAction = { type: 'fold' };
    } else if (type === 'check') {
      if (!legal.canCheck) return { error: 'Cannot check' };
      p.needAct = false;
      p.lastAction = { type: 'check' };
    } else if (type === 'call') {
      if (legal.toCall === 0) return { error: 'Nothing to call' };
      this.putIn(p, legal.toCall);
      p.needAct = false;
      p.lastAction = { type: p.allIn ? 'allin' : 'call', amount: p.bet };
    } else if (type === 'raise' || type === 'bet' || type === 'allin') {
      let to = type === 'allin' ? legal.maxRaiseTo : Math.floor(Number(action.amount));
      if (type === 'allin' && !legal.canRaise) {
        if (legal.toCall === 0) return { error: 'Cannot raise' };
        return this.act(id, { type: 'call' });
      }
      if (!legal.canRaise) return { error: 'Cannot raise' };
      if (!Number.isFinite(to)) return { error: 'Bad amount' };
      to = Math.min(to, legal.maxRaiseTo);
      if (to < legal.minRaiseTo && to !== legal.maxRaiseTo) return { error: `Minimum is ${legal.minRaiseTo}` };
      const raiseSize = to - this.currentBet;
      const full = raiseSize >= this.minRaise;
      this.putIn(p, to - p.bet);
      p.needAct = false;
      p.raiseLocked = false;
      if (to > this.currentBet) {
        if (full) this.minRaise = raiseSize;
        this.currentBet = to;
        for (const o of this.activePlayers()) {
          if (o === p || o.allIn) continue;
          o.needAct = true;
          o.raiseLocked = full ? false : o.raiseLocked || o.acted;
        }
      }
      p.lastAction = { type: p.allIn ? 'allin' : legal.isBet ? 'bet' : 'raise', amount: p.bet };
    } else {
      return { error: 'Unknown action' };
    }
    p.acted = true;
    this.emit('action', { playerId: p.id, action: p.lastAction });
    this.afterAction();
    return { ok: true };
  }

  forceFold(p) {
    const wasTurn = this.phase === 'betting' && this.seats[this.toAct] === p;
    p.folded = true;
    p.needAct = false;
    p.lastAction = { type: 'fold' };
    this.emit('action', { playerId: p.id, action: p.lastAction });
    if (this.phase === 'sniping') {
      if (this.seats[this.toSnipe] === p || this.activePlayers().length <= 1) this.advanceSnipe();
    } else if (this.phase === 'betting') {
      if (wasTurn || this.activePlayers().length <= 1) this.afterAction();
    } else if (this.phase === 'runout') {
      const active = this.activePlayers();
      if (active.length === 1) this.winUncontested(active[0]);
    }
  }

  timeout(id) {
    const p = this.player(id);
    if (!p) return;
    if (this.phase === 'betting' && this.seats[this.toAct] === p) {
      const legal = this.legalActions(id);
      this.act(id, { type: legal.canCheck ? 'check' : 'fold' });
    } else if (this.phase === 'sniping' && this.seats[this.toSnipe] === p) {
      this.snipe(id, null);
    }
  }

  putIn(p, amt) {
    const a = Math.min(amt, p.stack);
    p.stack -= a;
    p.bet += a;
    p.committed += a;
    if (p.stack === 0) p.allIn = true;
  }

  afterAction() {
    const active = this.activePlayers();
    if (active.length === 1) return this.winUncontested(active[0]);
    const pending = active.filter((p) => !p.allIn && p.needAct);
    if (pending.length === 0) return this.endStreet();
    const next = this.nextIdx(this.toAct - 1, (p) => p.inHand && !p.folded && !p.allIn && p.needAct);
    this.toAct = next;
    this.turnStarted = Date.now();
  }

  collectBets() {
    this.returnUncalled();
    for (const p of this.seats) {
      p.bet = 0;
    }
    this.currentBet = 0;
    this.minRaise = this.settings.bigBlind;
  }

  returnUncalled() {
    const [top, second = 0] = this.seats.map((p) => p.committed).sort((x, y) => y - x);
    const leaders = this.seats.filter((p) => p.committed === top);
    const p = leaders[0];
    if (leaders.length !== 1 || !p.inHand || p.folded || top <= second) return;
    const extra = top - second;
    p.committed -= extra;
    p.bet = Math.max(0, p.bet - extra);
    p.stack += extra;
    if (p.stack > 0) p.allIn = false;
  }

  endStreet() {
    this.collectBets();
    const active = this.activePlayers();
    const canAct = active.filter((p) => !p.allIn);
    const si = STREETS.indexOf(this.street);
    if (si === 3) return this.startSniping();
    const draw = (n) => {
      this.deck.pop();
      for (let i = 0; i < n; i++) this.board.push(this.deck.pop());
    };
    if (canAct.length <= 1) {
      this.runoutFrom = this.board.length;
      while (this.board.length < 5) draw(this.board.length === 0 ? 3 : 1);
      this.street = 'river';
      this.emit('runout', { board: [...this.board], from: this.runoutFrom });
      if (this.holdRunout) {
        this.collectBets();
        this.phase = 'runout';
        return;
      }
      return this.startSniping();
    }
    draw(si === 0 ? 3 : 1);
    this.street = STREETS[si + 1];
    this.emit('street', { street: this.street, board: [...this.board] });
    for (const p of this.seats) {
      p.lastAction = p.inHand && !p.folded && p.allIn ? p.lastAction : null;
      p.raiseLocked = false;
      p.acted = false;
      if (p.inHand && !p.folded && !p.allIn) p.needAct = true;
    }
    this.toAct = this.nextIdx(this.dealer, (p) => p.inHand && !p.folded && !p.allIn);
    this.turnStarted = Date.now();
  }

  finishRunout() {
    if (this.phase === 'runout') this.startSniping();
  }

  startSniping() {
    this.collectBets();
    if (!this.settings.sniping) return this.showdown();
    this.phase = 'sniping';
    this.toSnipe = this.nextIdx(this.dealer, (p) => p.inHand && !p.folded);
    this.turnStarted = Date.now();
    this.emit('snipePhase', {});
  }

  snipe(id, snipe) {
    if (this.phase !== 'sniping') return { error: 'Not sniping now' };
    const p = this.player(id);
    if (!p || this.seats[this.toSnipe] !== p) return { error: 'Not your turn to snipe' };
    if (snipe !== null && !isValidSnipe(snipe)) return { error: 'Invalid snipe' };
    p.snipe = snipe ? { cat: snipe.cat, rank: snipe.rank } : null;
    this.snipes.push({ playerId: p.id, snipe: p.snipe });
    this.emit('snipe', { playerId: p.id, snipe: p.snipe, label: p.snipe ? snipeLabel(p.snipe) : null });
    this.advanceSnipe();
    return { ok: true };
  }

  advanceSnipe() {
    const active = this.activePlayers();
    if (active.length === 1) return this.winUncontested(active[0]);
    const next = this.nextIdx(this.toSnipe, (p) => p.inHand && !p.folded && p.snipe === undefined);
    if (next < 0 || this.seats[next].snipe !== undefined) return this.showdown();
    this.toSnipe = next;
    this.turnStarted = Date.now();
  }

  buildPots() {
    const contributors = this.seats.filter((p) => p.committed > 0);
    const levels = [...new Set(this.seats.filter((p) => p.inHand && !p.folded).map((p) => p.committed))].sort((a, b) => a - b);
    const pots = [];
    let prev = 0;
    for (const lvl of levels) {
      let amount = 0;
      for (const p of contributors) amount += Math.max(0, Math.min(p.committed, lvl) - prev);
      const eligible = this.seats.filter((p) => p.inHand && !p.folded && p.committed >= lvl);
      const funders = contributors.filter((p) => p.committed > prev).length;
      if (amount > 0) pots.push({ amount, eligible, funders });
      prev = lvl;
    }
    // Chips put in above the highest live contribution (folded overbets) go to the last pot.
    let leftover = 0;
    for (const p of contributors) leftover += Math.max(0, p.committed - prev);
    if (leftover && pots.length) pots[pots.length - 1].amount += leftover;
    return pots;
  }

  potBreakdown() {
    if (!this.seats.some((p) => p.inHand && p.allIn)) return null;
    const pots = this.buildPots().filter((p) => p.funders > 1);
    return pots.length > 1 ? pots.map((p) => p.amount) : null;
  }

  potTotal() {
    return this.seats.reduce((s, p) => s + p.committed, 0);
  }

  winUncontested(p) {
    this.collectBets();
    const amount = this.potTotal();
    p.stack += amount;
    this.phase = 'showdown';
    this.results = { uncontested: true, winners: [{ playerId: p.id, amount }], sniped: [], snipes: this.snipes || [] };
    this.emit('handEnd', { results: this.results });
  }

  showdown() {
    this.phase = 'showdown';
    const active = this.activePlayers();
    const allSnipes = this.seats.filter((p) => p.snipe).map((p) => p.snipe);
    for (const p of active) {
      p.best = bestHand([...p.hole, ...this.board]);
      p.sniped = allSnipes.some((s) => snipeMatches(p.best, s));
      p.revealed = true;
    }
    const pots = this.buildPots();
    const winnings = new Map();
    const potResults = [];
    const firstLeft = this.nextIdx(this.dealer, () => true);
    const seatOrder = (p) => (this.seats.indexOf(p) - firstLeft + this.seats.length) % this.seats.length;
    for (const pot of pots) {
      const alive = pot.eligible.filter((p) => !p.sniped);
      const pool = alive.length ? alive : pot.eligible;
      let winners = [];
      if (!alive.length) {
        winners = pool;
      } else {
        for (const p of pool) {
          if (!winners.length) winners = [p];
          else {
            const c = compareHands(p.best, winners[0].best);
            if (c > 0) winners = [p];
            else if (c === 0) winners.push(p);
          }
        }
      }
      winners.sort((a, b) => seatOrder(a) - seatOrder(b));
      const share = Math.floor(pot.amount / winners.length);
      let rem = pot.amount - share * winners.length;
      for (const w of winners) {
        const amt = share + (rem-- > 0 ? 1 : 0);
        w.stack += amt;
        winnings.set(w.id, (winnings.get(w.id) || 0) + amt);
      }
      potResults.push({ amount: pot.amount, winners: winners.map((w) => w.id), allSniped: !alive.length });
    }
    this.results = {
      uncontested: false,
      pots: potResults,
      winners: [...winnings.entries()].map(([playerId, amount]) => ({ playerId, amount })),
      sniped: active.filter((p) => p.sniped).map((p) => p.id),
      snipes: this.snipes || [],
    };
    this.emit('handEnd', { results: this.results });
  }

  viewFor(viewerId) {
    const showdown = this.phase === 'showdown';
    return {
      phase: this.phase,
      handNo: this.handNo,
      street: this.street,
      board: this.board,
      pot: this.potTotal() - this.seats.reduce((s, p) => s + p.bet, 0),
      potTotal: this.potTotal(),
      sidePots: this.phase === 'betting' || this.phase === 'sniping' || this.phase === 'runout' ? this.potBreakdown() : null,
      currentBet: this.currentBet,
      dealerId: this.seats[this.dealer]?.id ?? null,
      sbId: this.phase !== 'waiting' ? this.seats[this.sbIdx]?.id : null,
      bbId: this.phase !== 'waiting' ? this.seats[this.bbIdx]?.id : null,
      toActId: this.phase === 'betting' ? this.seats[this.toAct]?.id : null,
      toSnipeId: this.phase === 'sniping' ? this.seats[this.toSnipe]?.id : null,
      turnStarted: this.turnStarted || null,
      results: this.results,
      players: this.seats.map((p) => {
        const mine = p.id === viewerId;
        const show = mine || (showdown && p.revealed);
        return {
          id: p.id,
          name: p.name,
          avatar: p.avatar ?? null,
          stack: p.stack,
          bet: p.bet,
          committed: p.committed,
          folded: p.folded,
          allIn: p.allIn,
          inHand: p.inHand,
          sittingOut: p.sittingOut,
          lastAction: p.lastAction,
          hasCards: p.inHand && !p.folded && p.hole.length > 0,
          hole: show ? p.hole : null,
          best: show && p.best ? { cat: p.best.cat, rank: p.best.rank, label: p.best.label, cards: p.best.cards } : null,
          myBest: mine && p.hole.length && this.board.length >= 3 ? bestHand([...p.hole, ...this.board]).label : null,
          snipe: p.snipe === undefined ? undefined : p.snipe,
          sniped: showdown ? !!p.sniped : false,
        };
      }),
      legal: this.legalActions(viewerId),
    };
  }
}
