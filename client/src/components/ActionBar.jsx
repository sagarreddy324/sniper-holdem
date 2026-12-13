import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { formatChips } from './Chips.jsx';

export function ActionBar({ legal, potTotal, currentBet, bigBlind, onAct }) {
  const [amount, setAmount] = useState(legal.minRaiseTo);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setAmount(legal.minRaiseTo);
  }, [legal.minRaiseTo, legal.maxRaiseTo]);

  const clamp = (v) => Math.max(legal.minRaiseTo, Math.min(legal.maxRaiseTo, Math.round(v)));
  const potRaise = (f) => clamp(currentBet + f * (potTotal + legal.toCall));
  const presets = [
    ['½ Pot', potRaise(0.5)],
    ['¾ Pot', potRaise(0.75)],
    ['Pot', potRaise(1)],
    ['Max', legal.maxRaiseTo],
  ];

  const go = async (a) => {
    if (busy) return;
    setBusy(true);
    await onAct(a);
    setBusy(false);
  };

  const allIn = amount >= legal.maxRaiseTo;
  const step = Math.max(1, Math.floor(bigBlind / 2));

  return (
    <motion.div className="action-bar" initial={{ y: 120, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 120, opacity: 0 }}>
      {legal.canRaise && (
        <div className="raise-row">
          <div className="presets">
            {presets.map(([l, v]) => (
              <button key={l} className={`chip-btn ${amount === v ? 'on' : ''}`} onClick={() => setAmount(v)}>{l}</button>
            ))}
          </div>
          <div className="slider-row">
            <button className="nudge" onClick={() => setAmount(clamp(amount - step))}>−</button>
            <input
              type="range"
              min={legal.minRaiseTo}
              max={legal.maxRaiseTo}
              step={1}
              value={amount}
              onChange={(e) => setAmount(Number(e.target.value))}
            />
            <button className="nudge" onClick={() => setAmount(clamp(amount + step))}>+</button>
            <input
              className="amount-input"
              type="number"
              value={amount}
              min={legal.minRaiseTo}
              max={legal.maxRaiseTo}
              onChange={(e) => setAmount(Number(e.target.value))}
              onBlur={() => setAmount(clamp(amount))}
            />
          </div>
        </div>
      )}
      <div className="btn-row">
        <button className="act-btn fold" disabled={busy} onClick={() => go({ type: 'fold' })}>Fold</button>
        {legal.canCheck ? (
          <button className="act-btn check" disabled={busy} onClick={() => go({ type: 'check' })}>Check</button>
        ) : (
          <button className="act-btn call" disabled={busy} onClick={() => go({ type: 'call' })}>
            {legal.toCall >= legal.maxRaiseTo - (legal.maxRaiseTo - legal.toCall) && legal.toCall === legal.maxRaiseTo ? 'All-in' : 'Call'} <b>{formatChips(legal.toCall)}</b>
          </button>
        )}
        {legal.canRaise && (
          <button
            className="act-btn raise"
            disabled={busy}
            onClick={() => go(allIn ? { type: 'allin' } : { type: legal.isBet ? 'bet' : 'raise', amount: clamp(amount) })}
          >
            {allIn ? 'All-in' : legal.isBet ? 'Bet' : 'Raise to'} <b>{formatChips(clamp(amount))}</b>
          </button>
        )}
      </div>
    </motion.div>
  );
}
