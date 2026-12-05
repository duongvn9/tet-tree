'use client';
import { useState } from 'react';
import Blossom3D from './Blossom3D';

// The potted tree, always the three.js model: a fixed rot holds it still (2D view, previews), no rot spins it slowly.
// Ornaments stay hidden (.loading) until the model's first frame, so they never float on an empty stage.
export default function TreeArt({ style, pot, rot, onReady, children, className = '' }) {
  const [readyFor, setReadyFor] = useState(null);
  const key = `${style}|${pot}`;
  return (
    <div className={`tree-art ${readyFor === key ? '' : 'loading'} ${className}`}>
      <Blossom3D style={style} pot={pot} rot={rot} onReady={() => { setReadyFor(key); onReady?.(key); }} />
      {children}
    </div>
  );
}
