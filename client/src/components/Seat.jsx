import { motion, AnimatePresence } from 'framer-motion';
import { Card } from './Card.jsx';
import { formatChips } from './Chips.jsx';
import { snipeLabel } from '../../../shared/poker.js';
import { AvatarArt } from './Avatar.jsx';

const ACTION_TEXT = { fold: 'Fold', check: 'Check', call: 'Call', bet: 'Bet', raise: 'Raise', allin: 'All-in', SB: 'SB', BB: 'BB' };

export function hueFor(id) {
  let h = 0;
  for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) % 360;
  return h;
}

const SHARDS = Array.from({ length: 12 }).map((_, i) => {
  const a = (i / 12) * Math.PI * 2 + (i % 3) * 0.3;
  const d = 60 + ((i * 37) % 50);
  return { x: Math.cos(a) * d, y: Math.sin(a) * d, r: ((i * 73) % 300) - 150, s: 6 + ((i * 13) % 9) };
});

function Shatter() {
  return (
    <div className="shatter">
      <motion.div className="shatter-flash" initial={{ opacity: 0, scale: 0.4 }} animate={{ opacity: [0, 0.95, 0], scale: [0.4, 1.4, 1.8] }} transition={{ duration: 0.6, delay: 0.35 }} />
      <svg className="shatter-cracks" viewBox="-50 -50 100 100" preserveAspectRatio="none">
        {['M0 0 L-38 -30 L-48 -44', 'M0 0 L30 -34 L40 -48', 'M0 0 L46 6', 'M0 0 L26 40 L34 48', 'M0 0 L-20 44', 'M0 0 L-46 10', 'M-19 -15 L-6 -28', 'M15 -17 L28 -8', 'M23 3 L16 20', 'M-10 22 L-27 16', 'M0 0 L4 -48'].map((d, i) => (
          <motion.path key={d} d={d} fill="none" stroke="#fff" strokeOpacity={0.9 - (i % 3) * 0.2} strokeWidth={i < 6 ? 1.4 : 0.8} vectorEffect="non-scaling-stroke"
            initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.25, delay: 0.36 + (i % 6) * 0.02 }} />
        ))}
      </svg>
      <motion.div className="bullet-hole" initial={{ scale: 0, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ delay: 0.35, duration: 0.12 }} />
      {SHARDS.map((sh, i) => (
        <motion.div key={i} className="shard" style={{ width: sh.s, height: sh.s * 1.4 }}
          initial={{ x: 0, y: 0, rotate: 0, opacity: 0 }}
          animate={{ x: sh.x, y: [0, sh.y - 20, sh.y + 40], rotate: sh.r, opacity: [0, 1, 0] }}
          transition={{ duration: 0.9, delay: 0.36, ease: 'easeOut' }} />
      ))}
    </div>
  );
}

function Ring({ frac, urgent }) {
  const r = 44;
  const c = 2 * Math.PI * r;
  return (
    <svg className="timer-ring" viewBox="0 0 100 100">
      <circle cx="50" cy="50" r={r} className="timer-track" />
      <circle
        cx="50" cy="50" r={r}
        className={`timer-bar ${urgent ? 'urgent' : ''}`}
        strokeDasharray={c}
        strokeDashoffset={c * (1 - frac)}
      />
    </svg>
  );
}

