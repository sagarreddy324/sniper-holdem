import { useState } from 'react';
import { motion } from 'framer-motion';
import { SettingsForm } from './SettingsForm.jsx';
import { Card } from './Card.jsx';
import { AvatarPicker, defaultAvatar } from './Avatar.jsx';
import { getPlayerId } from '../socket.js';

const DEFAULTS = { startingStack: 1000, smallBlind: 5, bigBlind: 10, turnTime: 30, sniping: true, allowRebuy: true };
const HERO = ['As', 'Kh', 'Qd', 'Jc', 'Ts'];

export function Lobby({ initialCode, onCreate, onJoin, error, connected }) {
  const [name, setName] = useState(localStorage.getItem('sh_name') || '');
  const [code, setCode] = useState(initialCode || '');
  const [tab, setTab] = useState(initialCode ? 'join' : 'create');
  const [settings, setSettings] = useState(() => {
    try {
      return { ...DEFAULTS, ...JSON.parse(localStorage.getItem('sh_settings') || '{}') };
    } catch {
      return DEFAULTS;
    }
  });
  const [avatar, setAvatar] = useState(() => {
    const raw = localStorage.getItem('sh_avatar');
    if (raw === 'photo' && localStorage.getItem('sh_photo')) return 'photo';
    const v = Number(raw);
    return raw !== null && Number.isInteger(v) ? v : defaultAvatar(getPlayerId());
  });
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    if (!name.trim()) return;
    localStorage.setItem('sh_name', name.trim());
    localStorage.setItem('sh_avatar', String(avatar));
    setBusy(true);
    if (tab === 'create') {
      localStorage.setItem('sh_settings', JSON.stringify(settings));
      await onCreate(name.trim(), settings);
    } else {
      await onJoin(code.trim().toUpperCase(), name.trim());
    }
    setBusy(false);
  };

  return (
    <div className="lobby">
      <div className="lobby-bg">
        {Array.from({ length: 14 }).map((_, i) => (
          <div key={i} className="float-card" style={{ '--i': i, left: `${(i * 37) % 100}%`, animationDelay: `${-i * 1.7}s` }} />
        ))}
      </div>
      <motion.div className="lobby-inner" initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6 }}>
        <div className="hero-cards">
          {HERO.map((c, i) => (
            <div key={c} className="hero-card" style={{ '--r': `${(i - 2) * 9}deg`, '--y': `${Math.abs(i - 2) * 10}px` }}>
              <Card code={c} size="md" delay={0.15 * i} from={{ x: 0, y: -200 }} />
            </div>
          ))}
          <motion.div className="hero-scope" initial={{ scale: 3, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ delay: 1.1, type: 'spring', stiffness: 120 }}>
            <svg viewBox="0 0 40 40"><circle cx="20" cy="20" r="14" fill="none" stroke="currentColor" strokeWidth="1.6" /><circle cx="20" cy="20" r="7" fill="none" stroke="currentColor" strokeWidth="1" /><path d="M20 1v13M20 26v13M1 20h13M26 20h13" stroke="currentColor" strokeWidth="1.6" /><circle cx="20" cy="20" r="1.5" fill="currentColor" /></svg>
          </motion.div>
        </div>
        <h1 className="logo">SNIPER <span>HOLD'EM</span></h1>
        <p className="tagline">Texas Hold'em with one deadly twist: at showdown, call out a hand. Whoever holds it drops to last.</p>

        <form className="lobby-card" onSubmit={submit}>
          <div className="tabs">
            <button type="button" className={tab === 'create' ? 'on' : ''} onClick={() => setTab('create')}>Create table</button>
            <button type="button" className={tab === 'join' ? 'on' : ''} onClick={() => setTab('join')}>Join table</button>
          </div>
          <label className="field">
            Your name
            <input autoFocus value={name} onChange={(e) => setName(e.target.value)} maxLength={16} placeholder="e.g. Maverick" />
          </label>
          <div className="field">
            Your avatar
            <AvatarPicker value={avatar} onChange={setAvatar} />
          </div>
          {tab === 'join' ? (
            <label className="field">
              Table code
              <input className="code-input" value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} maxLength={5} placeholder="ABCDE" />
            </label>
          ) : (
            <SettingsForm value={settings} onChange={setSettings} />
          )}
          {error && <div className="form-error">{error}</div>}
          <button className="big-btn" disabled={busy || !name.trim() || (tab === 'join' && code.trim().length < 5) || !connected}>
            {!connected ? 'Connecting…' : tab === 'create' ? 'Create table' : 'Join table'}
          </button>
        </form>

        <div className="how">
          <div><b>1</b> Create a table and share the link</div>
          <div><b>2</b> Play normal no-limit hold'em</div>
          <div><b>3</b> At showdown, snipe a hand before the cards flip</div>
        </div>
        <div className="foot">Free forever · No sign-up · Play money only</div>
      </motion.div>
    </div>
  );
}
