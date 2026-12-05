import { asset } from '../../lib/asset';

// An ornament picture (webp) in public/icons: a slug key (e.g. 'den-tron') is the file name; an emoji or character key
// (e.g. '🍊', '福') is named by its codepoints.
const code = (e) => (/^[a-z0-9-]+$/.test(e) ? e : [...e].map((c) => c.codePointAt(0).toString(16)).filter((c) => c !== 'fe0f').join('-'));

export default function Icon({ e, className = '', alt = '' }) {
  return <img src={asset(`/icons/${code(e)}.webp`)} alt={alt} className={`icon ${className}`} draggable={false} />;
}
