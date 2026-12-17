"use server";
import { redirect } from "next/navigation";
import { createSession, verifyLogin } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { HOME } from "@/lib/permissions";
import { prisma } from "@/lib/db";

// Простая защита от перебора: 5 неудачных попыток на логин — пауза 60 секунд.
const fails = new Map<string, { n: number; until: number }>();

// Демо-вход по кнопке: только стационар и поликлиника. Пароль не нужен и на клиент не попадает.
// Администратор, центр, вуз и пациент кнопкой не входят. Выключить: DEMO_LOGIN=false в .env.
const DEMO_USERS: Record<string, string> = { hospital: "hospital1", clinic: "clinic1" };

export async function demoLoginAction(formData: FormData) {
  if (process.env.DEMO_LOGIN === "false") redirect("/login?error=1");
  const login = DEMO_USERS[String(formData.get("demo") ?? "")];
  if (!login) redirect("/login?error=1");
  const user = await prisma.user.findUnique({ where: { login } });
  if (!user || !user.isActive || (user.role !== "HOSPITAL" && user.role !== "CLINIC")) redirect("/login?error=1");
  await createSession(user.id);
  await audit(user, "LOGIN", "demo", null, { demo: true });
  redirect(HOME[user.role]);
}

export async function loginAction(formData: FormData) {
  const login = String(formData.get("login") ?? "").trim().slice(0, 64);
  const password = String(formData.get("password") ?? "").slice(0, 128);
  const f = fails.get(login);
  if (f && f.until > Date.now()) redirect("/login?error=locked");

  const user = login && password ? await verifyLogin(login, password) : null;
  if (!user) {
    const n = (f?.n ?? 0) + 1;
    fails.set(login, { n: n >= 5 ? 0 : n, until: n >= 5 ? Date.now() + 60_000 : 0 });
    await audit(null, "LOGIN_FAILED", "user", null, { login });
    redirect("/login?error=1");
  }
  fails.delete(login);
  await createSession(user.id);
  await audit(user, "LOGIN");
  redirect(HOME[user.role]);
}
