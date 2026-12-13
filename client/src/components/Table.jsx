import { useEffect, useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Seat } from './Seat.jsx';
import { Card } from './Card.jsx';
import { ChipStack, formatChips } from './Chips.jsx';
import { ActionBar } from './ActionBar.jsx';
import { SnipePanel } from './SnipePanel.jsx';
import { SettingsForm } from './SettingsForm.jsx';
import { Chat } from './Chat.jsx';
import { Ledger } from './Ledger.jsx';
import { isMuted, setMuted } from '../sound.js';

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

export function Table({ state, offset, reactions, announce, actions, chatOpen, setChatOpen, unread }) {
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
  const winners = new Map((game.results?.winners || []).map((w) => [w.playerId, w.amount]));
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
  const myTurnToSnipe = game.phase === 'sniping' && game.toSnipeId === you;
  const busted = me && me.stack === 0 && !(me.inHand && !me.folded && game.phase !== 'showdown');
  const resultText = useMemo(() => {
    const r = game.results;
    if (!r || game.phase !== 'showdown') return null;
    const name = (id) => game.players.find((p) => p.id === id)?.name || 'Someone';
    const ws = r.winners.map((w) => {
      const p = game.players.find((x) => x.id === w.playerId);
      return `${name(w.playerId)} wins ${formatChips(w.amount)}${p?.best && !r.uncontested ? ` with ${p.best.label}` : ''}`;
    });
    const allSniped = r.pots?.some((p) => p.allSniped);
    return { lines: ws, allSniped, snipedCount: r.sniped.length };
  }, [game.results, game.phase, game.players]);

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

      <div className="stage-wrap">
        <div className="stage-box" style={{ width: W * scale, height: H * scale }}>
        <div className="stage" style={{ width: W, height: H, transform: `scale(${scale})` }}>
          <div className="table-shadow" />
          <div className="table-rail">
            <div className="table-felt">
              <div className="felt-logo">
                <svg viewBox="0 0 40 40"><circle cx="20" cy="20" r="14" fill="none" stroke="currentColor" strokeWidth="1.2" /><circle cx="20" cy="20" r="7" fill="none" stroke="currentColor" strokeWidth="0.8" /><path d="M20 2v12M20 26v12M2 20h12M26 20h12" stroke="currentColor" strokeWidth="1.2" /></svg>
                <div>SNIPER HOLD'EM</div>
              </div>
              <div className="felt-line" />
            </div>
          </div>

          <div className="board" style={{ left: CX, top: CY }}>
            {[0, 1, 2, 3, 4].map((i) => (
              <div className="card-slot" key={i}>
                <AnimatePresence>
                  {game.board[i] && (
                    <Card
                      key={`${game.handNo}-${game.board[i]}`}
                      code={game.board[i]}
                      size="md"
                      delay={i < 3 ? i * 0.12 : 0}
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
            {game.potTotal > 0 && <div className="pot-label">POT <b>{formatChips(game.potTotal)}</b></div>}
          </div>

          {ordered.map((p) => {
            const pos = posOf(p.id);
            const t = p.id === you ? 0.42 : pos.side === 'top' ? 0.52 : 0.38;
            const bx = lerp(pos.x, CX, t);
            const by = lerp(pos.y, CY, t);
            return (
              <AnimatePresence key={`bet-${p.id}`}>
                {p.bet > 0 && (
                  <motion.div
                    className="bet"
                    style={{ left: bx, top: by }}
                    initial={{ x: pos.x - bx, y: pos.y - by, opacity: 0 }}
                    animate={{ x: 0, y: 0, opacity: 1 }}
                    exit={{ x: CX - bx, y: CY - 108 - by, opacity: 0, transition: { duration: 0.45, ease: 'easeIn' } }}
                    transition={{ type: 'spring', stiffness: 300, damping: 26 }}
                  >
                    <ChipStack amount={p.bet} />
                  </motion.div>
                )}
              </AnimatePresence>
            );
          })}

          <AnimatePresence>
            {game.phase === 'showdown' &&
              [...winners.entries()].map(([id, amount]) => {
                const pos = posOf(id);
                return (
                  <motion.div
                    key={`win-${game.handNo}-${id}`}
                    className="bet"
                    style={{ left: CX, top: CY - 108 }}
                    initial={{ x: 0, y: 0, opacity: 1 }}
                    animate={{ x: pos.x - CX, y: pos.y - (CY - 108), opacity: [1, 1, 0] }}
                    transition={{ duration: 1.1, delay: game.results?.uncontested ? 0.2 : 1.2, ease: 'easeInOut' }}
                  >
                    <ChipStack amount={amount} label={false} />
                  </motion.div>
                );
              })}
          </AnimatePresence>

          {ordered.map((p) => (
            <Seat
              key={p.id}
              p={p}
              isMe={p.id === you}
              pos={posOf(p.id)}
              side={posOf(p.id).side}
              phase={game.phase}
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

          <AnimatePresence>
            {game.phase === 'sniping' && (
              <motion.div className="phase-banner" initial={{ opacity: 0, scale: 1.6 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} style={{ left: CX, top: CY + 92 }}>
                <span className="pb-scope">⌖</span> SNIPE PHASE
                <small>{game.players.find((p) => p.id === game.toSnipeId)?.name} is aiming…</small>
              </motion.div>
            )}
          </AnimatePresence>

          <AnimatePresence>
            {resultText && (
              <motion.div className="result-banner" key={game.handNo} initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ delay: game.results?.uncontested ? 0 : 0.8 }} style={{ left: CX, top: CY + 96 }}>
                {resultText.allSniped && <div className="rb-sub">Every hand was sniped. Pot split!</div>}
                {resultText.lines.map((l) => <div key={l}>{l}</div>)}
                {resultText.snipedCount > 0 && !resultText.allSniped && <div className="rb-sub">{resultText.snipedCount} hand{resultText.snipedCount > 1 ? 's' : ''} sniped</div>}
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
        {me?.myBest && game.phase !== 'showdown' && !me.folded && <span className="pill hand-pill">{me.myBest}</span>}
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
