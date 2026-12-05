// The image type from a file's first bytes (never trust the browser's label), or null if it is not WebP, JPEG or PNG.
export function imageType(b) {
  if (b.length < 12) return null;
  if (b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP') return 'image/webp';
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
  if (b.toString('latin1', 0, 8) === '\x89PNG\r\n\x1a\n') return 'image/png';
  return null;
}
