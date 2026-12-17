"use server";
import { redirect } from "next/navigation";
import { createSession } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { attemptLogin } from "@/lib/login";
import { HOME } from "@/lib/permissions";
import { prisma } from "@/lib/db";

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

/** Запасной путь: форма работает и без JavaScript. С ним вход идёт через /login/enter. */
export async function loginAction(formData: FormData) {
  const r = await attemptLogin(formData);
  redirect(r.ok ? r.to : "/login?error=" + r.reason);
}
