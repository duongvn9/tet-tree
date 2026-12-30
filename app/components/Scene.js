import { SCENES, TREE_STYLES } from '../catalog';
import { asset } from '../../lib/asset';

const PETALS = Array.from({ length: 28 }, (_, i) => i);

// Painted backdrop per scene (public/scenes/<id>.webp portrait, <id>-wide.webp landscape) with petals of the tree's own
// colour drifting over it (outdoors only; style: the tree's). While the painting loads, a gradient of its own colours shows instead.
export default function Scene({ scene, style, children, className = '' }) {
  const s = SCENES.find((x) => x.id === scene) ?? SCENES[0];
  const petal = (TREE_STYLES.find((t) => t.id === style) ?? TREE_STYLES[0]).light;
  return (
    <div className={`scene scene-${s.id} ${className}`}>
      <div className="scene-bg" style={{ '--bg': `url(${asset(`/scenes/${s.id}.webp`)})`, '--bg-wide': `url(${asset(`/scenes/${s.id}-wide.webp`)})`, '--fb': `linear-gradient(${s.fb[0]}, ${s.fb[1]})` }} aria-hidden>
        {!s.indoor && <div className="petals" style={{ '--petal': petal }}>
          {PETALS.map((i) => (
            <span
              key={i}
              style={{ left: `${(i * 37) % 100}%`, animationDelay: `-${(i * 0.9) % 12}s`, animationDuration: `${10 + (i % 7)}s`, fontSize: `${7 + (i % 4) * 2}px` }}
            />
          ))}
        </div>}
      </div>
      {children}
    </div>
  );
}
