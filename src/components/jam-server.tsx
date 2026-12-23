'use client';

import { useEffect, useState } from 'react';

const FMT = new Intl.DateTimeFormat('id-ID', { timeZone: 'Asia/Jakarta', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' });
const tulis = (ms: number) => FMT.format(new Date(ms)).replaceAll('.', ':');

/** Jam server yang berjalan (selisih dihitung sekali), hanya untuk tampilan. */
export function JamServer({ serverNow }: { serverNow: number }) {
  const [jam, setJam] = useState(() => tulis(serverNow));
  useEffect(() => {
    const offset = serverNow - Date.now();
    const t = setInterval(() => setJam(tulis(Date.now() + offset)), 1000);
    return () => clearInterval(t);
  }, [serverNow]);
  return (
    <div className="big-time" role="timer" aria-label="Jam server">
      {jam.slice(0, 5)}
      <span key={jam}>{jam.slice(6)}</span>
    </div>
  );
}
