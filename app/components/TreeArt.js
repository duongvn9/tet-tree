'use client';
import { useState } from 'react';
import Image from 'next/image';
import Blossom3D from './Blossom3D';
import { asset } from '../../lib/asset';

// The potted tree. 3D: the three.js model; a fixed rot holds it still, no rot spins it slowly.
// flat: the still front view as the tree's hand-painted picture (public/trees, a repaint of the rot 0 render, same
// frame), with no model at all; ornament spots come from Blossom3D's precomputed anchors.
// sizes: how wide that picture shows (120% of the tree's box), so a small tree downloads a small file; without it, the full one.
// Ornaments stay hidden (.loading) until the model's first frame or the picture is in, so they never float on an empty stage.
export default function TreeArt({ style, rot, flat, sizes, children, className = '' }) {
  const [readyFor, setReadyFor] = useState(null);
  const key = `${style}|${flat ? '2d' : '3d'}`;
  const ready = () => readyFor !== key && setReadyFor(key);
  return (
    <div className={`tree-art ${readyFor === key ? '' : 'loading'} ${className}`}>
      {flat
        ? <Image className="three3d" src={asset(`/trees/${style}.webp`)} width={1200} height={1467} sizes={sizes} unoptimized={!sizes}
            loading="eager" alt="" draggable={false} onLoad={ready} onError={ready} />
        : <Blossom3D style={style} rot={rot} onReady={ready} />}
      {children}
    </div>
  );
}
