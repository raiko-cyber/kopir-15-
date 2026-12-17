"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { requireRole } from "@/lib/access";
import { audit } from "@/lib/audit";
import { todayAlmaty, almatyMoment } from "@/lib/dates";

const MAX_PER_DAY = 10;

function yesNo(fd: FormData, k: string): boolean | null {
  const v = String(fd.get(k) ?? "");
  return v === "yes" ? true : v === "no" ? false : null;
}

/** Опрос пациента. Пациент берётся из сессии, а не из формы: ответить за другого нельзя. */
export async function submitSurvey(fd: FormData) {
  const user = await requireRole("PATIENT");
  const patientId = user.patientId;
  if (!patientId) redirect("/forbidden");

  const gotMedicine = yesNo(fd, "gotMedicine");
  const knowsDate = yesNo(fd, "knowsDate");
  const feltWorse = yesNo(fd, "feltWorse");
  if (gotMedicine === null || knowsDate === null || feltWorse === null) redirect("/patient?err=perr.answer");

  const since = almatyMoment(todayAlmaty(), 0);
  const today = await prisma.surveyResponse.count({ where: { patientId, at: { gte: since } } });
  if (today >= MAX_PER_DAY) redirect("/patient?err=perr.tooMany");

  await prisma.$transaction(async (tx) => {
    await tx.surveyResponse.create({ data: { patientId, gotMedicine, knowsDate, feltWorse } });
    if (feltWorse) {
      // Отметку ставим один раз; если она уже стоит — не дублируем событие
      const r = await tx.patient.updateMany({ where: { id: patientId, worseFlag: false }, data: { worseFlag: true, worseFlagAt: new Date() } });
      if (r.count === 1) await tx.worseFlagEvent.create({ data: { patientId, action: "RAISED" } });
    }
  });
  await audit(user, "CREATE", "survey", patientId, { gotMedicine, knowsDate, feltWorse });
  revalidatePath("/clinic");
  redirect("/patient?ok=1" + (feltWorse ? "&worse=1" : ""));
}
