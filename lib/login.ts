import { createSession, verifyLogin } from "./auth";
import { audit } from "./audit";
import { prisma } from "./db";
import { HOME } from "./permissions";
import { bump, clientIp } from "./throttle";

export type LoginResult = { ok: true; to: string } | { ok: false; reason: "1" | "locked" };

// Защита от перебора. Счётчики лежат в базе, поэтому общие для всех процессов и переживают перезапуск.
// По логину: 5 ошибок подряд — пауза 60 секунд. По адресу мягко: около 50 ошибок за 15 минут
// (в больнице у всех сотрудников часто один внешний адрес).
const LOGIN_MAX = 5, LOGIN_PAUSE_MS = 60_000, IP_MAX = 50;

/** После смены пароля по почте счётчик ошибок по логину обнуляется. */
export async function clearLoginFails(login: string) {
  await prisma.loginThrottle.deleteMany({ where: { key: "login:" + login } });
}

/** Проверяет логин и пароль, создаёт сессию и пишет журнал. Единственное место, где это происходит. */
export async function attemptLogin(formData: FormData): Promise<LoginResult> {
  const login = String(formData.get("login") ?? "").trim().slice(0, 64);
  const password = String(formData.get("password") ?? "").slice(0, 128);
  const lk = "login:" + login, ik = "ip:" + (await clientIp());
  const locked = await prisma.loginThrottle.count({ where: { key: { in: [lk, ik] }, until: { gt: new Date() } } });
  if (locked) return { ok: false, reason: "locked" };

  const user = login && password ? await verifyLogin(login, password) : null;
  if (!user) {
    const [n, m] = await Promise.all([bump(lk), bump(ik), audit(null, "LOGIN_FAILED", "user", null, { login })]);
    if (n >= LOGIN_MAX)
      await prisma.loginThrottle.updateMany({ where: { key: lk, n: { gte: LOGIN_MAX } }, data: { n: 0, until: new Date(Date.now() + LOGIN_PAUSE_MS) } });
    if (m >= IP_MAX)
      await prisma.$executeRaw`UPDATE "LoginThrottle" SET "until" = "windowStart" + interval '15 minutes' WHERE "key" = ${ik}`;
    return { ok: false, reason: "1" };
  }
  await Promise.all([clearLoginFails(login), createSession(user.id), audit(user, "LOGIN")]);
  return { ok: true, to: HOME[user.role] };
}
