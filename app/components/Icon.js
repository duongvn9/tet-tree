// An emoji drawn as its Fluent emoji 3D image (webp) in public/icons, named by codepoints.
const code = (e) => [...e].map((c) => c.codePointAt(0).toString(16)).filter((c) => c !== 'fe0f').join('-');

export default function Icon({ e, className = '', alt = '' }) {
  return <img src={`/icons/${code(e)}.webp`} alt={alt} className={`icon ${className}`} draggable={false} />;
}
