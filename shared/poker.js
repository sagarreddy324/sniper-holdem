export const SUITS = ['s', 'h', 'd', 'c'];
export const RANKS = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14];
export const RANK_CHAR = { 10: 'T', 11: 'J', 12: 'Q', 13: 'K', 14: 'A' };
export const RANK_LABEL = { 11: 'J', 12: 'Q', 13: 'K', 14: 'A' };

export const CATEGORIES = [
  { id: 0, key: 'high', name: 'High Card' },
  { id: 1, key: 'pair', name: 'Pair' },
  { id: 2, key: 'twopair', name: 'Two Pair' },
  { id: 3, key: 'trips', name: 'Three of a Kind' },
  { id: 4, key: 'straight', name: 'Straight' },
  { id: 5, key: 'flush', name: 'Flush' },
  { id: 6, key: 'fullhouse', name: 'Full House' },
  { id: 7, key: 'quads', name: 'Four of a Kind' },
  { id: 8, key: 'straightflush', name: 'Straight Flush' },
];

export function rankLabel(r) {
  return RANK_LABEL[r] || String(r);
}

const RANK_PLURAL = { 6: 'Sixes', 11: 'Jacks', 12: 'Queens', 13: 'Kings', 14: 'Aces' };
export function rankPlural(r) {
  return RANK_PLURAL[r] || `${r}s`;
}

export function cardCode(rank, suit) {
  return (RANK_CHAR[rank] || String(rank)) + suit;
}

export function parseCard(code) {
  const ch = code[0];
  const map = { T: 10, J: 11, Q: 12, K: 13, A: 14 };
  return { r: map[ch] || Number(ch), s: code[1] };
}

export function newDeck() {
  const deck = [];
  for (const s of SUITS) for (const r of RANKS) deck.push(cardCode(r, s));
  return deck;
}

// Valid key ranks for a category when naming a snipe.
export function validSnipeRanks(cat) {
  if (cat === 4 || cat === 8) return [5, 6, 7, 8, 9, 10, 11, 12, 13, 14];
  if (cat === 5) return [7, 8, 9, 10, 11, 12, 13, 14];
  if (cat === 0) return [7, 8, 9, 10, 11, 12, 13, 14];
  if (cat === 2) return [3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14];
  return RANKS.slice();
}

export function isValidSnipe(snipe) {
  if (!snipe || typeof snipe !== 'object') return false;
  const { cat, rank } = snipe;
  if (!Number.isInteger(cat) || cat < 0 || cat > 8) return false;
  return validSnipeRanks(cat).includes(rank);
}

export function snipeLabel({ cat, rank }) {
  const r = rankLabel(rank);
  const rs = rankPlural(rank);
  switch (cat) {
    case 8: return rank === 14 ? 'Royal Flush' : `${r}-high Straight Flush`;
    case 7: return `Four ${rs}`;
    case 6: return `${rs} Full House`;
    case 5: return `${r}-high Flush`;
    case 4: return `${r}-high Straight`;
    case 3: return `Three ${rs}`;
    case 2: return `${rs}-up Two Pair`;
    case 1: return `Pair of ${rs}`;
    default: return `${r}-high`;
  }
}

function evaluate5(cards) {
  const ranks = cards.map((c) => c.r).sort((a, b) => b - a);
  const flush = cards.every((c) => c.s === cards[0].s);
  const uniq = [...new Set(ranks)];
  let straightTop = 0;
  if (uniq.length === 5) {
    if (ranks[0] - ranks[4] === 4) straightTop = ranks[0];
    else if (ranks[0] === 14 && ranks[1] === 5) straightTop = 5;
  }
  const counts = new Map();
  for (const r of ranks) counts.set(r, (counts.get(r) || 0) + 1);
  const groups = [...counts.entries()].sort((a, b) => b[1] - a[1] || b[0] - a[0]);
  const ordered = groups.map((g) => g[0]);
  if (straightTop && flush) return { cat: 8, tiebreak: [straightTop] };
  if (groups[0][1] === 4) return { cat: 7, tiebreak: ordered };
  if (groups[0][1] === 3 && groups[1][1] === 2) return { cat: 6, tiebreak: ordered };
  if (flush) return { cat: 5, tiebreak: ranks };
  if (straightTop) return { cat: 4, tiebreak: [straightTop] };
  if (groups[0][1] === 3) return { cat: 3, tiebreak: ordered };
  if (groups[0][1] === 2 && groups[1][1] === 2) return { cat: 2, tiebreak: ordered };
  if (groups[0][1] === 2) return { cat: 1, tiebreak: ordered };
  return { cat: 0, tiebreak: ranks };
}

export function compareHands(a, b) {
  if (a.cat !== b.cat) return a.cat - b.cat;
  for (let i = 0; i < Math.max(a.tiebreak.length, b.tiebreak.length); i++) {
    const d = (a.tiebreak[i] || 0) - (b.tiebreak[i] || 0);
    if (d) return d;
  }
  return 0;
}

// Best 5-card hand from 5-7 card codes.
export function bestHand(codes) {
  const cards = codes.map(parseCard);
  let best = null;
  const n = cards.length;
  for (let a = 0; a < n; a++)
    for (let b = a + 1; b < n; b++)
      for (let c = b + 1; c < n; c++)
        for (let d = c + 1; d < n; d++)
          for (let e = d + 1; e < n; e++) {
            const combo = [cards[a], cards[b], cards[c], cards[d], cards[e]];
            const h = evaluate5(combo);
            if (!best || compareHands(h, best) > 0) {
              best = h;
              best.cards = [a, b, c, d, e].map((i) => codes[i]);
            }
          }
  best.rank = best.tiebreak[0];
  best.snipeKey = { cat: best.cat, rank: best.rank };
  best.label = snipeLabel(best.snipeKey);
  return best;
}

export function snipeMatches(hand, snipe) {
  return hand.cat === snipe.cat && hand.rank === snipe.rank;
}

// Hands an opponent could hold given visible cards. Returns Set of "cat:rank".
export function possibleOpponentHands(board, ownHole = []) {
  const known = new Set([...board, ...ownHole]);
  const remaining = newDeck().filter((c) => !known.has(c));
  const out = new Map();
  for (let i = 0; i < remaining.length; i++)
    for (let j = i + 1; j < remaining.length; j++) {
      const h = bestHand([...board, remaining[i], remaining[j]]);
      const k = `${h.cat}:${h.rank}`;
      out.set(k, (out.get(k) || 0) + 1);
    }
  return out;
}
