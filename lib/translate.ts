export type Dict = Record<string, string>;
export type TFn = (key: string, vars?: Record<string, string | number>) => string;

export function translate(dict: Dict, key: string, vars?: Record<string, string | number>): string {
  let s = dict[key] ?? key;
  if (vars) for (const [k, v] of Object.entries(vars)) s = s.replaceAll("{" + k + "}", String(v));
  return s;
}

/** Процент с запятой, как принято в русском и казахском: 41,7% */
export const fmtPct = (n: number) => String(n).replace(".", ",") + "%";
