"use server";
import { revalidatePath } from "next/cache";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { requireRole } from "@/lib/access";
import { audit } from "@/lib/audit";
import { addDays, dateOnly, todayAlmaty } from "@/lib/dates";
import { issueInvite, type Issued } from "@/lib/patientInvite";
import { looksPersonal } from "@/lib/personal";

export type TransferState = { ok?: string; error?: string; values?: Record<string, string>; invite?: Issued | null; patientId?: string };
const DIAGS = ["MI", "STROKE", "T2DM"] as const;

export async function transferPatient(_prev: TransferState, fd: FormData): Promise<TransferState> {
  const user = await requireRole("HOSPITAL"); // права проверяются на сервере
  const values = {
    code: String(fd.get("code") ?? "").trim().toUpperCase().slice(0, 40),
    diagnosis: String(fd.get("diagnosis") ?? ""),
    dischargeDate: String(fd.get("dischargeDate") ?? ""),
    clinicId: String(fd.get("clinicId") ?? ""),
    recommendations: String(fd.get("recommendations") ?? "").trim().slice(0, 4000),
    doctorVerified: fd.get("doctorVerified") === "on" ? "on" : "",
  };
  const fail = (error: string): TransferState => ({ error, values });

  if (/\d{12}/.test(values.code)) return fail("err.codeIin");
  if (!/^[A-Z0-9-]{3,20}$/.test(values.code)) return fail("err.code");
  if (!DIAGS.includes(values.diagnosis as (typeof DIAGS)[number])) return fail("err.diagnosis");
  let discharge: Date;
  try { discharge = dateOnly(values.dischargeDate); } catch { return fail("err.date"); }
  const today = todayAlmaty();
  if (discharge > today || discharge < addDays(today, -30)) return fail("err.date");
  const clinic = values.clinicId
    ? await prisma.organization.findFirst({ where: { id: values.clinicId, type: "CLINIC" } })
    : null;
  if (!clinic) return fail("err.clinic");
  if (values.recommendations.length < 5 || values.recommendations.length > 2000) return fail("err.rec");
  if (looksPersonal(values.recommendations)) return fail("err.recPersonal");
  if (values.doctorVerified !== "on") return fail("err.verified");

  let patientId: string;
  try {
    const p = await prisma.$transaction(async (tx) => {
      const p = await tx.patient.create({
        data: {
          code: values.code, diagnosis: values.diagnosis as (typeof DIAGS)[number], dischargeDate: discharge,
          hospitalId: user.organizationId!, clinicId: clinic.id, recommendations: values.recommendations,
          doctorVerified: true, status: "TRANSFERRED", createdById: user.id,
        },
      });
      await tx.statusChange.create({ data: { patientId: p.id, toStatus: "TRANSFERRED", userId: user.id } });
      return p;
    });
    await audit(user, "CREATE", "patient", p.id, { code: p.code, clinicId: clinic.id });
    patientId = p.id;
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") return fail("err.codeTaken");
    console.error(e);
    return fail("err.generic");
  }
  // Одноразовый код первого входа: показывается больнице один раз, в базе только хеш
  // Если код не создался, передача всё равно успешна: больница выдаст код кнопкой «Выдать новый код»
  let invite: Issued | null = null;
  try { invite = await issueInvite(user, patientId); } catch (e) { console.error("invite failed", e); }
  revalidatePath("/hospital");
  revalidatePath("/clinic");
  return { ok: values.code, invite, patientId };
}

export type InviteState = { invite?: Issued | null; error?: string };

/** «Выдать новый код»: старый код гаснет. Только своя больница и только пока у пациента нет входа. */
export async function newInvite(_prev: InviteState, fd: FormData): Promise<InviteState> {
  const user = await requireRole("HOSPITAL");
  const invite = await issueInvite(user, String(fd.get("patientId") ?? ""));
  if (!invite) return { error: "inv.errIssue" };
  revalidatePath("/hospital");
  return { invite };
}
