const MARKS = /\p{M}/gu;

/** Lower-case and strip diacritics, so a search for "c" also finds "č" and "ć", "d" finds "đ". */
export function fold(text: string): string {
  return text.toLocaleLowerCase().normalize('NFD').replace(MARKS, '').replace(/đ/g, 'd');
}
