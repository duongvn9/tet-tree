'use client';
import { useEffect, useRef, useState } from 'react';
import { asset } from '../../lib/asset';

// Address of the Phỏm game (game/client). Without NEXT_PUBLIC_GAME_URL the pet only shows on `next dev`, pointing at Vite.
const GAME_URL = process.env.NEXT_PUBLIC_GAME_URL || (process.env.NODE_ENV === 'development' ? 'http://localhost:5173' : '');
const SPOT = 'chibi-spot'; // where the visitor last left the pet, as fractions of the window
const W = 84; // px; the frames are 263x320
const H = Math.round((W * 320) / 263);
const MARGIN = 8;
const DRAG = 6; // px the pointer must move before a press counts as a drag rather than a tap

const clamp = (v, max) => Math.max(MARGIN, Math.min(max - MARGIN, v));
const place = (x, y) => ({ x: clamp(x, window.innerWidth - W), y: clamp(y, window.innerHeight - H) });

// A little chibi sitting on the page, dealing cards over and over. Drag it anywhere; tap it for the way into the game.
export default function ChibiPet() {
  const [pos, setPos] = useState(null);
  const [open, setOpen] = useState(false);
  const [dragging, setDragging] = useState(false);
  const press = useRef(null);

  useEffect(() => {
    let spot = null;
    try { spot = JSON.parse(localStorage.getItem(SPOT)); } catch {}
    const fx = spot?.fx ?? 1; const fy = spot?.fy ?? 1; // bottom right the first time
    setPos(place(fx * (window.innerWidth - W), fy * (window.innerHeight - H)));
    const keepInside = () => setPos((p) => p && place(p.x, p.y));
    window.addEventListener('resize', keepInside);
    return () => window.removeEventListener('resize', keepInside);
  }, []);

  useEffect(() => {
    if (!open) return;
    const close = (e) => { if (!e.target.closest?.('.chibi')) setOpen(false); };
    const esc = (e) => { if (e.key === 'Escape') setOpen(false); };
    window.addEventListener('pointerdown', close);
    window.addEventListener('keydown', esc);
    return () => { window.removeEventListener('pointerdown', close); window.removeEventListener('keydown', esc); };
  }, [open]);

  if (!GAME_URL || !pos) return null;

  const save = (p) => {
    const fx = p.x / Math.max(1, window.innerWidth - W); const fy = p.y / Math.max(1, window.innerHeight - H);
    localStorage.setItem(SPOT, JSON.stringify({ fx: +fx.toFixed(3), fy: +fy.toFixed(3) }));
  };

  const onDown = (e) => {
    if (e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    press.current = { sx: e.clientX, sy: e.clientY, ox: pos.x, oy: pos.y, moved: false };
  };
  const onMove = (e) => {
    const p = press.current;
    if (!p) return;
    const dx = e.clientX - p.sx; const dy = e.clientY - p.sy;
    if (!p.moved && Math.hypot(dx, dy) < DRAG) return;
    if (!p.moved) { p.moved = true; setDragging(true); setOpen(false); }
    setPos(place(p.ox + dx, p.oy + dy));
  };
  const onUp = (e) => {
    const p = press.current;
    press.current = null;
    if (!p) return;
    if (p.moved) {
      setDragging(false);
      save(place(p.ox + e.clientX - p.sx, p.oy + e.clientY - p.sy));
    } else setOpen((o) => !o);
  };
  // Keyboard: Enter/Space opens the bubble (native button), arrows nudge the pet.
  const onKey = (e) => {
    const step = e.shiftKey ? 40 : 12;
    const d = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
    if (!d) return;
    e.preventDefault();
    const next = place(pos.x + d[0], pos.y + d[1]);
    setPos(next);
    save(next);
  };

  // Bubble above the pet, or below it when the pet sits near the top; nudged sideways to stay on screen.
  const below = pos.y < 120;
  const side = pos.x + W / 2 > window.innerWidth / 2 ? 'left' : 'right';

  return (
    <div className={`chibi${dragging ? ' dragging' : ''}`} style={{ left: pos.x, top: pos.y, width: W, height: H }}>
      {open && (
        <div className={`chibi-bubble ${below ? 'below' : 'above'} ${side}`} role="dialog" aria-label="Chơi phỏm">
          <p>Làm ván phỏm Tết không? 🃏</p>
          <a className="btn btn-red" href={GAME_URL} target="_blank" rel="noopener">Vào chơi</a>
        </div>
      )}
      <button
        type="button"
        className="chibi-body"
        aria-label="Chibi đánh bài: bấm để vào chơi phỏm, kéo để di chuyển"
        aria-expanded={open}
        style={{ backgroundImage: `url(${asset('/chibi/ao-dai_discard.webp')})` }}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={() => { press.current = null; setDragging(false); }}
        onKeyDown={onKey}
        onClick={(e) => { if (e.detail === 0) setOpen((o) => !o); }}
      />
    </div>
  );
}
