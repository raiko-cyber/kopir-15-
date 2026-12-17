"use server";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { destroySession, getCurrentUser } from "@/lib/auth";
import { audit } from "@/lib/audit";

export async function setLang(formData: FormData) {
  const lang = formData.get("lang") === "kk" ? "kk" : "ru";
  (await cookies()).set("lang", lang, { path: "/", maxAge: 365 * 24 * 3600, sameSite: "lax" });
  revalidatePath("/", "layout");
}

export async function logout() {
  const u = await getCurrentUser();
  if (u) await audit(u, "LOGOUT");
  await destroySession();
  redirect("/login");
}
