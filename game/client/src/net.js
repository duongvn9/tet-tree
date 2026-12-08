// Kết nối tới server phòng. Client chỉ gửi hành động; ghế do server quyết theo kết nối.
import { io } from 'socket.io-client';

// Dev: Vite proxy nên để trống (cùng origin). Production: đặt VITE_SERVER_URL.
const SERVER = import.meta.env.VITE_SERVER_URL ?? '';

const tokenKey = (roomId) => `phom:token:${roomId}`;
export const savedName = () => localStorage.getItem('phom:name') ?? '';
export const savedToken = (roomId) => localStorage.getItem(tokenKey(roomId));
export const forgetToken = (roomId) => localStorage.removeItem(tokenKey(roomId));

export async function createRoom() {
  const res = await fetch(`${SERVER}/api/rooms`, { method: 'POST' });
  if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error ?? `HTTP ${res.status}`);
  return res.json();
}

export async function roomInfo(roomId) {
  const res = await fetch(`${SERVER}/api/rooms/${encodeURIComponent(roomId)}`);
  return res.json();
}

// Mở kết nối cho một phòng. Mỗi lần (tái) kết nối sẽ tự `join` lại bằng token trong localStorage.
export function connectRoom(roomId, { onState, onStatus, onJoinError, onFaceStroke = () => {} }) {
  const socket = io(SERVER || undefined, { transports: ['websocket', 'polling'] });
  let name = savedName();
  let joined = false;

  const emit = (event, payload) => new Promise((resolve) => {
    if (!socket.connected) { resolve({ ok: false, error: 'offline' }); return; }
    socket.timeout(8000).emit(event, payload, (err, ack) => resolve(err ? { ok: false, error: 'timeout' } : ack));
  });

  const join = async () => {
    const ack = await emit('join', { roomId, name, token: savedToken(roomId) ?? undefined });
    if (ack.ok) {
      joined = true;
      localStorage.setItem(tokenKey(roomId), ack.token);
      onStatus('online');
    } else {
      onJoinError(ack.error);
    }
    return ack;
  };

  socket.on('connect', () => { onStatus('connecting'); if (joined || savedToken(roomId)) join(); else onStatus('online'); });
  socket.on('disconnect', () => onStatus('offline'));
  socket.io.on('reconnect_attempt', () => onStatus('reconnecting'));
  socket.on('state', onState);
  socket.on('face-stroke', onFaceStroke); // nét vẽ mặt, gửi riêng cho nhẹ

  return {
    hasToken: () => Boolean(savedToken(roomId)),
    join: (newName) => { name = newName; localStorage.setItem('phom:name', newName); return join(); },
    start: (fillBots) => emit('start', { fillBots }),
    rematch: () => emit('rematch', {}),
    act: (action) => emit('action', action),
    stroke: (stroke) => emit('stroke', stroke),
    leave: async () => { const ack = await emit('leave', {}); forgetToken(roomId); socket.close(); return ack; },
    close: () => socket.close(),
  };
}
