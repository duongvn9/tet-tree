// Kết nối tới server phòng. Client chỉ gửi hành động; ghế do server quyết theo kết nối.
import { io } from 'socket.io-client';

// Dev: Vite proxy nên để trống (cùng origin). Production: đặt VITE_SERVER_URL.
const SERVER = import.meta.env.VITE_SERVER_URL ?? '';

const tokenKey = (roomId) => `phom:token:${roomId}`;
export const savedName = () => localStorage.getItem('phom:name') ?? '';
export const savedToken = (roomId) => localStorage.getItem(tokenKey(roomId));
export const forgetToken = (roomId) => localStorage.removeItem(tokenKey(roomId));

export async function createRoom(gameType = 'phom', isPublic = false) {
  const query = new URLSearchParams({ gameType, ...(isPublic && { public: '1' }) });
  const res = await fetch(`${SERVER}/api/rooms?${query}`, { method: 'POST' });
  if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error ?? `HTTP ${res.status}`);
  const room = await res.json();
  if (gameType === 'poker' && room.gameType !== gameType) throw new Error('poker unavailable');
  return room;
}

export async function publicRooms() {
  const res = await fetch(`${SERVER}/api/rooms`);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return (await res.json()).rooms;
}

export async function roomInfo(roomId) {
  const res = await fetch(`${SERVER}/api/rooms/${encodeURIComponent(roomId)}`);
  return res.json();
}

// Mở kết nối cho một phòng. Mỗi lần (tái) kết nối sẽ tự `join` lại bằng token trong localStorage.
export function connectRoom(roomId, { onState, onStatus, onJoinError, onFaceStroke = () => {}, onEmote = () => {} }) {
  const socket = io(SERVER || undefined, { transports: ['websocket', 'polling'] });
  let name = savedName();
  let joined = false;
  let replaced = false;

  const emit = (event, payload) => new Promise((resolve) => {
    // Vào phòng khi chưa nối xong: socket.io giữ lại, nối được là gửi. Hành động trong ván thì không, vì có thể đã lỡ lượt.
    if (!socket.connected && event !== 'join') { resolve({ ok: false, error: 'offline' }); return; }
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

  socket.on('connect', () => {
    onStatus('connecting');
    if (!replaced && (joined || savedToken(roomId))) void join();
    else onStatus('online');
  });
  socket.on('disconnect', () => onStatus('offline'));
  socket.io.on('reconnect_attempt', () => onStatus('reconnecting'));
  socket.on('state', onState);
  socket.on('seat-replaced', () => {
    replaced = true;
    joined = false;
    onJoinError('seat replaced');
  });
  socket.on('kicked', () => {
    joined = false;
    forgetToken(roomId); // tải lại trang cũng không tự vào lại
    onJoinError('kicked');
  });
  socket.on('face-stroke', onFaceStroke); // nét vẽ mặt, gửi riêng cho nhẹ
  socket.on('emote', onEmote);

  return {
    hasToken: () => Boolean(savedToken(roomId)),
    join: (newName) => { replaced = false; name = newName; localStorage.setItem('phom:name', newName); return join(); },
    start: (fillBots) => emit('start', { fillBots }),
    kick: (seat) => emit('kick', { seat }),
    rematch: (handId) => emit('rematch', { handId }),
    act: (action) => emit('action', action),
    stroke: (stroke) => emit('stroke', stroke),
    sendEmote: (emote) => emit('emote', emote),
    leave: async () => {
      const token = savedToken(roomId);
      const ack = await emit('leave', {});
      if (ack.ok) {
        joined = false;
        if (savedToken(roomId) === token) forgetToken(roomId);
        socket.close();
      }
      return ack;
    },
    close: () => socket.close(),
  };
}
