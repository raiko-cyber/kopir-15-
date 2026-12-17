import { cookies } from "next/headers";
import { cache } from "react";
import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import { prisma } from "./db";

const COOKIE = "k15_session";
const TTL_HOURS = 8;
// Хеш-пустышка: сравниваем даже для несуществующего логина, чтобы время ответа не выдавало логины.
const DUMMY_HASH = bcrypt.hashSync("dummy-password-for-timing", 10);

export function hashToken(token: string) {
  return crypto.createHash("sha256").update(token).digest("hex");
}

export async function hashPassword(pw: string) {
  return bcrypt.hash(pw, 10);
}

export async function verifyLogin(login: string, password: string) {
  const user = await prisma.user.findUnique({ where: { login } });
  const ok = await bcrypt.compare(password, user?.passwordHash ?? DUMMY_HASH);
  if (!user || !ok || !user.isActive) return null;
  return user;
}

export async function createSession(userId: string) {
  const token = crypto.randomBytes(32).toString("base64url");
  const now = new Date();
  await Promise.all([
    prisma.session.create({
      data: { userId, tokenHash: hashToken(token), expiresAt: new Date(now.getTime() + TTL_HOURS * 3_600_000) },
    }),
    // Заодно убираем истёкшие сессии и старые счётчики ошибок входа
    prisma.session.deleteMany({ where: { expiresAt: { lt: now } } }),
    prisma.loginThrottle.deleteMany({ where: { windowStart: { lt: new Date(now.getTime() - 86_400_000) }, OR: [{ until: null }, { until: { lt: now } }] } }),
  ]);
  (await cookies()).set(COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.COOKIE_SECURE === "true",
    path: "/",
    maxAge: TTL_HOURS * 3600,
  });
}

export async function destroySession() {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (token) await prisma.session.deleteMany({ where: { tokenHash: hashToken(token) } });
  jar.delete(COOKIE);
}

/** Текущий пользователь по cookie. Проверяется на сервере при каждом запросе. */
export const getCurrentUser = cache(async () => {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  const s = await prisma.session.findUnique({
    where: { tokenHash: hashToken(token) },
    include: { user: { include: { organization: true } } },
  });
  if (!s || s.expiresAt < new Date() || !s.user.isActive) return null;
  return s.user;
});

export type CurrentUser = NonNullable<Awaited<ReturnType<typeof getCurrentUser>>>;
