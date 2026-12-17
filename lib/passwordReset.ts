// Восстановление пароля по почте: код из 6 цифр → токен → новый пароль.
// В базе только хеши кода и токена. Код не пишется ни в журнал, ни в логи сервера.
import crypto from "node:crypto";
import { prisma } from "./db";
import { audit } from "./audit";
import { hashPassword, hashToken } from "./auth";
import { clearLoginFails } from "./login";
import { normalizeEmail, SHARED_LOGINS } from "./email";
import { passwordLevel } from "./passwordStrength";
import { sendMail } from "./mail";

export const CODE_TTL_MIN = 10;
export const MAX_ATTEMPTS = 5;
export const RESEND_SEC = 60;
const PER_USER_PER_DAY = 5;
const TOKEN_TTL_MS = 15 * 60_000;
const DAY_MS = 86_400_000;

/** Сколько писем с кодом сервис отправляет за сутки всем вместе (у Brevo бесплатно 300 в день). */
function dailyLimit() {
  const n = Number(process.env.MAIL_DAILY_LIMIT);
  return Number.isInteger(n) && n > 0 ? n : 100;
}

const hashCode = (id: string, code: string) => crypto.createHash("sha256").update(id + ":" + code).digest("hex");

async function findUser(email: string | null) {
  if (!email) return null;
  const u = await prisma.user.findUnique({ where: { email } });
  return u && u.isActive && !SHARED_LOGINS.has(u.login) ? u : null;
}

function resetMail(to: string, code: string) {
  const subject = "Bridge 15: код для восстановления пароля";
  const text = [
    "Код для восстановления пароля: " + code,
    "Код действует " + CODE_TTL_MIN + " минут. Никому его не сообщайте.",
    "Если вы не запрашивали код, просто удалите это письмо. Пароль не изменится.",
    "",
    "Құпиясөзді қалпына келтіру коды: " + code,
    "Код " + CODE_TTL_MIN + " минут жарамды. Оны ешкімге айтпаңыз.",
    "Егер кодты сұрамаған болсаңыз, хатты өшіріңіз. Құпиясөз өзгермейді.",
    "",
    "Bridge 15 (Көпір 15)",
  ].join("\n");
  const html = `<div style="font-family:Arial,sans-serif;font-size:16px;color:#134653">
<p>Код для восстановления пароля:</p>
<p style="font-size:30px;font-weight:bold;letter-spacing:6px;margin:8px 0">${code}</p>
<p>Код действует ${CODE_TTL_MIN} минут. Никому его не сообщайте.<br>Если вы не запрашивали код, просто удалите это письмо. Пароль не изменится.</p>
<hr style="border:0;border-top:1px solid #d5e9ee">
<p>Құпиясөзді қалпына келтіру коды: <b>${code}</b><br>Код ${CODE_TTL_MIN} минут жарамды. Оны ешкімге айтпаңыз.<br>Егер кодты сұрамаған болсаңыз, хатты өшіріңіз. Құпиясөз өзгермейді.</p>
<p style="color:#5f8b96">Bridge 15 (Көпір 15)</p></div>`;
  return { to, subject, text, html };
}

/**
 * Шаг 1. Высылает код, если такая почта есть. Снаружи результат не виден:
 * ответ одинаковый и для чужой почты, и при паузе 60 секунд, и при дневном лимите.
 */
