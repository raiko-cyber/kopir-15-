"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { requireRole } from "@/lib/access";
import { audit } from "@/lib/audit";
import { loadPatientOr403 } from "@/lib/patientAccess";
import { STATUS_ORDER, canTransition, type Status } from "@/lib/rules";
import { almatyMoment, parseAlmatyDateTime } from "@/lib/dates";

const str = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();
function back(id: string, q: string): never {
  redirect("/clinic/patients/" + encodeURIComponent(id) + "?" + q);
}
function done(id: string): never {
  revalidatePath("/clinic");
  revalidatePath("/hospital");
  back(id, "ok=1");
}

function validAppointment(at: Date | null, discharge: Date) {
  if (!at) return false;
  const now = Date.now();
  // Не раньше выписки, не раньше текущего времени (минута запаса на заполнение формы), не позже 60 дней
  return at >= almatyMoment(discharge, 0) && at.getTime() >= now - 60_000 && at.getTime() <= now + 60 * 86_400_000;
}

/** Смена статуса — только на следующий по порядку */
export async function advanceStatus(fd: FormData) {
  const user = await requireRole("CLINIC");
  const id = str(fd, "patientId");
  const p = await loadPatientOr403(user, id, "manage");
  const to = str(fd, "to") as Status;
  if (!STATUS_ORDER.includes(to) || !canTransition(p.status, to)) back(id, "err=err.transition");

  const data: { status: Status; appointmentAt?: Date; registeredAt?: Date } = { status: to };
  if (to === "APPOINTED") {
    const at = parseAlmatyDateTime(str(fd, "appointmentAt"));
    if (!validAppointment(at, p.dischargeDate)) back(id, "err=err.appointment");
    data.appointmentAt = at!;
  }
  if (to === "REGISTERED") data.registeredAt = new Date();

  // Условное обновление: если статус уже поменял кто-то другой — ничего не меняем
  const ok = await prisma.$transaction(async (tx) => {
    const r = await tx.patient.updateMany({ where: { id, status: p.status }, data });
    if (r.count !== 1) return false;
    await tx.statusChange.create({ data: { patientId: id, fromStatus: p.status, toStatus: to, userId: user.id } });
    return true;
  });
  if (!ok) back(id, "err=err.transition");
  await audit(user, "UPDATE", "patient", id, { status: { from: p.status, to }, appointmentAt: data.appointmentAt?.toISOString() });
  done(id);
}

export async function reschedule(fd: FormData) {
  const user = await requireRole("CLINIC");
  const id = str(fd, "patientId");
  const p = await loadPatientOr403(user, id, "manage");
  if (p.status !== "APPOINTED") back(id, "err=err.transition");
  const at = parseAlmatyDateTime(str(fd, "appointmentAt"));
  if (!validAppointment(at, p.dischargeDate)) back(id, "err=err.appointment");
  await prisma.patient.update({ where: { id }, data: { appointmentAt: at! } });
  await audit(user, "UPDATE", "patient", id, { appointmentAt: at!.toISOString() });
  done(id);
}

export async function addComment(fd: FormData) {
  const user = await requireRole("CLINIC");
  const id = str(fd, "patientId");
  await loadPatientOr403(user, id, "manage");
  const text = str(fd, "text");
  if (text.length < 3 || text.length > 1000) back(id, "err=err.comment");
  const c = await prisma.clinicComment.create({ data: { patientId: id, userId: user.id, text } });
  await audit(user, "CREATE", "comment", c.id, { patientId: id });
  done(id);
}

/** Снять отметку «стало хуже» — только врач своей поликлиники и только с комментарием */
export async function clearWorseFlag(fd: FormData) {
  const user = await requireRole("CLINIC");
  const id = str(fd, "patientId");
  const p = await loadPatientOr403(user, id, "manage");
  const comment = str(fd, "comment");
  if (comment.length < 3 || comment.length > 1000) back(id, "err=err.comment");
  if (!p.worseFlag) back(id, "err=err.noFlag");
  await prisma.$transaction([
    prisma.patient.update({ where: { id }, data: { worseFlag: false, worseFlagAt: null } }),
    prisma.worseFlagEvent.create({ data: { patientId: id, action: "CLEARED", userId: user.id, comment } }),
  ]);
  await audit(user, "UPDATE", "patient", id, { worseFlag: "cleared" });
  done(id);
}
