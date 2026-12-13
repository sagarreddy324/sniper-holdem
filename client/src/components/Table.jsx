import { useEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence, useMotionValue, animate } from 'framer-motion';
import { Seat, hueFor } from './Seat.jsx';
import { Card } from './Card.jsx';
import { ChipStack, formatChips } from './Chips.jsx';
import { ActionBar } from './ActionBar.jsx';
import { SnipePanel } from './SnipePanel.jsx';
import { SettingsForm } from './SettingsForm.jsx';
import { Chat } from './Chat.jsx';
import { Ledger } from './Ledger.jsx';
import { isMuted, setMuted, play, buzz } from '../sound.js';
import { snipeMatches } from '../../../shared/poker.js';

export { planDrama } from '../../../shared/drama.js';

function potName(i, n) {
  if (n <= 1) return 'POT';
  if (i === 0) return 'MAIN';
  return n > 2 ? `SIDE ${i}` : 'SIDE';
}

const RAIL = { desktop: { x: 60, y: 60 }, portrait: { x: 34, y: 40 } };

function cardSpot(pos) {
  if (pos.side === 'me') return { x: pos.x, y: pos.y - 105 };
  if (pos.side === 'top') return { x: pos.x + 75, y: pos.y + 100 };
  if (pos.side === 'left') return { x: pos.x + 85, y: pos.y - 34 };
  if (pos.side === 'right') return { x: pos.x - 92, y: pos.y - 34 };
  return { x: pos.x, y: pos.y - 64 };
}

function rand(seed, k) {
  const v = Math.sin(seed * 12.9898 + k * 78.233) * 43758.5453;
  return v - Math.floor(v);
}

function LaserDot({ id, from, center, spread, target, W, H }) {
  const x = useMotionValue(center.x);
  const y = useMotionValue(center.y);
  const seed = hueFor(id) + 1;
  useEffect(() => {
    let ax;
    let ay;
    if (target) {
      ax = animate(x, target.x, { duration: 0.3, ease: 'easeIn' });
      ay = animate(y, target.y, { duration: 0.3, ease: 'easeIn' });
    } else {
      const xs = [x.get(), ...[1, 2, 3, 4, 5].map((k) => center.x + (rand(seed, k) - 0.5) * 2 * spread.x), x.get()];
      const ys = [y.get(), ...[1, 2, 3, 4, 5].map((k) => center.y + (rand(seed, k + 9) - 0.5) * 2 * spread.y), y.get()];
      ax = animate(x, xs, { duration: 10 + (seed % 4), repeat: Infinity, ease: 'easeInOut' });
      ay = animate(y, ys, { duration: 10 + (seed % 4), repeat: Infinity, ease: 'easeInOut' });
    }
    return () => {
      ax.stop();
      ay.stop();
    };
  }, [target?.x, target?.y, center.x, center.y, spread.x, spread.y, seed, x, y]);
  return (
    <>
      <svg className="laser-beam" width={W} height={H} viewBox={`0 0 ${W} ${H}`}>
        <motion.line x1={from.x} y1={from.y} x2={x} y2={y} />
      </svg>
      <motion.div className="laser-dot" style={{ x, y }} />
    </>
  );
}

function Confetti({ x, y, seed }) {
  return (
    <div className="confetti" style={{ left: x, top: y }}>
      {Array.from({ length: 34 }).map((_, i) => {
        const dx = (rand(seed, i) - 0.5) * 360;
        const up = 90 + rand(seed, i + 50) * 140;
        return (
          <motion.div
            key={i}
            className={`confetto c${i % 4}`}
            initial={{ x: 0, y: 0, opacity: 0, rotate: 0 }}
            animate={{ x: [0, dx * 0.7, dx], y: [0, -up, 160], opacity: [0, 1, 1, 0], rotate: rand(seed, i + 9) * 720 - 360 }}
            transition={{ duration: 2.2, delay: 1.3 + rand(seed, i + 3) * 0.25, ease: 'easeOut', times: [0, 0.35, 1] }}
          />
        );
      })}
    </div>
  );
}

