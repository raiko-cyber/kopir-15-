import { redirect } from "next/navigation";
import { getCurrentUser, type CurrentUser } from "./auth";
import { audit } from "./audit";
import type { RoleName } from "./permissions";

export async function requireUser(): Promise<CurrentUser> {
  const u = await getCurrentUser();
  if (!u) redirect("/login");
  return u;
}

/** Проверка роли на сервере. Чужая роль — запись в журнал и экран «Нет доступа». */
export async function requireRole(...roles: RoleName[]): Promise<CurrentUser> {
  const u = await requireUser();
  if (!roles.includes(u.role)) {
    await audit(u, "DENIED", "route", null, { need: roles });
    redirect("/forbidden");
  }
  return u;
}
