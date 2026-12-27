'use client';
import { useEffect, useRef } from 'react';

const COLORS = ['#ffd75e', '#ff6b5a', '#ff9ac1', '#8ee6a8', '#8fd3ff', '#fff3d0'];
const SECONDS = 9; // also the length of the .fireworks dusk in globals.css

// Giao thừa fireworks over the whole page for a few seconds; taps go through to the tree.
export default function Fireworks() {
  const ref = useRef(null);
  useEffect(() => {
    const c = ref.current;
    const g = c.getContext('2d');
    const k = Math.min(devicePixelRatio, 2);
    const [w, h] = [innerWidth, innerHeight];
    c.width = w * k;
    c.height = h * k;
    g.scale(k, k);
    let sparks = [];
    let start, last, raf;
    let next = 0;
    const burst = () => {
      const [x, y] = [w * (0.12 + 0.76 * Math.random()), h * (0.1 + 0.38 * Math.random())];
      const color = COLORS[Math.floor(Math.random() * COLORS.length)];
      const speed = Math.min(w, h) * (0.45 + 0.35 * Math.random());
      for (let i = 0; i < 80; i++) {
        const [a, v] = [Math.random() * Math.PI * 2, speed * Math.sqrt(Math.random())];
        sparks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0.6 + 0.4 * Math.random(), color });
      }
    };
    const frame = (t) => {
      start ??= t;
      const dt = Math.min(0.05, (t - (last ?? t)) / 1000);
      last = t;
      if (t - start > SECONDS * 1000) {
        c.width = c.height = 0; // done: free its memory
        return;
      }
      if (t >= next && t - start < (SECONDS - 2) * 1000) {
        burst();
        next = t + 200 + 400 * Math.random();
      }
      g.globalAlpha = 1;
      g.globalCompositeOperation = 'destination-out'; // fade the last frames into trails
      g.fillStyle = `rgba(0, 0, 0, ${1 - 0.0001 ** dt})`;
      g.fillRect(0, 0, w, h);
      g.globalCompositeOperation = 'lighter';
      const drag = 0.15 ** dt;
      sparks = sparks.filter((s) => (s.life -= dt / 1.8) > 0);
      for (const s of sparks) {
        s.vx *= drag;
        s.vy = s.vy * drag + 90 * dt;
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        g.globalAlpha = Math.min(1, s.life * 1.6);
        g.fillStyle = s.color;
        g.fillRect(s.x - 1.5, s.y - 1.5, 3, 3);
      }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, []);
  return <canvas ref={ref} className="fireworks" aria-hidden />;
}
