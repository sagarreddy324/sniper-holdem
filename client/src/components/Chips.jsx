import { motion } from 'framer-motion';

const DENOMS = [
  [5000, 'chip-orange'],
  [1000, 'chip-gold'],
  [500, 'chip-purple'],
  [100, 'chip-black'],
  [25, 'chip-green'],
  [5, 'chip-red'],
  [1, 'chip-white'],
];

export function formatChips(n) {
  if (n >= 1000000) return `${(n / 1000000).toFixed(n % 1000000 ? 1 : 0)}M`;
  if (n >= 10000) return `${(n / 1000).toFixed(n % 1000 ? 1 : 0)}K`;
  return n.toLocaleString();
}

function breakdown(amount) {
  const cols = [];
  let left = amount;
  for (const [v, cls] of DENOMS) {
    const n = Math.floor(left / v);
    if (n > 0) {
      cols.push({ cls, n: Math.min(n, 8) });
      left -= n * v;
    }
    if (cols.length >= 3) break;
  }
  return cols;
}

export function ChipStack({ amount, label = true, className = '' }) {
  if (!amount) return null;
  const cols = breakdown(amount);
  return (
    <div className={`chipstack ${className}`}>
      <div className="chip-cols">
        {cols.map((col, ci) => (
          <div className="chip-col" key={ci}>
            {Array.from({ length: col.n }).map((_, i) => (
              <motion.div
                key={i}
                className={`chip ${col.cls}`}
                style={{ bottom: i * 4 }}
                initial={{ y: -30, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                transition={{ delay: i * 0.025 + ci * 0.05, type: 'spring', stiffness: 500, damping: 30 }}
              />
            ))}
          </div>
        ))}
      </div>
      {label && <div className="chip-label">{formatChips(amount)}</div>}
    </div>
  );
}
