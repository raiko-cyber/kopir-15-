"use server";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { createSession } from "@/lib/auth";
import { activatePatient, verifyInvite } from "@/lib/patientInvite";

const TOKEN = "k15_first_token";
const opts = (maxAge: number) => ({ httpOnly: true, sameSite: "lax" as const, secure: process.env.COOKIE_SECURE === "true", path: "/login/first", maxAge });

async function atLeast<T>(ms: number, p: Promise<T>): Promise<T> {
  const [r] = await Promise.all([p, new Promise((f) => setTimeout(f, ms))]);
  return r;
}

export async function firstCodeAction(fd: FormData) {
  const token = await atLeast(500, verifyInvite(fd.get("patientCode"), fd.get("invite")));
  if (!token) redirect("/login/first?error=code");
  (await cookies()).set(TOKEN, token, opts(15 * 60));
  redirect("/login/first/password");
}

export async function firstPasswordAction(fd: FormData) {
  const jar = await cookies();
  const r = await activatePatient(jar.get(TOKEN)?.value, fd.get("password"), fd.get("email"));
  if (!r.ok && r.reason !== "expired") redirect("/login/first/password?error=" + r.reason);
  jar.set(TOKEN, "", opts(0));
  if (!r.ok) redirect("/login/first?error=expired");
  await createSession(r.userId);
  redirect("/patient?welcome=1");
}
