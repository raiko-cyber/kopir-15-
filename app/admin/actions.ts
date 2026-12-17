"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { Prisma, type OrgType, type Role } from "@prisma/client";
import { prisma } from "@/lib/db";
import { requireRole } from "@/lib/access";
import { audit } from "@/lib/audit";
import { hashPassword } from "@/lib/auth";
import { normalizeEmail, SHARED_LOGINS } from "@/lib/email";

const str = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();
const ROLES: Role[] = ["HOSPITAL", "CLINIC", "PATIENT", "CENTER", "UNIVERSITY", "ADMIN"];
const ORG_TYPES: OrgType[] = ["HOSPITAL", "CLINIC", "CENTER", "UNIVERSITY", "ADMIN"];
function go(tab: string, q: string): never {
  revalidatePath("/admin");
  redirect("/admin?tab=" + tab + "&" + q);
}

export async function createUser(fd: FormData) {
  const admin = await requireRole("ADMIN");
  const role = str(fd, "role") as Role;
  const password = String(fd.get("password") ?? "");
  if (!ROLES.includes(role)) go("users", "err=aerr.generic");
  if (password.length < 8 || password.length > 128) go("users", "err=aerr.password");
  let login = str(fd, "login");
  const emailRaw = str(fd, "email");
  const email = emailRaw ? normalizeEmail(emailRaw) : null;
  if (emailRaw && !email) go("users", "err=aerr.email");
  let organizationId: string | null = null;
  let patientId: string | null = null;
  if (role === "PATIENT") {
    const code = str(fd, "patientCode").toUpperCase();
    const p = code ? await prisma.patient.findUnique({ where: { code }, include: { user: true } }) : null;
    if (!p || p.user) go("users", "err=aerr.patient");
    patientId = p.id;
    login = p.code; // пациент входит по своему коду
  } else {
    if (!/^[A-Za-z0-9._-]{3,32}$/.test(login)) go("users", "err=aerr.login");
    const org = await prisma.organization.findUnique({ where: { id: str(fd, "organizationId") } });
    if (!org || org.type !== role) go("users", "err=aerr.org"); // тип организации = роль
    organizationId = org.id;
  }
  if (email && SHARED_LOGINS.has(login)) go("users", "err=aerr.shared");
  try {
    const u = await prisma.user.create({
      data: { login, role, organizationId, patientId, email, passwordHash: await hashPassword(password) },
    });
    await audit(admin, "CREATE", "user", u.id, { login, role, email: email ? "set" : "none" });
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002")
      go("users", String(e.meta?.target ?? "").includes("email") ? "err=aerr.emailTaken" : "err=aerr.loginTaken");
    throw e;
  }
  go("users", "ok=1");
}

/** Администратор задаёт новый пароль. Все входы этого пользователя сбрасываются. */
export async function resetPassword(fd: FormData) {
  const admin = await requireRole("ADMIN");
  const id = str(fd, "userId");
  const password = String(fd.get("password") ?? "");
  if (password.length < 8 || password.length > 128) go("users", "err=aerr.password");
  const u = await prisma.user.findUnique({ where: { id } });
  if (!u) go("users", "err=aerr.generic");
  await prisma.$transaction([
    prisma.user.update({ where: { id }, data: { passwordHash: await hashPassword(password) } }),
    prisma.session.deleteMany({ where: { userId: id } }),
    prisma.passwordResetCode.updateMany({ where: { userId: id, usedAt: null }, data: { usedAt: new Date() } }), // коды по почте гаснут
  ]);
  await audit(admin, "UPDATE", "user", id, { login: u.login, password: "reset" }); // сам пароль в журнал не пишем
  go("users", "ok=1");
}

/** Почта для восстановления пароля. Пустое поле — убрать почту. У общих демо-аккаунтов почты нет. */
export async function setEmail(fd: FormData) {
  const admin = await requireRole("ADMIN");
  const id = str(fd, "userId");
  const raw = str(fd, "email");
  const email = raw ? normalizeEmail(raw) : null;
  if (raw && !email) go("users", "err=aerr.email");
  const u = await prisma.user.findUnique({ where: { id } });
  if (!u) go("users", "err=aerr.generic");
  if (email && SHARED_LOGINS.has(u.login)) go("users", "err=aerr.shared");
  try {
    await prisma.$transaction([
      prisma.user.update({ where: { id }, data: { email } }),
      prisma.passwordResetCode.updateMany({ where: { userId: id, usedAt: null }, data: { usedAt: new Date() } }), // коды на старую почту гаснут
    ]);
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") go("users", "err=aerr.emailTaken");
    throw e;
  }
  await audit(admin, "UPDATE", "user", id, { login: u.login, email: email ? "set" : "cleared" }); // саму почту в журнал не пишем
  go("users", "ok=1");
}

export async function toggleActive(fd: FormData) {
  const admin = await requireRole("ADMIN");
  const id = str(fd, "userId");
  if (id === admin.id) go("users", "err=aerr.self");
  const u = await prisma.user.findUnique({ where: { id } });
  if (!u) go("users", "err=aerr.generic");
  await prisma.$transaction([
    prisma.user.update({ where: { id }, data: { isActive: !u.isActive } }),
    prisma.session.deleteMany({ where: { userId: id } }),
  ]);
  await audit(admin, "UPDATE", "user", id, { login: u.login, isActive: !u.isActive });
  go("users", "ok=1");
}

export async function createOrg(fd: FormData) {
  const admin = await requireRole("ADMIN");
  const type = str(fd, "type") as OrgType;
  const nameRu = str(fd, "nameRu"), nameKk = str(fd, "nameKk");
  if (!ORG_TYPES.includes(type)) go("orgs", "err=aerr.generic");
  if ([nameRu, nameKk].some((n) => n.length < 3 || n.length > 120)) go("orgs", "err=aerr.name");
  const o = await prisma.organization.create({ data: { type, nameRu, nameKk } });
  await audit(admin, "CREATE", "organization", o.id, { type, nameRu });
  go("orgs", "ok=1");
}

export async function renameOrg(fd: FormData) {
  const admin = await requireRole("ADMIN");
  const id = str(fd, "orgId");
  const nameRu = str(fd, "nameRu"), nameKk = str(fd, "nameKk");
  if ([nameRu, nameKk].some((n) => n.length < 3 || n.length > 120)) go("orgs", "err=aerr.name");
  await prisma.organization.update({ where: { id }, data: { nameRu, nameKk } });
  await audit(admin, "UPDATE", "organization", id, { nameRu, nameKk });
  go("orgs", "ok=1");
}
