import { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';

const EMOJIS = ['👍', '😂', '😱', '🔥', '🎯', '😎', '🤡', '💀'];

export function Chat({ chat, onSend, onReact, open, setOpen, unread }) {
  const [text, setText] = useState('');
  const listRef = useRef(null);
  useEffect(() => {
    if (listRef.current) listRef.current.scrollTop = listRef.current.scrollHeight;
  }, [chat, open]);
  return (
    <>
      <div className="react-bar">
        {EMOJIS.map((e) => (
          <button key={e} onClick={() => onReact(e)}>{e}</button>
        ))}
        <button className="chat-toggle" onClick={() => setOpen(!open)}>
          💬{unread > 0 && !open && <span className="unread">{unread}</span>}
        </button>
      </div>
      <AnimatePresence>
        {open && (
          <motion.div className="chat-panel" initial={{ x: 340, opacity: 0 }} animate={{ x: 0, opacity: 1 }} exit={{ x: 340, opacity: 0 }}>
            <div className="chat-head">
              Table chat
              <button onClick={() => setOpen(false)}>✕</button>
            </div>
            <div className="chat-reacts">
              {EMOJIS.map((e) => (
                <button key={e} onClick={() => onReact(e)}>{e}</button>
              ))}
            </div>
            <div className="chat-list" ref={listRef}>
              {chat.map((m, i) => (
                <div key={i} className={`chat-msg ${m.system ? 'system' : ''}`}>
                  {m.system ? m.text : (<><b>{m.from}</b> {m.text}</>)}
                </div>
              ))}
            </div>
            <form
              className="chat-form"
              onSubmit={(e) => {
                e.preventDefault();
                if (text.trim()) onSend(text);
                setText('');
              }}
            >
              <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Say something…" maxLength={200} />
              <button type="submit">Send</button>
            </form>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
