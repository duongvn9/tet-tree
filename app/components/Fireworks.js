'use client';
import { useEffect, useRef } from 'react';

const GOLD = '#ffc02e';
const COLORS = [GOLD, '#ff4534', '#ff5aa5', '#35e07f', '#3fb2ff', '#b985ff'];
const SECONDS = 10; // also the length of the .fireworks dusk in globals.css
const FINALE = 6.6; // seconds in, when the last big ones go up together
const DRAG = 2; // a spark's speed fades by e^-2 a second, so it ends up speed / 2 away from the burst
const any = (list) => list[Math.floor(Math.random() * list.length)];

// A soft round light per colour, drawn once: canvas shadows would be blurred again for every spark and frame.
function glow(color) {
  const c = Object.assign(document.createElement('canvas'), { width: 64, height: 64 });
  const g = c.getContext('2d');
  const light = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  light.addColorStop(0, '#fff');
  light.addColorStop(0.16, color);
  light.addColorStop(0.4, `${color}55`);
  light.addColorStop(1, `${color}00`);
  g.fillStyle = light;
  g.fillRect(0, 0, 64, 64);
  return c;
}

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
    g.lineCap = 'round';
    const lights = Object.fromEntries(COLORS.map((color) => [color, glow(color)]));
    const big = Math.min(w, h * 0.7) * 0.4; // radius of a large burst
    let rockets = [];
    let sparks = [];
    let start, last, raf;
    let next = 0;
    let finale = false;

    const launch = (x, y, size, wait = 0) => rockets.push({ x, y, size, age: -wait, rise: 0.75 + 0.25 * Math.random(), lean: (Math.random() - 0.5) * 60 });
    const burst = ({ x, y, size }) => {
      const color = any(COLORS);
      const willow = color === GOLD; // gold ones hang and trickle down like a willow
      const heart = any(COLORS.filter((o) => o !== color));
      sparks.push({ x, y, vx: 0, vy: 0, color, life: 0.3, span: 0.3, light: size * 0.7, tail: 0 }); // the flash
      for (let i = 0; i < 130; i++) {
        const inner = !willow && i % 4 === 0;
        const a = Math.random() * Math.PI * 2;
        // Directions spread evenly over a ball and seen from the front, so the rim is dense as in a real shell.
        const v = size * DRAG * Math.sqrt(1 - (Math.random() * 2 - 1) ** 2) * (inner ? 0.45 : 1);
        const span = (willow ? 2 : 1.3) * (0.75 + 0.25 * Math.random());
        sparks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, color: inner ? heart : color, life: span, span, light: 5, tail: willow ? 0.3 : 0.15 });
      }
    };

    const frame = (t) => {
      start ??= t;
      const dt = Math.min(0.05, (t - (last ?? t)) / 1000);
      last = t;
      const now = (t - start) / 1000;
      if (now > SECONDS) {
        c.width = c.height = 0; // done: free its memory
        return;
      }
      if (now >= next && now < FINALE - 0.5) {
        launch(w * (0.14 + 0.72 * Math.random()), h * (0.12 + 0.3 * Math.random()), big * (0.65 + 0.35 * Math.random()));
        next = now + 0.3 + 0.3 * Math.random();
      }
      if (now >= FINALE && !finale) {
        finale = true;
        [0.5, 0.2, 0.8, 0.35, 0.65].forEach((x, i) => launch(w * x, h * (i ? 0.16 + 0.2 * Math.random() : 0.2), big * (i ? 0.95 : 1.35), i * 0.13));
      }

      g.clearRect(0, 0, w, h);
      g.globalCompositeOperation = 'lighter';
      rockets = rockets.filter((r) => {
        r.age += dt;
        if (r.age < 0) return true;
        const left = Math.max(0, 1 - r.age / r.rise); // 1 at the ground, 0 at the top, slowing down on the way
        const [x, y] = [r.x + r.lean * left, r.y + (h - r.y) * left ** 2];
        g.globalAlpha = 0.4 + 0.6 * left;
        g.strokeStyle = GOLD;
        g.lineWidth = 2;
        g.beginPath();
        g.moveTo(x, y);
        g.lineTo(x + r.lean * 0.12, y + 14 + 90 * left);
        g.stroke();
        g.drawImage(lights[GOLD], x - 8, y - 8, 16, 16);
        if (!left) burst(r);
        return left > 0;
      });

      const drag = Math.exp(-DRAG * dt);
      sparks = sparks.filter((s) => (s.life -= dt) > 0);
      for (const s of sparks) {
        s.vx *= drag;
        s.vy = s.vy * drag + 70 * dt;
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        const age = s.life / s.span; // 1 new, 0 gone
        g.globalAlpha = s.tail ? Math.min(1, age * 2) : age * 0.45;
        if (s.tail) {
          g.strokeStyle = s.color;
          g.lineWidth = 0.8 + 1.2 * age;
          g.beginPath();
          g.moveTo(s.x, s.y);
          g.lineTo(s.x - s.vx * s.tail, s.y - s.vy * s.tail);
          g.stroke();
        }
        g.drawImage(lights[s.color], s.x - s.light, s.y - s.light, s.light * 2, s.light * 2);
      }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, []);
  return <canvas ref={ref} className="fireworks" aria-hidden />;
}
