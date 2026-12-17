"use server";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireRole } from "@/lib/access";
import { audit } from "@/lib/audit";

export async function answerTask(fd: FormData) {
  const user = await requireRole("UNIVERSITY");
  const caseId = String(fd.get("caseId") ?? "");
  const answer = String(fd.get("answer") ?? "");
  const tc = await prisma.trainingCase.findUnique({ where: { id: caseId } });
  if (!tc) redirect("/university?err=uerr.task");
  const labels = (tc.cases as { label: string }[]).map((c) => c.label);
  if (!labels.includes(answer)) redirect("/university?err=uerr.answer#task-" + tc.order);
  const isCorrect = answer === tc.correctLabel; // проверка только на сервере
  await prisma.trainingAttempt.create({ data: { userId: user.id, caseId, answer, isCorrect } });
  await audit(user, "CREATE", "training", caseId, { answer, isCorrect });
  redirect("/university?done=" + tc.order + "#task-" + tc.order);
}

export async function resetMyAttempts() {
  const user = await requireRole("UNIVERSITY");
  const r = await prisma.trainingAttempt.deleteMany({ where: { userId: user.id } });
  await audit(user, "DELETE", "training", null, { attempts: r.count });
  redirect("/university");
}
