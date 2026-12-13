import { Fragment, useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { emit } from '../socket.js';
import { CATEGORIES, parseCard } from '../../../shared/poker.js';
import { formatChips } from './Chips.jsx';

const SUIT = { s: '♠', h: '♥', d: '♦', c: '♣' };
const LABEL = { 10: '10', 11: 'J', 12: 'Q', 13: 'K', 14: 'A' };

function MiniBoard({ cards }) {
  if (!cards.length) return null;
  return (
    <span className="mini-board">
      {cards.map((code) => {
        const c = parseCard(code);
        return (
          <span key={code} className={`mini-card ${c.s === 'h' || c.s === 'd' ? 'red' : ''}`}>
            {LABEL[c.r] || c.r}{SUIT[c.s]}
          </span>
        );
      })}
    </span>
  );
}

function maxBy(list, fn, min = 1) {
  let best = null;
  for (const x of list) if (fn(x) >= min && (!best || fn(x) > fn(best))) best = x;
  return best;
}

function Net({ n }) {
  return <span className={n > 0 ? 'pos' : n < 0 ? 'neg' : ''}>{n > 0 ? '+' : n < 0 ? '−' : ''}{formatChips(Math.abs(n))}</span>;
}

function fmtTime(ts) {
  return new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export function ledgerCsv(stats) {
  const rows = [['Player', 'Buy-in', 'Buy-out', 'Stack', 'Net', 'Hands', 'Won', 'Shots', 'Kills', 'Times sniped']];
  for (const p of [...stats.players].sort((a, b) => b.net - a.net)) {
    rows.push([p.name, p.bought, p.buyOut, p.stack, p.net, p.hands, p.won, p.shots, p.kills, p.deaths]);
  }
  return rows.map((r) => r.map((v) => (/[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : v)).join(',')).join('\n');
}

function LedgerTab({ stats, you }) {
  const [open, setOpen] = useState(null);
  const rows = [...stats.players].sort((a, b) => b.net - a.net);
  const sum = (k) => rows.reduce((s, p) => s + p[k], 0);
  return (
    <table className="lg-table lg-ledger">
      <thead>
        <tr><th>Player</th><th>Buy-in</th><th>Buy-out</th><th>Stack</th><th>Net</th></tr>
      </thead>
      <tbody>
        {rows.map((p) => (
          <Fragment key={p.id}>
            <tr className={`lg-row ${p.left ? 'lg-left' : ''}`}>
              <td>
                <div className="lg-player">
                  <span className="lg-name">{p.name}</span>
                  {p.id === you && <span className="lg-tag">you</span>}
                  {p.left && <span className="lg-tag dim">left</span>}
                  <button className="lg-details" onClick={() => setOpen(open === p.id ? null : p.id)}>{open === p.id ? 'Hide' : 'Details'}</button>
                </div>
              </td>
              <td className="num">{formatChips(p.bought)}</td>
              <td className="num">{formatChips(p.buyOut)}</td>
              <td className="num">{formatChips(p.stack)}</td>
              <td className="num"><Net n={p.net} /></td>
            </tr>
            {open === p.id && (
              <tr className="lg-detail-row">
                <td colSpan={5}>
                  <div className="lg-detail">
                    <div className="lg-detail-stats">
                      <span><b>{p.hands}</b> hands</span>
                      <span><b>{p.won}</b> pots won</span>
                      <span>biggest pot <b>{formatChips(p.biggest)}</b></span>
                      <span><b>{p.kills}</b> kills</span>
                      <span>sniped <b>{p.deaths}×</b></span>
                    </div>
                    {p.events.map((e, i) => (
                      <div key={i} className={`lg-event ${e.type}`}>
                        <span className="lg-event-t">{fmtTime(e.ts)}</span>
                        <span>{e.type === 'buy-in' ? 'Bought in' : e.type === 'rebuy' ? 'Rebought' : 'Cashed out'}</span>
                        <span className="num">{e.type === 'cash-out' ? '' : '+'}{formatChips(e.amount)}</span>
                      </div>
                    ))}
                  </div>
                </td>
              </tr>
            )}
          </Fragment>
        ))}
      </tbody>
      <tfoot>
        <tr>
          <td>Table total</td>
          <td className="num">{formatChips(sum('bought'))}</td>
          <td className="num">{formatChips(sum('buyOut'))}</td>
          <td className="num">{formatChips(sum('stack'))}</td>
          <td className="num"><Net n={sum('net')} /></td>
        </tr>
      </tfoot>
    </table>
  );
}

function SnipesTab({ stats, you }) {
  const byId = useMemo(() => Object.fromEntries(stats.players.map((p) => [p.id, p])), [stats]);
  const name = (id) => byId[id]?.name || 'Player';
  const ps = stats.players;
  const shots = ps.reduce((s, p) => s + p.shots, 0);
  if (!shots) return <div className="lg-empty">No snipes fired yet. Stats show up after the first showdown with a shot.</div>;

  const top = maxBy(ps, (p) => p.kills);
  const sharp = maxBy(ps.filter((p) => p.shots >= 3), (p) => p.hits / p.shots, 0.0001);
  const wanted = maxBy(ps, (p) => p.deaths);
  const thief = maxBy(ps, (p) => p.denied);
  const rivalry = maxBy(stats.kills, (k) => k.n);
  const cats = CATEGORIES.slice().reverse().map((c) => ({ ...c, kills: stats.catKills[c.id] || 0, calls: stats.catShots[c.id] || 0 }));
  const hotHand = maxBy(cats, (c) => c.kills);
  const maxCat = Math.max(1, ...cats.map((c) => Math.max(c.kills, c.calls)));
  const kills = [...stats.kills].sort((a, b) => b.n - a.n);
  const maxKill = Math.max(1, ...kills.map((k) => k.n));

  const awards = [
    top && { t: 'Top sniper', v: top.name, d: `${top.kills} kill${top.kills === 1 ? '' : 's'}` },
    sharp && { t: 'Sharpshooter', v: sharp.name, d: `${Math.round((sharp.hits / sharp.shots) * 100)}% of ${sharp.shots} shots hit` },
    wanted && { t: 'Most wanted', v: wanted.name, d: `sniped ${wanted.deaths}×` },
    thief && { t: 'Pot thief', v: thief.name, d: `killed the winning hand ${thief.denied}×` },
    rivalry && { t: 'Rivalry', v: `${name(rivalry.from)} ⌖ ${name(rivalry.to)}`, d: `${rivalry.n} kill${rivalry.n === 1 ? '' : 's'}` },
    hotHand && { t: 'Most sniped hand', v: hotHand.name, d: `killed ${hotHand.kills}×` },
  ].filter(Boolean);

  return (
    <div className="lg-snipes">
      <div className="lg-awards">
        {awards.map((a) => (
          <div key={a.t} className="lg-award">
            <div className="lg-award-t">{a.t}</div>
            <div className="lg-award-v">{a.v}</div>
            <div className="lg-award-d">{a.d}</div>
          </div>
        ))}
      </div>

      <h4>Shooters</h4>
      <table className="lg-table">
        <thead>
          <tr><th>Player</th><th>Shots</th><th>Kills</th><th>Hit %</th><th>Sniped</th></tr>
        </thead>
        <tbody>
          {[...ps].sort((a, b) => b.kills - a.kills || b.shots - a.shots).map((p) => (
            <tr key={p.id}>
              <td><span className="lg-name">{p.name}</span>{p.id === you && <span className="lg-tag">you</span>}</td>
              <td className="num">{p.shots}</td>
              <td className="num">{p.kills}{p.selfHits ? <span className="lg-self" title="Sniped their own hand"> +{p.selfHits} self</span> : null}</td>
              <td className="num">{p.shots ? `${Math.round((p.hits / p.shots) * 100)}%` : '–'}</td>
              <td className="num">{p.deaths}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <h4>Who sniped who</h4>
      {kills.length ? (
        <div className="lg-bars">
          {kills.map((k) => (
            <div key={`${k.from}>${k.to}`} className="lg-bar-row">
              <span className="lg-bar-label">{name(k.from)} <b className="scope">⌖</b> {name(k.to)}</span>
              <span className="lg-bar"><i style={{ width: `${(k.n / maxKill) * 100}%` }} /></span>
              <span className="num">{k.n}</span>
            </div>
          ))}
        </div>
      ) : <div className="lg-empty small">No kills yet. Every shot so far has missed.</div>}

      <h4>Hands sniped</h4>
      <div className="lg-bars">
        {cats.filter((c) => c.kills || c.calls).map((c) => (
          <div key={c.id} className="lg-bar-row">
            <span className="lg-bar-label">{c.name}</span>
            <span className="lg-bar dual">
              <i className="calls" style={{ width: `${(c.calls / maxCat) * 100}%` }} />
              <i style={{ width: `${(c.kills / maxCat) * 100}%` }} />
            </span>
            <span className="num">{c.kills}<small>/{c.calls}</small></span>
          </div>
        ))}
        <div className="lg-legend"><span><i /> killed</span><span><i className="calls" /> called</span></div>
      </div>
    </div>
  );
}

function LogTab({ stats }) {
  if (!stats.log.length) return <div className="lg-empty">No hands played yet.</div>;
  return (
    <div className="lg-log">
      {stats.log.map((h) => (
        <div key={h.handNo} className="lg-hand">
          <div className="lg-hand-head">
            <span className="lg-hand-no">#{h.handNo}</span>
            <span className="lg-hand-win">
              {h.winners.map((w, i) => (
                <span key={w.id}>
                  {i > 0 && ', '}<b>{w.name}</b> {h.uncontested ? 'took' : 'won'} {formatChips(w.amount)}
                  {w.label ? <> with {w.label}</> : h.uncontested ? ' (everyone folded)' : ''}
                </span>
              ))}
            </span>
            <MiniBoard cards={h.board} />
          </div>
          {h.snipes.length > 0 && (
            <div className="lg-shots">
              {h.snipes.map((s) => (
                <div key={s.id} className={`lg-shot ${s.label ? (s.hits.length ? 'hit' : 'miss') : 'pass'}`}>
                  {s.label ? (
                    <>
                      <b className="scope">⌖</b> {s.name} called <b>{s.label}</b>
                      {s.hits.length ? <span className="lg-shot-res"> · hit {s.hits.map((n) => (n === s.name ? 'themselves' : n)).join(', ')}</span> : <span className="lg-shot-res"> · missed</span>}
                    </>
                  ) : <>{s.name} passed</>}
                </div>
              ))}
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

function download(stats, code) {
  const blob = new Blob([ledgerCsv(stats)], { type: 'text/csv' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `sniper-holdem-${code}-ledger.csv`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

export function Ledger({ version, you, code, onClose }) {
  const [tab, setTab] = useState('ledger');
  const [stats, setStats] = useState(null);
  useEffect(() => {
    let live = true;
    emit('stats', {}).then((r) => live && r.stats && setStats(r.stats));
    return () => { live = false; };
  }, [version]);

  return (
    <motion.div className="modal-bg" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose}>
      <motion.div className="modal ledger-modal" initial={{ scale: 0.92, y: 20 }} animate={{ scale: 1, y: 0 }} exit={{ scale: 0.92, y: 20 }} onClick={(e) => e.stopPropagation()}>
        <div className="lg-head">
          <h3>Room ledger</h3>
          {stats && <span className="muted small">{stats.hands} hand{stats.hands === 1 ? '' : 's'} played</span>}
          <button className="lg-close" onClick={onClose} aria-label="Close">✕</button>
        </div>
        <div className="tabs tabs-3">
          {[['ledger', 'Ledger'], ['snipes', 'Snipe stats'], ['log', 'Hand log']].map(([k, l]) => (
            <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{l}</button>
          ))}
        </div>
        <div className="lg-body">
          {!stats ? <div className="lg-empty">Loading…</div>
            : tab === 'ledger' ? <LedgerTab stats={stats} you={you} />
            : tab === 'snipes' ? <SnipesTab stats={stats} you={you} />
            : <LogTab stats={stats} />}
        </div>
        <div className="lg-foot">
          <button className="pill gold" disabled={!stats} onClick={() => download(stats, code)}>Download CSV</button>
          <span className="muted small">Play money only. Net = buy-out + stack − buy-in.</span>
        </div>
      </motion.div>
    </motion.div>
  );
}
