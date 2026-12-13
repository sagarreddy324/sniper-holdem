import { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { socket, emit, getPlayerId } from './socket.js';
import { play, buzz } from './sound.js';
import { Lobby } from './components/Lobby.jsx';
import { Table, planDrama } from './components/Table.jsx';

const playerId = getPlayerId();

function myAvatar() {
  const v = localStorage.getItem('sh_avatar');
  if (v === 'photo') return { avatar: 'photo', photo: localStorage.getItem('sh_photo') };
  return { avatar: v === null ? undefined : Number(v) };
}

function codeFromUrl() {
  const q = new URLSearchParams(window.location.search).get('room');
  return q ? q.toUpperCase() : '';
}

export default function App() {
  const [connected, setConnected] = useState(socket.connected);
  const [state, setState] = useState(null);
  const [offset, setOffset] = useState(0);
  const [error, setError] = useState('');
  const [toast, setToast] = useState(null);
  const [reactions, setReactions] = useState({});
  const [announce, setAnnounce] = useState(null);
  const [drama, setDrama] = useState(null);
  const [chatOpen, setChatOpen] = useState(false);
  const [unread, setUnread] = useState(0);
  const roomCode = useRef(codeFromUrl());
  const inRoom = useRef(false);
  const stateRef = useRef(null);
  const lastTurn = useRef(null);
  const chatLen = useRef(0);
  const dramaRef = useRef(null);

  const showToast = useCallback((text) => {
    setToast({ text, key: Date.now() });
    setTimeout(() => setToast(null), 2600);
  }, []);

  const join = useCallback(async (code, name) => {
    setError('');
    const res = await emit('join', { code, playerId, name, ...myAvatar() });
    if (res.error) {
      setError(res.error);
      if (res.error === 'Room not found') {
        roomCode.current = '';
        inRoom.current = false;
        window.history.replaceState(null, '', '/');
      }
      return false;
    }
    roomCode.current = res.code;
    inRoom.current = true;
    window.history.replaceState(null, '', `/?room=${res.code}`);
    return true;
  }, []);

  const create = useCallback(async (name, settings) => {
    setError('');
    const res = await emit('create', { playerId, name, settings, ...myAvatar() });
    if (res.error) return setError(res.error);
    roomCode.current = res.code;
    inRoom.current = true;
    window.history.replaceState(null, '', `/?room=${res.code}`);
  }, []);

  useEffect(() => {
    const onConnect = () => {
      setConnected(true);
      const name = localStorage.getItem('sh_name');
      if (roomCode.current && name && (inRoom.current || codeFromUrl())) join(roomCode.current, name);
    };
    const onDisconnect = () => setConnected(false);
    const onState = (s) => {
      setOffset(s.now - Date.now());
      stateRef.current = s;
      setState(s);
      const myTurn = (s.game.toActId === s.you || s.game.toSnipeId === s.you) ? `${s.game.handNo}-${s.game.phase}-${s.game.street}-${s.game.turnStarted}` : null;
      if (myTurn && myTurn !== lastTurn.current) {
        play('turn');
        buzz(40);
      }
      lastTurn.current = myTurn;
      const len = s.room.chat.length;
      if (len > chatLen.current && chatLen.current > 0) setUnread((u) => u + (len - chatLen.current));
      chatLen.current = len;
    };
    const nameOf = (id) => stateRef.current?.game.players.find((p) => p.id === id)?.name || 'Someone';
    const onEvent = (ev) => {
      switch (ev.type) {
        case 'handStart':
          [0, 1, 2, 3].forEach((i) => setTimeout(() => play('deal'), i * 110));
          break;
        case 'action': {
          const t = ev.action?.type;
          if (t === 'fold') play('fold');
          else if (t === 'check') play('check');
          else play('chip');
          break;
        }
        case 'street':
          play('card');
          setTimeout(() => play('card'), 120);
          break;
        case 'runout':
          dramaRef.current = { key: Date.now(), hand: stateRef.current?.game.handNo, ...planDrama(ev.from ?? stateRef.current?.game.board.length ?? 0) };
          setDrama(dramaRef.current);
          break;
        case 'snipePhase':
          play('snipePhase');
          break;
        case 'snipe':
          if (ev.snipe) {
            play('shot');
            buzz(25);
            setAnnounce({ key: Date.now(), name: `${nameOf(ev.playerId)} snipes`, label: ev.label });
          } else {
            play('pass');
            setAnnounce({ key: Date.now(), name: nameOf(ev.playerId), pass: true });
          }
          setTimeout(() => setAnnounce((a) => (a && Date.now() - a.key >= 1900 ? null : a)), 2000);
          break;
        case 'handEnd': {
          const r = ev.results;
          setTimeout(() => setAnnounce(null), 1200);
          const me = stateRef.current?.you;
          const wait = stateRef.current?.game.handNo === dramaRef.current?.hand ? dramaRef.current.len : 0;
          if (r.sniped?.length) setTimeout(() => play('shatter'), wait + 350);
          if (r.sniped?.includes(me)) setTimeout(() => { play('sniped'); buzz([90, 60, 180]); }, wait + 500);
          if (r.winners?.some((w) => w.playerId === me)) setTimeout(() => { play('win'); buzz([30, 40, 30]); }, wait + (r.uncontested ? 200 : 1200));
          break;
        }
        default:
      }
    };
    const onReact = ({ playerId: pid, emoji }) => {
      const key = Date.now() + Math.random();
      setReactions((r) => ({ ...r, [pid]: { emoji, key } }));
      setTimeout(() => setReactions((r) => (r[pid]?.key === key ? { ...r, [pid]: null } : r)), 1800);
    };
    const onKicked = () => {
      inRoom.current = false;
      roomCode.current = '';
      setState(null);
      window.history.replaceState(null, '', '/');
      setError('You were removed from the table');
    };
    socket.on('connect', onConnect);
    socket.on('disconnect', onDisconnect);
    socket.on('state', onState);
    socket.on('event', onEvent);
    socket.on('react', onReact);
    socket.on('kicked', onKicked);
    if (socket.connected) onConnect();
    return () => {
      socket.off('connect', onConnect);
      socket.off('disconnect', onDisconnect);
      socket.off('state', onState);
      socket.off('event', onEvent);
      socket.off('react', onReact);
      socket.off('kicked', onKicked);
    };
  }, [join]);

  useEffect(() => {
    if (chatOpen) setUnread(0);
  }, [chatOpen, unread]);

  const call = useCallback(async (event, data) => {
    const res = await emit(event, data);
    if (res.error) showToast(res.error);
    return res;
  }, [showToast]);

  const actions = {
    start: () => call('start'),
    act: (a) => call('action', a),
    snipe: (s) => call('snipe', { snipe: s }),
    settings: (s) => call('settings', s),
    rebuy: () => call('rebuy'),
    sit: (out) => call('sit', { out }),
    kick: (id) => call('kick', { playerId: id }),
    chat: (text) => call('chat', { text }),
    react: (emoji) => socket.emit('react', { emoji }),
    leave: async () => {
      if (!window.confirm('Leave the table?')) return;
      await call('leave');
      inRoom.current = false;
      roomCode.current = '';
      setState(null);
      window.history.replaceState(null, '', '/');
    },
  };

  return (
    <>
      {state && inRoom.current ? (
        <Table state={state} offset={offset} reactions={reactions} announce={announce} drama={drama} actions={actions} chatOpen={chatOpen} setChatOpen={setChatOpen} unread={unread} />
      ) : (
        <Lobby initialCode={roomCode.current} onCreate={create} onJoin={join} error={error} connected={connected} />
      )}
      <AnimatePresence>
        {toast && (
          <motion.div key={toast.key} className="toast" initial={{ y: -40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: -40, opacity: 0 }}>
            {toast.text}
          </motion.div>
        )}
      </AnimatePresence>
      {state && !connected && <div className="reconnecting">Reconnecting…</div>}
    </>
  );
}
