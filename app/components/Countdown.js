'use client';
import { useEffect, useState } from 'react';
import { timeLeft } from '../../lib/timeLeft.mjs';

// Counts down to giao thừa from `ms`, the time left by the server's clock when the page was made: a wrong clock on the
// visitor's device doesn't matter. On its own, so the tick re-renders these two lines and not the tree.
export default function Countdown({ ms }) {
  const [left, setLeft] = useState(ms);
  useEffect(() => {
    const end = Date.now() + ms;
    const t = setInterval(() => setLeft(end - Date.now()), 1000);
    return () => clearInterval(t);
  }, [ms]);
  return <div className="countdown" role="timer"><small>Giao thừa còn</small><b>{timeLeft(left)}</b></div>;
}
