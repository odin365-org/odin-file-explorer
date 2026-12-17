/** A message whose wording depends on a count (Intl.PluralRules categories). */
export interface Plural {
  readonly __plural: true;
  one: string;
  few?: string;
  other: string;
}

export function plural(forms: { one: string; few?: string; other: string }): Plural {
  return { __plural: true, ...forms };
}

export interface MessageTree {
  [key: string]: string | Plural | MessageTree;
}

/** Turns string literals into `string`, so translations only need the same keys. */
export type Widen<T> = T extends string
  ? string
  : T extends Plural
    ? Plural
    : { [K in keyof T]: Widen<T[K]> };

/** All dotted keys that point to a message, e.g. `"list.empty"`. */
export type Leaves<T, P extends string = ''> = {
  [K in keyof T & string]: T[K] extends string | Plural ? `${P}${K}` : Leaves<T[K], `${P}${K}.`>;
}[keyof T & string];

export type Params = Record<string, string | number>;
