"use server";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { normalizeEmail } from "@/lib/email";
import { completeReset, requestResetCode, verifyResetCode } from "@/lib/passwordReset";

// Почта и токен живут в httpOnly-cookie только для страниц /login/forgot, в адресе их нет.
const EMAIL = "k15_reset_email", SENT = "k15_reset_sent", TOKEN = "k15_reset_token";
const opts = (maxAge: number) => ({ httpOnly: true, sameSite: "lax" as const, secure: process.env.COOKIE_SECURE === "true", path: "/login/forgot", maxAge });

// Одинаковое время ответа, есть такая почта или нет
async function atLeast<T>(ms: number, p: Promise<T>): Promise<T> {
  const [r] = await Promise.all([p, new Promise((f) => setTimeout(f, ms))]);
  return r;
}

async function sendCode(email: string) {
  await atLeast(700, requestResetCode(email));
  const jar = await cookies();
  jar.set(EMAIL, email, opts(30 * 60));
  jar.set(SENT, String(Date.now()), opts(30 * 60));
}

export async function requestCodeAction(fd: FormData) {
  const email = normalizeEmail(fd.get("email"));
  if (!email) redirect("/login/forgot?error=email");
  await sendCode(email);
  redirect("/login/forgot/code");
}

export async function resendCodeAction() {
  const email = normalizeEmail((await cookies()).get(EMAIL)?.value);
  if (!email) redirect("/login/forgot");
  await sendCode(email);
  redirect("/login/forgot/code?sent=1");
}

export async function verifyCodeAction(fd: FormData) {
  const jar = await cookies();
  const email = jar.get(EMAIL)?.value;
  if (!email) redirect("/login/forgot");
  const token = await atLeast(400, verifyResetCode(email, fd.get("code")));
  if (!token) redirect("/login/forgot/code?error=code");
  jar.set(TOKEN, token, opts(15 * 60));
  redirect("/login/forgot/new");
}

export async function setPasswordAction(fd: FormData) {
  const jar = await cookies();
  const r = await completeReset(jar.get(TOKEN)?.value, fd.get("password"));
  if (r === "weak") redirect("/login/forgot/new?error=weak");
  for (const name of [TOKEN, ...(r === "ok" ? [EMAIL, SENT] : [])]) jar.set(name, "", opts(0));
  redirect(r === "ok" ? "/login?reset=1" : "/login/forgot?error=expired");
}
