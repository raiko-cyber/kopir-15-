import { createSession, verifyLogin } from "./auth";
import { audit } from "./audit";
import { HOME } from "./permissions";

export type LoginResult = { ok: true; to: string } | { ok: false; reason: "1" | "locked" };

// Простая защита от перебора: 5 неудачных попыток на логин — пауза 60 секунд.
// Счётчик общий для обычной отправки формы и для входа с анимацией, поэтому лежит в globalThis.
const g = globalThis as unknown as { k15Fails?: Map<string, { n: number; until: number }> };
const fails = (g.k15Fails ??= new Map());

/** После смены пароля по почте счётчик ошибок входа обнуляется. */
export function clearLoginFails(login: string) { fails.delete(login); }

/** Проверяет логин и пароль, создаёт сессию и пишет журнал. Единственное место, где это происходит. */
export async function attemptLogin(formData: FormData): Promise<LoginResult> {
  const login = String(formData.get("login") ?? "").trim().slice(0, 64);
  const password = String(formData.get("password") ?? "").slice(0, 128);
  const f = fails.get(login);
  if (f && f.until > Date.now()) return { ok: false, reason: "locked" };

  const user = login && password ? await verifyLogin(login, password) : null;
  if (!user) {
    const n = (f?.n ?? 0) + 1;
    fails.set(login, { n: n >= 5 ? 0 : n, until: n >= 5 ? Date.now() + 60_000 : 0 });
    await audit(null, "LOGIN_FAILED", "user", null, { login });
    return { ok: false, reason: "1" };
  }
  fails.delete(login);
  await createSession(user.id);
  await audit(user, "LOGIN");
  return { ok: true, to: HOME[user.role] };
}
