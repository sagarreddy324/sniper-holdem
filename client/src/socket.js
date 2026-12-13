import { io } from 'socket.io-client';

export const socket = io({ transports: ['websocket', 'polling'] });

export function emit(event, data) {
  return new Promise((resolve) => {
    socket.timeout(8000).emit(event, data, (err, res) => resolve(err ? { error: 'Connection timed out' } : res || {}));
  });
}

export function getPlayerId() {
  let id = localStorage.getItem('sh_pid');
  if (!id) {
    id = (crypto.randomUUID?.() || Math.random().toString(36).slice(2) + Date.now().toString(36)).replace(/-/g, '');
    localStorage.setItem('sh_pid', id);
  }
  return id;
}
