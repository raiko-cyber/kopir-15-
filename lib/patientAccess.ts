import { redirect } from "next/navigation";
import { prisma } from "./db";
import { audit } from "./audit";
import { canManagePatient, canViewPatient } from "./permissions";
import type { CurrentUser } from "./auth";

/**
 * Загружает пациента и проверяет права. Чужой или несуществующий пациент —
 * один и тот же ответ «Нет доступа» (чтобы нельзя было угадать коды), запись в журнал.
 */
export async function loadPatientOr403(user: CurrentUser, id: string, mode: "view" | "manage") {
  const p = await prisma.patient.findUnique({ where: { id } });
  const allowed = p && (mode === "view" ? canViewPatient(user, p) : canManagePatient(user, p));
  if (!p || !allowed) {
    await audit(user, "DENIED", "patient", id, { mode });
    redirect("/forbidden");
  }
  return p;
}