export function Seat({ p, isMe, pos, turnFrac, isDealer, isTurn, isSnipeTurn, phase, winAmount, best, reaction, connected, isHost, side, center = { x: 600, y: 330 } }) {
  const hue = hueFor(p.id);
  const initials = p.name.split(' ').map((w) => w[0]).join('').slice(0, 2).toUpperCase();
  const active = isTurn || isSnipeTurn;
  const showCards = p.hasCards || (p.hole && phase === 'showdown');
  const cardsUp = isMe ? 'my-cards' : 'opp-cards';
  const winner = winAmount > 0;
  return (
    <div
      className={`seat ${isMe ? 'seat-me' : ''} ${p.folded ? 'seat-folded' : ''} ${winner ? 'seat-winner' : ''} ${p.sittingOut || (!p.inHand && phase !== 'waiting') ? 'seat-out' : ''} side-${side}`}
      style={{ left: pos.x, top: pos.y }}
    >
      <AnimatePresence>
        {showCards && (
          <div className={`seat-cards ${cardsUp} ${p.sniped ? 'cards-hit' : ''}`}>
            {[0, 1].map((i) => (
              <Card
                key={`${i}-${p.hole?.[i] || 'x'}`}
                code={p.hole?.[i]}
                size={isMe ? 'lg' : 'sm'}
                delay={i * 0.12}
                from={{ x: (center.x - pos.x) * 0.6, y: (center.y - pos.y) * 0.6 }}
                highlight={phase === 'showdown' && best?.cards?.includes(p.hole?.[i]) && !p.sniped}
                flipIn={isMe}
              />
            ))}
            {p.sniped && <Shatter />}
            {p.sniped && (
              <motion.div className="sniped-stamp" initial={{ scale: 3, opacity: 0, rotate: -30 }} animate={{ scale: 1, opacity: 1, rotate: -12 }} transition={{ type: 'spring', stiffness: 300, damping: 14, delay: 0.95 }}>
                <svg viewBox="0 0 40 40" className="stamp-cross">
                  <circle cx="20" cy="20" r="14" fill="none" stroke="currentColor" strokeWidth="3" />
                  <path d="M20 2v12M20 26v12M2 20h12M26 20h12" stroke="currentColor" strokeWidth="3" />
                </svg>
                SNIPED
              </motion.div>
            )}
          </div>
        )}
      </AnimatePresence>

      <div className={`avatar-wrap ${active ? 'active' : ''}`}>
        {active && turnFrac != null && <Ring frac={turnFrac} urgent={turnFrac < 0.25} />}
        <div className={`avatar ${p.avatar != null ? 'has-art' : ''}`} style={{ '--h': hue }}>
          {p.avatar != null ? <AvatarArt id={p.avatar} /> : <span>{initials}</span>}
        </div>
        {!connected && <div className="badge-offline" title="Disconnected">●</div>}
        {isDealer && <div className="dealer-btn">D</div>}
        {isHost && <div className="host-crown" title="Host">♛</div>}
        <AnimatePresence>
          {reaction && (
            <motion.div key={reaction.key} className="reaction" initial={{ y: 0, scale: 0.3, opacity: 0 }} animate={{ y: -70, scale: 1.4, opacity: 1 }} exit={{ opacity: 0, y: -100 }} transition={{ duration: 0.6 }}>
              {reaction.emoji}
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      <div className="nameplate">
        <div className="np-name">{p.name}{isMe && <span className="you-tag">YOU</span>}</div>
        <div className="np-stack">{p.allIn ? <span className="allin-tag">ALL-IN</span> : formatChips(p.stack)}</div>
      </div>

      <AnimatePresence mode="popLayout">
        {p.lastAction && phase !== 'showdown' && (
          <motion.div
            key={p.lastAction.type + (p.lastAction.amount || '')}
            className={`action-badge ab-${p.lastAction.type}`}
            initial={{ scale: 0, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0, opacity: 0 }}
          >
            {ACTION_TEXT[p.lastAction.type]}
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {p.snipe !== undefined && (phase === 'sniping' || phase === 'showdown') && (
          <motion.div className={`snipe-badge ${p.snipe ? '' : 'pass'}`} initial={{ scale: 0, y: 10 }} animate={{ scale: 1, y: 0 }} exit={{ scale: 0 }}>
            {p.snipe ? <>⌖ {snipeLabel(p.snipe)}</> : 'Passed'}
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {phase === 'showdown' && best && (
          <motion.div className={`hand-label ${p.sniped ? 'dead' : ''}`} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.3 }}>
            {best.label}
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {winner && (
          <motion.div className="win-amount" initial={{ opacity: 0, y: 10, scale: 0.6 }} animate={{ opacity: 1, y: -6, scale: 1 }} exit={{ opacity: 0 }} transition={{ delay: 0.9, type: 'spring' }}>
            +{formatChips(winAmount)}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
