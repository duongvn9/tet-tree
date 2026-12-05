'use client';
import { useState } from 'react';
import Blossom3D from '../components/Blossom3D';
import { TREE_STYLES as BLOSSOM_STYLES } from '../catalog';

// Prototype viewer for the 3D mai / đào models (no DB needed).
export default function Preview() {
  const [style, setStyle] = useState(BLOSSOM_STYLES[0].id);
  return (
    <main style={{ minHeight: '100svh', background: 'radial-gradient(circle at 50% 30%, #fff4dc, #f2c98a 60%, #b8452f)', display: 'grid', justifyItems: 'center', alignContent: 'start', gap: 16, padding: 24 }}>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', justifyContent: 'center' }}>
        {BLOSSOM_STYLES.map((s) => (
          <button key={s.id} className="btn" onClick={() => setStyle(s.id)} aria-pressed={style === s.id} style={{ opacity: style === s.id ? 1 : 0.6 }}>
            {s.name}
          </button>
        ))}
      </div>
      <div className="tree-art" style={{ width: 'min(90vw, 62svh)' }}>
        <Blossom3D key={style} style={style} pot={BLOSSOM_STYLES.find((s) => s.id === style).pot} />
      </div>
    </main>
  );
}
