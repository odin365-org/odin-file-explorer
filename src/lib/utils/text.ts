const MARKS = /\p{M}/gu;

/** Lower-case and strip diacritics, so a search for "c" also finds "č" and "ć", "d" finds "đ". */
export function fold(text: string): string {
  return text.toLocaleLowerCase().normalize('NFD').replace(MARKS, '').replace(/đ/g, 'd');
}

/** A media length as a clock: "0:07", "4:05", "1:02:09". */
export function formatClock(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '';
  const total = Math.round(seconds);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = String(total % 60).padStart(2, '0');
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`;
}
