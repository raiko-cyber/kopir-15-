// Первый вход пациента: больница выдаёт одноразовый код из 8 символов (14 дней, 5 попыток).
// Пациент вводит свой код (P-0123) и код из больницы, задаёт пароль — создаётся его вход.
// В базе только хеши кода и токена. Код не пишется ни в журнал, ни в логи.
import crypto from "node:crypto";
import { Prisma } from "@prisma/client";
import { prisma } from "./db";
import { audit } from "./audit";
import { hashPassword, hashToken, type CurrentUser } from "./auth";
import { normalizeEmail } from "./email";
import { passwordLevel } from "./passwordStrength";
import { bump, clientIp } from "./throttle";

export const INVITE_DAYS = 14;
export const INVITE_ATTEMPTS = 5;      // ошибок с одного адреса за 15 минут
const INVITE_ATTEMPTS_ALL = 100;       // ошибок со всех адресов до общей паузы: 31^8 вариантов так не подобрать
export const INVITE_PAUSE_MS = 15 * 60_000;
const TOKEN_TTL_MS = 15 * 60_000;
// Без похожих символов: нет 0/O, 1/I/L
const ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

function newCode() {
  let s = "";
  for (let i = 0; i < 8; i++) s += ALPHABET[crypto.randomInt(0, ALPHABET.length)];
  return s;
}
/** Код в виде XXXX-XXXX — так его удобнее читать с листка */
export const formatInvite = (c: string) => c.slice(0, 4) + "-" + c.slice(4);
function normalizeInvite(raw: unknown): string | null {
  const c = String(raw ?? "").toUpperCase().replace(/[\s-]/g, "");
  return c.length === 8 && [...c].every((ch) => ALPHABET.includes(ch)) ? c : null;
}
const hashCode = (id: string, code: string) => crypto.createHash("sha256").update(id + ":" + code).digest("hex");

export type Issued = { code: string; patientCode: string; expires: string };

/** Выдать код. Только больница этого пациента и только если у пациента ещё нет входа. Старые коды гаснут. */
export async function issueInvite(user: CurrentUser, patientId: string): Promise<Issued | null> {
  if (user.role !== "HOSPITAL" || !user.organizationId) return null;
  const p = await prisma.patient.findUnique({ where: { id: patientId }, include: { user: { select: { id: true } } } });
  if (!p || p.hospitalId !== user.organizationId || p.user) {
    await audit(user, "DENIED", "invite", patientId);
    return null;
  }
  const code = newCode();
  const id = "pi" + crypto.randomBytes(12).toString("hex");
  const expiresAt = new Date(Date.now() + INVITE_DAYS * 86_400_000);
  await prisma.$transaction([
    prisma.patientInvite.updateMany({ where: { patientId, usedAt: null }, data: { usedAt: new Date() } }),
    prisma.patientInvite.create({ data: { id, patientId, codeHash: hashCode(id, code), expiresAt, createdById: user.id } }),
  ]);
  await audit(user, "INVITE_ISSUED", "patient", patientId, { code: p.code }); // код пациента, не код входа
  return { code: formatInvite(code), patientCode: p.code, expires: expiresAt.toISOString() };
}

async function findPatientForInvite(patientCodeRaw: unknown) {
  const code = String(patientCodeRaw ?? "").trim().toUpperCase().slice(0, 20);
  if (!/^[A-Z0-9-]{3,20}$/.test(code)) return null;
  const p = await prisma.patient.findUnique({ where: { code }, include: { user: { select: { id: true } } } });
  return p && !p.user ? p : null;
}

/**
 * Шаг 1. Верная пара «код пациента + код из больницы» → токен шага «пароль». Иначе null (ответ всегда один).
 * Верный код действует, пока вход не создан: повторный ввод выдаёт новый токен, старый гаснет, счётчик ошибок обнуляется.
 * После 5 ошибок код не сгорает, а этому адресу даётся пауза до 15 минут (в паузе не принимается и верный код).
 * Пауза по адресу, поэтому посторонний, зная только P-0123, не может закрыть пациенту вход.
 */
