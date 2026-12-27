const two = (n) => String(n).padStart(2, '0');

// "40 ngày 11:08:20", and on the last day just "05:12:33".
export function timeLeft(ms) {
  const s = Math.ceil(Math.max(0, ms) / 1000);
  const days = Math.floor(s / 86400);
  const clock = [Math.floor(s / 3600) % 24, Math.floor(s / 60) % 60, s % 60].map(two).join(':');
  return days ? `${days} ngày ${clock}` : clock;
}
