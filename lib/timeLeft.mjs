const two = (n) => String(n).padStart(2, '0');

// "40 ngày 11 giờ", and on the last day a running "05:12:33".
export function timeLeft(ms) {
  const s = Math.ceil(Math.max(0, ms) / 1000);
  const days = Math.floor(s / 86400);
  const hours = Math.floor(s / 3600) % 24;
  return days ? `${days} ngày ${hours} giờ` : `${two(hours)}:${two(Math.floor(s / 60) % 60)}:${two(s % 60)}`;
}
