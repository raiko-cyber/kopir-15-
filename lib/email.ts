/** Почта в нижнем регистре или null, если на почту не похоже. */
export function normalizeEmail(raw: unknown): string | null {
  const e = String(raw ?? "").trim().toLowerCase();
  if (e.length > 254) return null;
  return /^[^\s@<>",;]+@[^\s@<>",;]+\.[^\s@<>",;]+$/.test(e) ? e : null;
}

/** Общие демо-аккаунты: ими пользуются все, поэтому пароль по почте у них не восстанавливается. */
export const SHARED_LOGINS: ReadonlySet<string> = new Set(["hospital1", "clinic1"]);
