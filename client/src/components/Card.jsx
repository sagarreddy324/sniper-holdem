import { motion } from 'framer-motion';
import { parseCard } from '../../../shared/poker.js';

const SUIT = { s: '♠', h: '♥', d: '♦', c: '♣' };
const LABEL = { 10: '10', 11: 'J', 12: 'Q', 13: 'K', 14: 'A' };

export function Card({ code, size = 'md', delay = 0, highlight = false, dim = false, from = { x: 0, y: -120 }, flipIn = true, slow = false }) {
  const known = !!code;
  const c = known ? parseCard(code) : null;
  const red = c && (c.s === 'h' || c.s === 'd');
  return (
    <motion.div
      className={`card card-${size} ${highlight ? 'card-hl' : ''} ${dim ? 'card-dim' : ''} ${slow ? 'card-slow' : ''}`}
      initial={slow ? { opacity: 0, x: 0, y: -30, scale: 1.9, rotate: 0 } : { opacity: 0, x: from.x, y: from.y, scale: 0.6, rotate: -10 }}
      animate={{ opacity: 1, x: 0, y: 0, scale: 1, rotate: 0 }}
      exit={{ opacity: 0, scale: 0.6, y: -40, transition: { duration: 0.25 } }}
      transition={slow ? { duration: 0.9, ease: [0.2, 0.8, 0.3, 1], delay } : { type: 'spring', stiffness: 260, damping: 24, delay }}
    >
      <motion.div
        className="card-inner"
        initial={{ rotateY: flipIn && known ? 180 : known ? 0 : 180 }}
        animate={{ rotateY: known ? 0 : 180 }}
        transition={slow ? { duration: 1.3, delay: delay + 0.7, ease: [0.6, 0, 0.2, 1] } : { duration: 0.55, delay: delay + (flipIn ? 0.25 : 0), ease: [0.3, 1.2, 0.5, 1] }}
      >
        <div className={`card-face card-front ${red ? 'red' : 'black'}`}>
          {c && (
            <>
              <div className="card-corner">
                <span className="card-rank">{LABEL[c.r] || c.r}</span>
                <span className="card-suit-sm">{SUIT[c.s]}</span>
              </div>
              <div className="card-pip">{SUIT[c.s]}</div>
              <div className="card-corner card-corner-br">
                <span className="card-rank">{LABEL[c.r] || c.r}</span>
                <span className="card-suit-sm">{SUIT[c.s]}</span>
              </div>
            </>
          )}
        </div>
        <div className="card-face card-back">
          <div className="card-back-inner">
            <svg viewBox="0 0 40 40" className="card-back-logo">
              <circle cx="20" cy="20" r="11" fill="none" stroke="currentColor" strokeWidth="2" />
              <path d="M20 3v10M20 27v10M3 20h10M27 20h10" stroke="currentColor" strokeWidth="2" />
              <circle cx="20" cy="20" r="2" fill="currentColor" />
            </svg>
          </div>
        </div>
      </motion.div>
    </motion.div>
  );
}