function KillFeed({ feed, nameOf }) {
  return (
    <div className="kill-feed">
      <AnimatePresence>
        {feed.map((k) => (
          <motion.div key={k.key} className="kf-row" layout initial={{ x: -40, opacity: 0 }} animate={{ x: 0, opacity: 1 }} exit={{ opacity: 0, x: -20 }}>
            <b style={{ color: `hsl(${hueFor(k.shooter)} 80% 70%)` }}>{nameOf(k.shooter)}</b>
            <svg viewBox="0 0 40 40" className="kf-icon"><circle cx="20" cy="20" r="13" fill="none" stroke="currentColor" strokeWidth="3" /><path d="M20 2v11M20 27v11M2 20h11M27 20h11" stroke="currentColor" strokeWidth="3" /></svg>
            {k.shooter === k.victim ? <i>self-snipe</i> : <b style={{ color: `hsl(${hueFor(k.victim)} 80% 70%)` }}>{nameOf(k.victim)}</b>}
            <span>{k.label}</span>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}

const LAYOUTS = {
  desktop: { W: 1200, H: 720, CX: 600, CY: 340, rx: 520, ry: 290 },
  portrait: { W: 560, H: 940, CX: 280, CY: 440, rx: 222, ry: 372 },
};

function useNow(active) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!active) return;
    const t = setInterval(() => setNow(Date.now()), 100);
    return () => clearInterval(t);
  }, [active]);
  return now;
}

function calcLayout() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  if (w < h && w < 820) {
    const L = LAYOUTS.portrait;
    return { ...L, mode: 'portrait', scale: Math.min(w / (L.W + 8), (h - 52 - 150) / L.H, 1.3) };
  }
  const L = LAYOUTS.desktop;
  if (h < 560) {
    return { ...L, mode: 'short', scale: Math.min((w - 236) / L.W, (h - 46) / (L.H - 20)) };
  }
  const reserveBottom = w < 760 ? 210 : 130;
  return { ...L, mode: 'desktop', scale: Math.min(w / (L.W + 40), (h - 60 - reserveBottom) / L.H + 0.12, 1.25) };
}

function useLayout() {
  const [l, setL] = useState(calcLayout);
  useEffect(() => {
    const f = () => setL(calcLayout());
    window.addEventListener('resize', f);
    window.addEventListener('orientationchange', f);
    return () => {
      window.removeEventListener('resize', f);
      window.removeEventListener('orientationchange', f);
    };
  }, []);
  return l;
}

function seatPositions(n, { CX, CY, rx, ry, mode }) {
  return Array.from({ length: n }).map((_, i) => {
    const a = Math.PI / 2 + (i * 2 * Math.PI) / n;
    const x = CX + rx * Math.cos(a);
    const y = CY + ry * Math.sin(a) + (i === 0 ? 20 : 0);
    const band = mode === 'portrait' ? ry * 0.75 : 120;
    const side = i === 0 ? 'me' : y < CY - band ? 'top' : y > CY + band ? 'bottom' : x < CX ? 'left' : 'right';
    return { x, y, side };
  });
}

const lerp = (a, b, t) => a + (b - a) * t;