export async function verifyInvite(patientCodeRaw: unknown, inviteRaw: unknown): Promise<string | null> {
  const code = normalizeInvite(inviteRaw);
  const p = await findPatientForInvite(patientCodeRaw);
  if (!code || !p) return null;
  const now = new Date();
  const rec = await prisma.patientInvite.findFirst({
    where: { patientId: p.id, usedAt: null, expiresAt: { gt: now } },
    orderBy: { createdAt: "desc" },
  });
  if (!rec) return null;
  const mine = "invite:" + rec.id + ":" + (await clientIp());
  if ((await bump(mine)) > INVITE_ATTEMPTS) return null;
  // Атомарно: попытка засчитывается, только если нет общей паузы
  const spent = await prisma.patientInvite.updateMany({
    where: { id: rec.id, usedAt: null, attempts: { lt: INVITE_ATTEMPTS_ALL }, OR: [{ lockedUntil: null }, { lockedUntil: { lte: now } }] },
    data: { attempts: { increment: 1 } },
  });
  if (spent.count === 0) return null;
  const ok = crypto.timingSafeEqual(Buffer.from(hashCode(rec.id, code), "hex"), Buffer.from(rec.codeHash, "hex"));
  if (!ok) {
    // Слишком много ошибок с разных адресов: общая пауза 15 минут, счётчик с нуля (условие атомарное — паузу ставит один запрос)
    await prisma.patientInvite.updateMany({
      where: { id: rec.id, attempts: { gte: INVITE_ATTEMPTS_ALL } },
      data: { attempts: 0, lockedUntil: new Date(Date.now() + INVITE_PAUSE_MS) },
    });
    await audit(null, "INVITE_FAILED", "patient", p.id, { attempt: rec.attempts + 1 });
    return null;
  }
  await prisma.loginThrottle.deleteMany({ where: { key: mine } });
  const token = crypto.randomBytes(32).toString("base64url");
  const done = await prisma.patientInvite.updateMany({
    where: { id: rec.id, usedAt: null },
    data: { verifiedAt: new Date(), tokenHash: hashToken(token), attempts: 0, lockedUntil: null }, // старый токен заменён
  });
  return done.count ? token : null;
}

async function findToken(token: string | undefined) {
  if (!token) return null;
  const rec = await prisma.patientInvite.findUnique({
    where: { tokenHash: hashToken(token) },
    include: { patient: { include: { user: { select: { id: true } } } } },
  });
  if (!rec || rec.usedAt || !rec.verifiedAt || Date.now() - rec.verifiedAt.getTime() > TOKEN_TTL_MS || rec.patient.user) return null;
  return rec;
}

export async function inviteTokenValid(token: string | undefined) {
  return (await findToken(token))?.patient.code ?? null;
}

export type ActivateResult = { ok: true; userId: string } | { ok: false; reason: "weak" | "email" | "expired" };

/** Шаг 2. Пароль (и почта по желанию) → вход пациента. Код гаснет. */
export async function activatePatient(token: string | undefined, passwordRaw: unknown, emailRaw: unknown): Promise<ActivateResult> {
  const rec = await findToken(token);
  if (!rec) return { ok: false, reason: "expired" };
  const password = String(passwordRaw ?? "");
  const level = passwordLevel(password);
  if (password.length > 128 || level === "short" || level === "common") return { ok: false, reason: "weak" };
  const emailIn = String(emailRaw ?? "").trim();
  const email = emailIn ? normalizeEmail(emailIn) : null;
  if (emailIn && !email) return { ok: false, reason: "email" };
  const passwordHash = await hashPassword(password);
  try {
    const user = await prisma.$transaction(async (tx) => {
      const c = await tx.patientInvite.updateMany({ where: { id: rec.id, usedAt: null }, data: { usedAt: new Date() } });
      if (!c.count) return null;
      const u = await tx.user.create({ data: { login: rec.patient.code, role: "PATIENT", patientId: rec.patientId, passwordHash, email } });
      await tx.patientInvite.updateMany({ where: { patientId: rec.patientId, usedAt: null }, data: { usedAt: new Date() } });
      return u;
    });
    if (!user) return { ok: false, reason: "expired" };
    await audit(user, "PATIENT_ACTIVATED", "patient", rec.patientId, { email: email ? "set" : "none" });
    return { ok: true, userId: user.id };
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
      return { ok: false, reason: String(e.meta?.target ?? "").includes("email") ? "email" : "expired" };
    }
    throw e;
  }
}