export async function requestResetCode(emailRaw: unknown): Promise<void> {
  const user = await findUser(normalizeEmail(emailRaw));
  if (!user?.email) return;
  const email = user.email;
  type Outcome = { code: string } | { limit: "user" | "all" } | null;
  let outcome: Outcome;
  try {
    // Пауза, лимиты и создание кода — под одной блокировкой: одновременные запросы идут по очереди,
    // поэтому из пачки запросов письмо получает только первый
    outcome = await prisma.$transaction(async (tx): Promise<Outcome> => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(150015)`;
      const now = Date.now(), dayAgo = new Date(now - DAY_MS);
      const last = await tx.passwordResetCode.findFirst({ where: { userId: user.id }, orderBy: { createdAt: "desc" } });
      if (last && now - last.createdAt.getTime() < RESEND_SEC * 1000) return null;
      const userDay = await tx.passwordResetCode.count({ where: { userId: user.id, createdAt: { gt: dayAgo } } });
      if (userDay >= PER_USER_PER_DAY) return { limit: "user" };
      const allDay = await tx.passwordResetCode.count({ where: { createdAt: { gt: dayAgo } } });
      if (allDay >= dailyLimit()) return { limit: "all" };
      const code = String(crypto.randomInt(0, 1_000_000)).padStart(6, "0");
      const id = "rc" + crypto.randomBytes(12).toString("hex");
      await tx.passwordResetCode.updateMany({ where: { userId: user.id, usedAt: null }, data: { usedAt: new Date() } }); // старые коды гаснут
      await tx.passwordResetCode.create({ data: { id, userId: user.id, codeHash: hashCode(id, code), expiresAt: new Date(now + CODE_TTL_MIN * 60_000) } });
      return { code };
    }, { maxWait: 10_000, timeout: 10_000 });
  } catch (e) {
    console.error("Восстановление пароля: запрос кода не удался", (e as Error).name);
    return;
  }
  if (!outcome) return;
  if ("limit" in outcome) {
    await audit(user, "RESET_LIMIT", "user", user.id, { scope: outcome.limit });
    return;
  }
  await audit(user, "RESET_REQUEST", "user", user.id);
  // Письмо — после транзакции и в фоне: время ответа не должно выдавать, есть ли такая почта
  void sendMail(resetMail(email, outcome.code)).then((ok) => { if (!ok) return audit(user, "RESET_MAIL_FAILED", "user", user.id); });
  void prisma.passwordResetCode.deleteMany({ where: { createdAt: { lt: new Date(Date.now() - 2 * DAY_MS) } } }).catch(() => {});
}

/** Шаг 2. Верный код → одноразовый токен для шага «новый пароль». Иначе null. Не больше 5 попыток на код. */
export async function verifyResetCode(emailRaw: unknown, codeRaw: unknown): Promise<string | null> {
  const code = String(codeRaw ?? "").replace(/\s/g, "");
  if (!/^\d{6}$/.test(code)) return null;
  const user = await findUser(normalizeEmail(emailRaw));
  if (!user) return null;
  const rec = await prisma.passwordResetCode.findFirst({
    where: { userId: user.id, usedAt: null, verifiedAt: null, expiresAt: { gt: new Date() } },
    orderBy: { createdAt: "desc" },
  });
  if (!rec) return null;
  // Сначала списываем попытку (атомарно), потом сравниваем — параллельные запросы лимит не обойдут
  const spent = await prisma.passwordResetCode.updateMany({
    where: { id: rec.id, attempts: { lt: MAX_ATTEMPTS }, usedAt: null, verifiedAt: null },
    data: { attempts: { increment: 1 } },
  });
  if (spent.count === 0) return null;
  const ok = crypto.timingSafeEqual(Buffer.from(hashCode(rec.id, code), "hex"), Buffer.from(rec.codeHash, "hex"));
  if (!ok) {
    await audit(user, "RESET_CODE_FAILED", "user", user.id, { attempt: rec.attempts + 1 });
    return null;
  }
  const token = crypto.randomBytes(32).toString("base64url");
  const done = await prisma.passwordResetCode.updateMany({
    where: { id: rec.id, usedAt: null, verifiedAt: null },
    data: { verifiedAt: new Date(), tokenHash: hashToken(token) },
  });
  return done.count ? token : null;
}

/** Есть ли действующий токен (чтобы показать шаг 3). */
export async function resetTokenValid(token: string | undefined): Promise<boolean> {
  return !!(await findToken(token));
}

async function findToken(token: string | undefined) {
  if (!token) return null;
  const rec = await prisma.passwordResetCode.findUnique({ where: { tokenHash: hashToken(token) }, include: { user: true } });
  if (!rec || rec.usedAt || !rec.verifiedAt || Date.now() - rec.verifiedAt.getTime() > TOKEN_TTL_MS) return null;
  if (!rec.user.isActive || SHARED_LOGINS.has(rec.user.login)) return null;
  return rec;
}

/** Шаг 3. Новый пароль; все старые сессии пользователя завершаются, в журнал — запись без пароля. */
export async function completeReset(token: string | undefined, passwordRaw: unknown): Promise<"ok" | "weak" | "expired"> {
  const rec = await findToken(token);
  if (!rec) return "expired";
  const password = String(passwordRaw ?? "");
  const level = passwordLevel(password);
  if (password.length > 128 || level === "short" || level === "common") return "weak";
  const passwordHash = await hashPassword(password);
  const changed = await prisma.$transaction(async (tx) => {
    const c = await tx.passwordResetCode.updateMany({ where: { id: rec.id, usedAt: null }, data: { usedAt: new Date() } });
    if (!c.count) return false;
    await tx.user.update({ where: { id: rec.userId }, data: { passwordHash } });
    const s = await tx.session.deleteMany({ where: { userId: rec.userId } });
    await tx.passwordResetCode.updateMany({ where: { userId: rec.userId, usedAt: null }, data: { usedAt: new Date() } });
    return s.count + 1;
  });
  if (!changed) return "expired";
  await clearLoginFails(rec.user.login);
  await audit(rec.user, "PASSWORD_RESET", "user", rec.userId, { via: "email", sessionsClosed: changed - 1 });
  return "ok";
}
