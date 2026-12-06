'use client';
import { useEffect, useRef } from 'react';
import { asset } from '../../lib/asset';
import { HANGERS } from '../catalog';
import { toBox } from './Blossom3D';

// Decorations hanging from the lowest branches (public/hangers, cut by scripts/cut-hangers.mjs). Each is a little pendulum:
// the body swings about its knot and the tassel swings about the body's foot a beat behind, like cloth. A gusty breeze keeps
// them moving, the branch carrying them as the tree turns sets them swinging, and a tap gives them a push.
// items: [{ id, slot, left, top, z }], slot = which knot (knotsFor), the knot in % of the tree box (Tree.js toBox), z = depth -1 back .. 1 front.
// Where they tie on: the low branches, from LOW (no lower: a picture, HEIGHT ~0.32 tall, would dangle into the pot, rim
// ~0.2) to a little above, so they hang under the crown and not inside it; outermost first, so they spread with the crown.
const LOW = 0.5;
const out = (p) => Math.hypot(p[0], p[2]);
const lowSpots = (spots) => spots.filter((p) => p[1] >= LOW && p[1] < LOW + 0.17);
// Flat (2D, the wizard), facing the viewer each side of the trunk: [left, right, left 2, right 2], the second pair further
// in where there's room for it.
function sideKnots(spots, side) {
  const f = lowSpots(spots).filter(([x, , z]) => side * x > 0.12 && z > 0).sort((a, b) => side * (b[0] - a[0]));
  if (!f.length) return [];
  return [f[0], f.find((p) => Math.abs(p[0] - f[0][0]) > 0.13) ?? f[1]];
}
export const knotsFor = (spots) => {
  const [l, r] = [sideKnots(spots, -1), sideKnots(spots, 1)];
  return [l[0], r[0], l[1], r[1]];
};
// In 3D the tree turns, so they can go all round it, [left, right, front, back]: on each side the outermost spot within 30°
// of square (45° if none), so the four stay about a quarter turn apart even on a lopsided crown.
const AROUND = [[-1, 0], [1, 0], [0, 1], [0, -1]];
export const knotsAround = (spots) => AROUND.map(([dx, dz]) => {
  const within = (cos) => lowSpots(spots).filter((p) => out(p) > 0.15 && (p[0] * dx + p[2] * dz) / out(p) > cos).sort((p, q) => out(q) - out(p))[0];
  return within(0.87) ?? within(Math.SQRT1_2);
});
// The picked ids, one per knot (null: nothing there), hung as the tree stands turned by rot.
export const hangItems = (picks, knots, rot, reach) => picks.flatMap((id, slot) => (id && knots[slot] ? [{ id, slot, ...toBox(knots[slot], rot, reach) }] : []));
const RATIO = Object.fromEntries(HANGERS.map((h) => [h.id, h.r]));

const TAU = 2 * Math.PI;
const K1 = (TAU * 0.55) ** 2; // body: ~0.55 swings a second
const C1 = 0.9; // body damping: a push dies out over a few seconds
const K2 = (TAU * 1.25) ** 2; // tassel: quicker, lighter
const C2 = 1.3;
const LAG = 1.4; // how much the tassel resists the body's turning
const L = 0.34; // pendulum length, in tree-box widths
const HEIGHT = 34; // cqw: from the branch to about the pot's rim

export default function Hangers({ items, flat }) {
  const now = useRef(items);
  now.current = items;
  const bodies = useRef([]);
  const tails = useRef([]);
  const state = useRef([]);

  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let raf;
    let last = performance.now();
    const start = last;
    const tick = (ms) => {
      const dt = Math.min(0.05, Math.max(0.001, (ms - last) / 1000)); // a stalled tab must not fling them
      last = ms;
      const t = ms / 1000;
      now.current.forEach((it) => {
        const i = it.slot;
        const s = (state.current[i] ??= { th: (Math.random() - 0.5) * 0.2, om: 0, ps: 0, pv: 0, x: it.left / 100, vx: 0, ph: Math.random() * TAU });
        // The knot's sideways acceleration (box widths/s²): in its frame the hanger feels pushed the other way.
        // Its speed is smoothed: React doesn't move the knot on every frame (more so while the page is still loading), and
        // raw frame-to-frame jerks would kick it hard. A jump (2D/3D switch) is a move to a new place, not motion.
        const x = it.left / 100;
        const raw = Math.abs(x - s.x) > 0.08 ? s.vx : (x - s.x) / dt;
        const vx = s.vx + (raw - s.vx) * (1 - Math.exp(-dt / 0.15));
        const ax = Math.max(-6, Math.min(6, (vx - s.vx) / dt)) * Math.min(1, (ms - start) / 2000); // eased in after load
        s.x = x;
        s.vx = vx;
        const breeze = 0.9 * (Math.sin(0.8 * t + s.ph) + 0.5 * Math.sin(2.1 * t + 2 * s.ph) + 0.25 * Math.sin(4.3 * t + s.ph)) * (0.55 + 0.45 * Math.sin(0.17 * t + s.ph));
        // CSS rotate(+) is clockwise: the foot moves left. A knot speeding right leaves the foot behind, to the left.
        const alpha = -K1 * Math.sin(s.th) - C1 * s.om + (ax / L) * Math.cos(s.th) + breeze;
        s.om += alpha * dt;
        s.th += s.om * dt;
        const beta = -K2 * s.ps - C2 * s.pv - LAG * alpha;
        s.pv += beta * dt;
        s.ps += s.pv * dt;
        if (bodies.current[i]) bodies.current[i].style.transform = `rotate(${s.th.toFixed(4)}rad)`;
        if (tails.current[i]) tails.current[i].style.transform = `rotate(${s.ps.toFixed(4)}rad)`;
      });
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);

  // A tap pushes the foot away from the finger.
  const push = (i, e) => {
    const s = state.current[i];
    if (!s) return;
    const r = e.currentTarget.getBoundingClientRect();
    s.om += e.clientX < r.left + r.width / 2 ? -1.3 : 1.3;
  };

  return items.map(({ slot: i, ...it }) => (
    <div
      key={i}
      className="hanger"
      style={{ width: `${(HEIGHT * RATIO[it.id]).toFixed(2)}cqw`, left: `${it.left.toFixed(2)}%`, top: `${it.top.toFixed(2)}%`, zIndex: it.z < -0.15 ? 1 : 3 + Math.round(it.z * 10), '--k': flat ? 1 : (0.7 + 0.3 * ((it.z + 1) / 2)).toFixed(3) }}
      onPointerDown={(e) => push(i, e)}
      aria-hidden
    >
      <div className="hang-body" ref={(el) => (bodies.current[i] = el)}>
        <img src={asset(`/hangers/${it.id}.webp`)} alt="" draggable={false} />
        <div className="hang-tail" ref={(el) => (tails.current[i] = el)}>
          <img src={asset(`/hangers/${it.id}-tail.webp`)} alt="" draggable={false} />
        </div>
      </div>
    </div>
  ));
}