export function Table({ state, offset, reactions, announce, drama, actions, chatOpen, setChatOpen, unread }) {
  const { you, room, game } = state;
  const layout = useLayout();
  const { W, H, CX, CY, scale } = layout;
  const now = useNow(game.phase === 'betting' || game.phase === 'sniping');
  const [showSettings, setShowSettings] = useState(false);
  const [showLedger, setShowLedger] = useState(false);
  const [draft, setDraft] = useState(room.settings);
  const [muted, setMutedState] = useState(isMuted());
  const [copied, setCopied] = useState(false);
  const isHost = room.hostId === you;

  const me = game.players.find((p) => p.id === you);
  const ordered = useMemo(() => {
    const idx = Math.max(0, game.players.findIndex((p) => p.id === you));
    return [...game.players.slice(idx), ...game.players.slice(0, idx)];
  }, [game.players, you]);
  const positions = seatPositions(Math.max(ordered.length, 2), layout);
  const posOf = (id) => positions[ordered.findIndex((p) => p.id === id)] || { x: CX, y: CY };

  const turnId = game.toActId || game.toSnipeId;
  const elapsed = game.turnStarted ? now + offset - game.turnStarted : 0;
  const turnFrac = Math.max(0, 1 - elapsed / (room.settings.turnTime * 1000));
  const dramaActive = !!drama && drama.hand === game.handNo;
  const [, force] = useState(0);
  const holdResults = dramaActive && Date.now() - drama.key < drama.len;
  const winners = new Map(holdResults ? [] : (game.results?.winners || []).map((w) => [w.playerId, w.amount]));
  const seatPhase = holdResults && game.phase === 'showdown' ? 'reveal' : game.phase;
  const allInHand = game.phase === 'showdown' && !holdResults && !game.results?.uncontested && game.players.some((p) => p.inHand && !p.folded && p.allIn);

  useEffect(() => {
    if (!dramaActive) return undefined;
    const timers = [];
    const at = (sec, fn) => timers.push(setTimeout(fn, sec * 1000));
    const { d, len } = drama;
    for (const [i, t] of Object.entries(d)) if (Number(i) < 4) at(t, () => play('card'));
    for (let t = 0.2; t < d[4] + 0.6; t += 0.85) at(t, () => { play('heartbeat'); buzz(20); });
    at(d[4] + 1.6, () => play('boom'));
    at(len / 1000, () => force((n) => n + 1));
    return () => timers.forEach(clearTimeout);
  }, [drama?.key]);
  const memberById = new Map(room.members.map((m) => [m.id, m]));

  const link = `${window.location.origin}/?room=${room.code}`;
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
    } catch {
      /* clipboard blocked */
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  const snipesSoFar = game.players.filter((p) => p.snipe).map((p) => p.snipe);
  const myTurnToSnipe = game.phase === 'sniping' && game.toSnipeId === you && !holdResults;
  const nameOf = (id) => game.players.find((p) => p.id === id)?.name || memberById.get(id)?.name || 'Someone';

  const [feed, setFeed] = useState([]);
  const fedHand = useRef(0);
  useEffect(() => {
    if (game.phase !== 'showdown' || holdResults || !game.results || fedHand.current === game.handNo) return;
    fedHand.current = game.handNo;
    const kills = [];
    for (const s of game.players) {
      if (!s.snipe) continue;
      for (const v of game.players) {
        if (v.sniped && v.best && snipeMatches(v.best, s.snipe)) kills.push({ key: `${game.handNo}-${s.id}-${v.id}`, shooter: s.id, victim: v.id, label: v.best.label });
      }
    }
    if (!kills.length) return;
    setTimeout(() => setFeed((f) => [...f, ...kills].slice(-5)), 900);
    setTimeout(() => setFeed((f) => f.filter((k) => !kills.includes(k))), 9000);
  }, [game.phase, game.handNo, holdResults]);

  const tiltRef = useRef(null);
  useEffect(() => {
    const el = tiltRef.current;
    if (!el || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return undefined;
    let raf = 0;
    const set = (ry, rx) => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        el.style.setProperty('--ry', `${ry.toFixed(2)}deg`);
        el.style.setProperty('--rx', `${rx.toFixed(2)}deg`);
      });
    };
    const onMove = (e) => {
      if (e.pointerType !== 'mouse') return;
      set((e.clientX / window.innerWidth - 0.5) * 5, (0.5 - e.clientY / window.innerHeight) * 3);
    };
    let base = null;
    const onTilt = (e) => {
      if (e.gamma == null || e.beta == null) return;
      if (!base) base = { g: e.gamma, b: e.beta };
      const clamp = (v) => Math.max(-1, Math.min(1, v));
      set(clamp((e.gamma - base.g) / 25) * 5, clamp((base.b - e.beta) / 25) * 4);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('deviceorientation', onTilt);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('deviceorientation', onTilt);
    };
  }, []);

  const boxRef = useRef(null);
  const [lens, setLens] = useState(null);
  useEffect(() => {
    if (!myTurnToSnipe || !boxRef.current) {
      setLens(null);
      return;
    }
    const r = boxRef.current.getBoundingClientRect();
    setLens({ x: r.left + CX * scale, y: r.top + CY * scale });
  }, [myTurnToSnipe, CX, CY, scale]);

  const spotOn = (game.phase === 'betting' || game.phase === 'sniping') && turnId && !holdResults;
  const rail = RAIL[layout.mode === 'portrait' ? 'portrait' : 'desktop'];
  const spot = turnId ? posOf(turnId) : { x: CX, y: CY };
  const coneSrc = { x: CX, y: -160 };
  const coneAng = (Math.atan2(spot.y - coneSrc.y, spot.x - coneSrc.x) * 180) / Math.PI - 90;
  const coneLen = Math.hypot(spot.y - coneSrc.y, spot.x - coneSrc.x) + 70;
  const busted = me && me.stack === 0 && !(me.inHand && !me.folded && game.phase !== 'showdown');
  const resultText = useMemo(() => {
    const r = game.results;
    if (!r || game.phase !== 'showdown' || holdResults) return null;
    const name = (id) => game.players.find((p) => p.id === id)?.name || 'Someone';
    const pots = r.pots || [];
    let line;
    const samePots = pots.every((p) => p.winners.join() === pots[0]?.winners.join());
    if (r.uncontested || (samePots && r.winners.length === 1)) {
      const w = r.winners[0];
      const label = !r.uncontested && game.players.find((x) => x.id === w.playerId)?.best?.label;
      line = `${name(w.playerId)} wins ${formatChips(w.amount)}${label && !pots[0]?.allSniped ? ` with ${label}` : ''}`;
    } else if (!samePots) {
      const groups = [];
      pots.forEach((p, i) => {
        const key = p.winners.join();
        const g = groups.find((x) => x.key === key) || (groups.push({ key, ids: p.winners, main: false, sides: 0 }), groups[groups.length - 1]);
        if (i === 0) g.main = true;
        else g.sides++;
      });
      line = groups
        .map((g) => {
          const sides = g.sides === 1 ? 'side pot' : `${g.sides} side pots`;
          const what = g.main && g.sides ? `main + ${sides}` : g.main ? 'main pot' : sides;
          return `${g.ids.map(name).join(' & ')} ${g.ids.length > 1 ? 'split' : 'wins'} ${what}`;
        })
        .join(' · ');
    } else {
      line = `Pot split ${r.winners.length} ways`;
    }
    return { line, sub: pots.length && pots.every((p) => p.allSniped) ? 'Every hand sniped' : null };
  }, [game.results, game.phase, game.players, holdResults]);

  const portrait = layout.mode === 'portrait';
  const potGap = portrait ? 84 : 130;
  const potOrigins = useMemo(() => {
    const r = game.results;
    if (!r || r.uncontested || !r.pots?.length) return [];
    const n = r.pots.length;
    return r.pots.map((p, i) => ({ amount: p.amount, x: CX + (i - (n - 1) / 2) * potGap, y: CY - (portrait ? 150 : 108), delay: 1.2 + i * 1.1 }));
  }, [game.results, CX, CY, potGap, portrait]);
  const flights = useMemo(() => {
    const r = game.results;
    if (!r || holdResults) return [];
    if (r.uncontested || !r.pots?.length) return r.winners.map((w) => ({ id: w.playerId, amount: w.amount, from: { x: CX, y: CY - 108 }, delay: 0.2, k: w.playerId }));
    return r.pots.flatMap((p, i) => {
      const share = Math.floor(p.amount / p.winners.length);
      let rem = p.amount - share * p.winners.length;
      return p.winners.map((id) => ({ id, amount: share + (rem-- > 0 ? 1 : 0), from: potOrigins[i], delay: potOrigins[i].delay, k: `${i}-${id}` }));
    });
  }, [game.results, holdResults, potOrigins, CX, CY]);

  return (
    <div className={`table-screen mode-${layout.mode}`}>
      <header className="topbar">
        <div className="tb-logo">SNIPER <span>HOLD'EM</span></div>
        <button className="code-chip" onClick={copy} title="Copy invite link">
          <span className="muted">TABLE</span> {room.code} <span className="copy">{copied ? '✓ Copied' : '⧉ Invite'}</span>
        </button>
        <div className="tb-info">
          <span>Blinds {formatChips(room.settings.smallBlind)}/{formatChips(room.settings.bigBlind)}</span>
          {game.handNo > 0 && <span>Hand #{game.handNo}</span>}
          <span className={room.settings.sniping ? 'snipe-on' : 'muted'}>{room.settings.sniping ? '⌖ Sniping ON' : 'Classic'}</span>
        </div>
        <div className="tb-actions">
          <button className="tb-ledger" onClick={() => setShowLedger(true)} title="Ledger & snipe stats" aria-label="Ledger and stats">
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M4 20V10M10 20V4M16 20v-7M22 20H2" /></svg>
          </button>
          {isHost && <button onClick={() => { setDraft(room.settings); setShowSettings(true); }} title="Table settings">⚙</button>}
          <button onClick={() => { setMuted(!muted); setMutedState(!muted); }} title="Sound">{muted ? '🔇' : '🔊'}</button>
          <button onClick={actions.leave} title="Leave table">⏻</button>
        </div>
      </header>

      <div className={`stage-wrap ${lens ? 'scoped' : ''} ${holdResults ? 'drama' : ''}`}>
        <div className="stage-box" ref={boxRef} style={{ width: W * scale, height: H * scale, transformOrigin: `50% ${CY * scale}px` }}>
        <div className="stage" style={{ width: W, height: H, transform: `scale(${scale})` }}>
        <div className="stage-3d" ref={tiltRef}>
          <div className="table-shadow" />
          <div className="table-edge" />
          <div className="table-rail">
            <div className="table-felt">
              <div className="felt-logo">
                <svg viewBox="0 0 40 40"><circle cx="20" cy="20" r="14" fill="none" stroke="currentColor" strokeWidth="1.2" /><circle cx="20" cy="20" r="7" fill="none" stroke="currentColor" strokeWidth="0.8" /><path d="M20 2v12M20 26v12M2 20h12M26 20h12" stroke="currentColor" strokeWidth="1.2" /></svg>
                <div>SNIPER HOLD'EM</div>
              </div>
              <div className="felt-line" />
            </div>
          </div>

          <div
            className={`light-dim ${spotOn ? 'on' : ''}`}
            style={{ '--sx': `${spot.x - rail.x}px`, '--sy': `${spot.y - rail.y}px` }}
          />
          <motion.div
            className="light-cone"
            style={{ left: coneSrc.x, top: coneSrc.y }}
            initial={false}
            animate={{ rotate: coneAng, height: coneLen, opacity: spotOn ? 1 : 0 }}
            transition={{ type: 'spring', stiffness: 70, damping: 16, opacity: { duration: 0.4 } }}
          />

          <div className="board" style={{ left: CX, top: CY }}>
            {[0, 1, 2, 3, 4].map((i) => (
              <div className="card-slot" key={i}>
                <AnimatePresence>
                  {game.board[i] && (
                    <Card
                      key={`${game.handNo}-${game.board[i]}`}
                      code={game.board[i]}
                      size="md"
                      delay={dramaActive && drama.d[i] != null ? drama.d[i] : i < 3 ? i * 0.12 : 0}
                      slow={dramaActive && i === 4 && drama.d[4] != null}
                      from={{ x: -40, y: -160 }}
                      highlight={game.phase === 'showdown' && game.players.some((p) => !p.sniped && winners.has(p.id) && p.best?.cards?.includes(game.board[i]))}
                    />
                  )}
                </AnimatePresence>
              </div>
            ))}
          </div>

          <div className="pot" style={{ left: CX, top: CY - 108 }}>
            <AnimatePresence>
              {game.pot > 0 && game.phase !== 'showdown' && (
                <motion.div key={game.handNo} initial={{ scale: 0.5, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ opacity: 0 }}>
                  <ChipStack amount={game.pot} label={false} />
                </motion.div>
              )}
            </AnimatePresence>
            {game.potTotal > 0 && !(game.phase === 'showdown' && potOrigins.length > 1 && !holdResults) && (
              <div className="pot-label">
                {game.sidePots ? game.sidePots.map((a, i) => <span key={i}>{potName(i, game.sidePots.length)} <b>{formatChips(a)}</b></span>) : <>POT <b>{formatChips(game.potTotal)}</b></>}
              </div>
            )}
          </div>

          {ordered.map((p) => {
            const pos = posOf(p.id);
            const t = p.id === you ? 0.42 : pos.side === 'top' ? 0.36 : 0.38;
            const bx = lerp(pos.x, CX, t);
            const by = lerp(pos.y, CY, t);
            return (
              <AnimatePresence key={`bet-${p.id}`}>
                {p.bet > 0 && (
                  <motion.div
                    className="bet"
                    style={{ left: bx, top: by }}
                    initial={{ x: pos.x - bx, y: pos.y - by, opacity: 0, scale: 0.7, rotate: -40 }}
                    animate={{
                      x: [pos.x - bx, (pos.x - bx) * 0.45, 0, 0],
                      y: [pos.y - by, (pos.y - by) * 0.45 - 70, 0, -12, 0],
                      scale: [0.7, 1.3, 1, 1],
                      rotate: [-40, -10, 0],
                      opacity: [0, 1, 1],
                    }}
                    exit={{ x: CX - bx, y: CY - 108 - by, opacity: 0, scale: 0.8, transition: { duration: 0.45, ease: 'easeIn' } }}
                    transition={{
                      x: { duration: 0.42, times: [0, 0.45, 1, 1], ease: 'easeOut' },
                      y: { duration: 0.62, times: [0, 0.32, 0.68, 0.84, 1], ease: ['easeOut', 'easeIn', 'easeOut', 'easeIn'] },
                      scale: { duration: 0.42, times: [0, 0.4, 1, 1] },
                      rotate: { duration: 0.42 },
                      opacity: { duration: 0.15 },
                    }}
                  >
                    <ChipStack amount={p.bet} />
                  </motion.div>
                )}
              </AnimatePresence>
            );
          })}

          {game.phase === 'showdown' && !holdResults && potOrigins.length > 1 &&
            potOrigins.map((o, i) => (
              <motion.div
                key={`sp-${game.handNo}-${i}`}
                className="pot pot-split"
                style={{ left: o.x, top: o.y }}
                initial={{ opacity: 0, scale: 0.6 }}
                animate={{ opacity: [0, 1, 1, 0], scale: [0.6, 1, 1, 1] }}
                transition={{ duration: o.delay + 0.3, times: [0, 0.25 / (o.delay + 0.3), o.delay / (o.delay + 0.3), 1] }}
              >
                <ChipStack amount={o.amount} label={false} />
                <div className="pot-label">{potName(i, potOrigins.length)} <b>{formatChips(o.amount)}</b></div>
              </motion.div>
            ))}

          <AnimatePresence>
            {game.phase === 'showdown' &&
              flights.map(({ id, amount, from, delay, k: fk }) => {
                const pos = posOf(id);
                const dx = pos.x - from.x;
                const dy = pos.y - from.y;
                return [
                  ...[1, 2, 3, 4, 5, 6].map((k) => (
                    <motion.div
                      key={`spark-${game.handNo}-${fk}-${k}`}
                      className="sparkle"
                      style={{ left: from.x, top: from.y, width: 14 - k * 1.5, height: 14 - k * 1.5 }}
                      initial={{ x: 0, y: 0, opacity: 0 }}
                      animate={{ x: [0, dx * 0.5 + (k % 2 ? 14 : -14), dx], y: [0, dy * 0.5 - 40, dy], opacity: [0, 1, 0] }}
                      transition={{ duration: 1.1, delay: delay + k * 0.06, ease: 'easeInOut' }}
                    />
                  )),
                  <motion.div
                    key={`win-${game.handNo}-${fk}`}
                    className="bet"
                    style={{ left: from.x, top: from.y }}
                    initial={{ x: 0, y: 0, opacity: 1 }}
                    animate={{ x: [0, dx * 0.5, dx], y: [0, dy * 0.5 - 40, dy], scale: [1, 1.15, 0.9], opacity: [1, 1, 1, 0] }}
                    transition={{ duration: 1.1, delay, ease: 'easeInOut' }}
                  >
                    <ChipStack amount={amount} label={false} />
                  </motion.div>,
                ];
              })}
          </AnimatePresence>

          {ordered.map((p) => (
            <Seat
              key={p.id}
              p={p}
              isMe={p.id === you}
              pos={posOf(p.id)}
              side={posOf(p.id).side}
              phase={seatPhase}
              isTurn={game.toActId === p.id}
              isSnipeTurn={game.toSnipeId === p.id}
              turnFrac={turnId === p.id ? turnFrac : null}
              isDealer={game.dealerId === p.id && game.handNo > 0}
              winAmount={game.phase === 'showdown' ? winners.get(p.id) || 0 : 0}
              best={p.best}
              reaction={reactions[p.id]}
              connected={memberById.get(p.id)?.connected ?? true}
              isHost={room.hostId === p.id}
              center={{ x: CX, y: CY }}
            />
          ))}

          {(game.phase === 'sniping' || game.phase === 'showdown') && !holdResults &&
            game.players.filter((p) => p.snipe).map((p) => {
              const victim = game.phase === 'showdown' ? game.players.find((v) => v.sniped && v.best && snipeMatches(v.best, p.snipe)) : null;
              const missed = game.phase === 'showdown' && !victim;
              return (
                <motion.div
                  key={`laser-${game.handNo}-${p.id}`}
                  className="laser"
                  style={{ '--h': hueFor(p.id) }}
                  initial={{ opacity: 0 }}
                  animate={{ opacity: missed ? 0 : victim ? [1, 1, 0] : 1 }}
                  transition={victim ? { duration: 3.2, times: [0, 0.8, 1] } : { duration: 0.5 }}
                >
                  <LaserDot
                    id={p.id}
                    W={W}
                    H={H}
                    from={posOf(p.id)}
                    center={{ x: CX, y: CY }}
                    spread={{ x: layout.rx * 0.5, y: layout.ry * 0.28 }}
                    target={victim ? cardSpot(posOf(victim.id)) : null}
                  />
                </motion.div>
              );
            })}

          {allInHand &&
            [...winners.keys()].map((id) => <Confetti key={`cf-${game.handNo}-${id}`} x={posOf(id).x} y={posOf(id).y} seed={game.handNo + hueFor(id)} />)}

          <AnimatePresence>
            {game.phase === 'sniping' && !holdResults && (
              <motion.div className="phase-banner" initial={{ opacity: 0, scale: 1.6 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} style={{ left: CX, top: CY + 92 }}>
                <span className="pb-scope">⌖</span> SNIPE PHASE
                <small>{game.players.find((p) => p.id === game.toSnipeId)?.name} is aiming…</small>
              </motion.div>
            )}
          </AnimatePresence>

          <AnimatePresence>
            {resultText && (
              <motion.div className="result-banner" key={game.handNo} initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ delay: game.results?.uncontested ? 0 : 0.8 }} style={{ left: CX, top: CY + 96 }}>
                {resultText.sub && <div className="rb-sub">{resultText.sub}</div>}
                <div>{resultText.line}</div>
              </motion.div>
            )}
          </AnimatePresence>

          <AnimatePresence>
            {announce && (
              <motion.div key={announce.key} className={`announce ${announce.hit ? 'hit' : ''} ${announce.pass ? 'pass' : ''}`} style={{ left: CX, top: CY - 10 }} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0.4 } }}>
                {!announce.pass && (
                  <motion.svg className="announce-scope" viewBox="0 0 100 100" initial={{ scale: 2.4, rotate: -90, opacity: 0 }} animate={{ scale: 1, rotate: 0, opacity: 1 }} transition={{ duration: 0.45, ease: 'easeOut' }}>
                    <circle cx="50" cy="50" r="40" fill="none" stroke="currentColor" strokeWidth="2.5" />
                    <circle cx="50" cy="50" r="22" fill="none" stroke="currentColor" strokeWidth="1.5" />
                    <path d="M50 2v30M50 68v30M2 50h30M68 50h30" stroke="currentColor" strokeWidth="2.5" />
                    <circle cx="50" cy="50" r="3" fill="currentColor" />
                  </motion.svg>
                )}
                <motion.div className="announce-text" initial={{ y: 20, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: announce.pass ? 0 : 0.35 }}>
                  <small>{announce.name}</small>
                  {announce.pass ? 'holds fire' : announce.label}
                </motion.div>
                {!announce.pass && <motion.div className="muzzle" initial={{ opacity: 0.9, scale: 0.2 }} animate={{ opacity: 0, scale: 3 }} transition={{ delay: 0.35, duration: 0.5 }} />}
              </motion.div>
            )}
          </AnimatePresence>

          {!room.started && (
            <motion.div className="waiting-panel" style={{ left: CX, top: CY }} initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }}>
              <div className="wp-title">Waiting for players</div>
              <div className="wp-code">{room.code}</div>
              <button className="big-btn ghost" onClick={copy}>{copied ? '✓ Link copied' : 'Copy invite link'}</button>
              <div className="wp-count">{game.players.length} / 9 seated</div>
              {isHost ? (
                <button className="big-btn" disabled={game.players.length < 2} onClick={actions.start}>
                  {game.players.length < 2 ? 'Need 2+ players' : 'Deal me in'}
                </button>
              ) : (
                <div className="muted">The host will start the game</div>
              )}
            </motion.div>
          )}
        </div>
        </div>
      </div>
      </div>

      <KillFeed feed={feed} nameOf={nameOf} />

      <AnimatePresence>
        {lens && (
          <motion.div className="scope-view" key="scope" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.35 }}>
            <div className="scope-lens" style={{ left: lens.x, top: lens.y }}>
              <svg viewBox="-100 -100 200 200" className="scope-reticle">
                <circle r="99" fill="none" stroke="#000" strokeWidth="3" />
                <path d="M-100 0H-14M14 0H100M0 -100V-14M0 14V100" stroke="#ff3b4e" strokeWidth="1.2" />
                <path d="M-100 0H-60M60 0H100M0 -100V-60M0 60V100" stroke="#111" strokeWidth="4" />
                {[-48, -36, -24, 24, 36, 48].map((v) => (
                  <g key={v}><path d={`M${v} -3V3`} stroke="#ff3b4e" strokeWidth="1" /><path d={`M-3 ${v}H3`} stroke="#ff3b4e" strokeWidth="1" /></g>
                ))}
                <circle r="2.2" fill="#ff3b4e" />
                <circle r="30" fill="none" stroke="#ff3b4e" strokeOpacity="0.35" strokeWidth="0.8" />
              </svg>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {holdResults && <motion.div key="drama" className="drama-vignette" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} />}
      </AnimatePresence>

      <div className="bottom-left">
        {me && room.started && (
          <>
            {busted && room.settings.allowRebuy && (
              <button className="pill gold" onClick={actions.rebuy}>Rebuy {formatChips(room.settings.startingStack)}</button>
            )}
            {busted && !room.settings.allowRebuy && <span className="pill">Busted. Spectating</span>}
            {!busted && (
              <button className="pill" onClick={() => actions.sit(!me.sittingOut)}>{me.sittingOut ? 'Sit back in' : 'Sit out next hand'}</button>
            )}
          </>
        )}
        {me?.myBest && game.phase !== 'showdown' && !me.folded && !holdResults && <span className="pill hand-pill">{me.myBest}</span>}
      </div>

      <AnimatePresence>
        {game.legal && !myTurnToSnipe && (
          <ActionBar
            key={`${game.handNo}-${game.street}`}
            legal={game.legal}
            potTotal={game.potTotal}
            currentBet={game.currentBet}
            bigBlind={room.settings.bigBlind}
            onAct={actions.act}
          />
        )}
      </AnimatePresence>
      <AnimatePresence>
        {myTurnToSnipe && me && <SnipePanel key={`snipe-${game.handNo}`} board={game.board} hole={me.hole} snipes={snipesSoFar} onSnipe={actions.snipe} />}
      </AnimatePresence>

      <Chat chat={room.chat} onSend={actions.chat} onReact={actions.react} open={chatOpen} setOpen={setChatOpen} unread={unread} />

      <AnimatePresence>
        {showLedger && (
          <Ledger
            key="ledger"
            version={`${room.hands}:${room.members.map((m) => `${m.id}${m.rebuys}`).join()}`}
            you={you}
            code={room.code}
            onClose={() => setShowLedger(false)}
          />
        )}
      </AnimatePresence>
      <AnimatePresence>
        {showSettings && (
          <motion.div className="modal-bg" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setShowSettings(false)}>
            <motion.div className="modal" initial={{ scale: 0.9, y: 20 }} animate={{ scale: 1, y: 0 }} exit={{ scale: 0.9, y: 20 }} onClick={(e) => e.stopPropagation()}>
              <h3>Table settings</h3>
              {room.started && <p className="muted small">Changes apply from the next hand. Starting chips only affect rebuys.</p>}
              <SettingsForm value={draft} onChange={setDraft} />
              <div className="modal-players">
                {room.members.filter((m) => m.id !== you).map((m) => (
                  <div key={m.id} className="mp-row">
                    <span>{m.name}</span>
                    <button className="pill danger" onClick={() => actions.kick(m.id)}>Remove</button>
                  </div>
                ))}
              </div>
              <div className="modal-actions">
                <button className="pill" onClick={() => setShowSettings(false)}>Cancel</button>
                <button className="pill gold" onClick={async () => { await actions.settings(draft); setShowSettings(false); }}>Save</button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
