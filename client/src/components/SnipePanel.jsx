import { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { CATEGORIES, validSnipeRanks, rankLabel, snipeLabel, possibleOpponentHands, bestHand } from '../../../shared/poker.js';

export function SnipePanel({ board, hole, snipes, onSnipe }) {
  const [cat, setCat] = useState(null);
  const [rank, setRank] = useState(null);
  const [busy, setBusy] = useState(false);

  const possible = useMemo(() => possibleOpponentHands(board, hole || []), [board, hole]);
  const mine = useMemo(() => (hole?.length ? bestHand([...hole, ...board]) : null), [board, hole]);
  const catPossible = (c) => [...possible.keys()].some((k) => k.startsWith(`${c}:`));
  const selected = cat != null && rank != null ? { cat, rank } : null;
  const isMine = selected && mine && mine.cat === cat && mine.rank === rank;
  const already = selected && snipes.some((s) => s && s.cat === cat && s.rank === rank);

  const go = async (s) => {
    if (busy) return;
    setBusy(true);
    await onSnipe(s);
    setBusy(false);
  };

  return (
    <motion.div className="snipe-panel" initial={{ y: 200, opacity: 0, scale: 0.9 }} animate={{ y: 0, opacity: 1, scale: 1 }} exit={{ y: 200, opacity: 0 }} transition={{ type: 'spring', stiffness: 220, damping: 22 }}>
      <div className="sp-head">
        <div className="sp-scope">
          <svg viewBox="0 0 40 40"><circle cx="20" cy="20" r="14" fill="none" stroke="currentColor" strokeWidth="2.5" /><path d="M20 2v12M20 26v12M2 20h12M26 20h12" stroke="currentColor" strokeWidth="2.5" /><circle cx="20" cy="20" r="2.5" fill="currentColor" /></svg>
        </div>
        <div>
          <div className="sp-title">Take your shot</div>
          <div className="sp-sub">Name a hand. Anyone holding it drops to last.{mine && <> Yours: <b>{mine.label}</b></>}</div>
        </div>
      </div>
      <div className="sp-cats">
        {CATEGORIES.slice().reverse().map((c) => (
          <button key={c.id} className={`sp-cat ${cat === c.id ? 'on' : ''} ${catPossible(c.id) ? '' : 'impossible'}`} onClick={() => { setCat(c.id); setRank(null); }}>
            {c.name}
          </button>
        ))}
      </div>
      {cat != null && (
        <div className="sp-ranks">
          {validSnipeRanks(cat).map((r) => {
            const k = `${cat}:${r}`;
            const can = possible.has(k);
            return (
              <button key={r} className={`sp-rank ${rank === r ? 'on' : ''} ${can ? '' : 'impossible'} ${mine && mine.cat === cat && mine.rank === r ? 'mine' : ''}`} onClick={() => setRank(r)} title={can ? 'Possible for an opponent' : 'No opponent can hold this'}>
                {cat === 8 && r === 14 ? 'Royal' : rankLabel(r)}
              </button>
            );
          })}
        </div>
      )}
      <div className="sp-foot">
        <div className="sp-preview">
          {selected ? (
            <>
              <span className={isMine ? 'warn' : ''}>⌖ {snipeLabel(selected)}</span>
              {isMine && <em className="warn">That's your own hand!</em>}
              {already && <em>Already sniped</em>}
              {!possible.has(`${cat}:${rank}`) && <em>No opponent can hold this</em>}
            </>
          ) : (
            <span className="muted">Pick a hand type and rank</span>
          )}
        </div>
        <button className="act-btn check" disabled={busy} onClick={() => go(null)}>Pass</button>
        <button className="act-btn snipe" disabled={!selected || busy} onClick={() => go(selected)}>Fire</button>
      </div>
    </motion.div>
  );
}
