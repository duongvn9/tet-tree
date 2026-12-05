'use client';
import { useState } from 'react';
import Blossom3D from './Blossom3D';

// The potted tree, always the three.js model: a fixed rot holds it still (2D view, previews), no rot spins it slowly.
// Ornaments stay hidden (.loading) until the model's first frame, so they never float on an empty stage.
// flat: the still front view, shown as the tree's hand-painted picture (public/trees, a repaint of the rot 0 render,
// same frame) laid over the model, which still runs underneath to place the ornaments.
export default function TreeArt({ style, rot, flat, onReady, children, className = '' }) {
  const [readyFor, setReadyFor] = useState(null);
  const [paintedFor, setPaintedFor] = useState(null);
  return (
    <div className={`tree-art ${readyFor === style ? '' : 'loading'} ${flat && paintedFor === style ? 'painted' : ''} ${className}`}>
      <Blossom3D style={style} rot={flat ? 0 : rot} onReady={() => { setReadyFor(style); onReady?.(style); }} />
      {flat && <img className="three3d" src={`/trees/${style}.webp`} alt="" draggable={false} onLoad={() => setPaintedFor(style)}
        ref={(el) => { if (el?.complete && el.naturalWidth) setPaintedFor(style); }} /* loaded before hydration: onLoad never fires */ />}
      {children}
    </div>
  );
}
