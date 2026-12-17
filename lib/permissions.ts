// Чистые функции прав доступа (без Next.js) — их проверяют автотесты.
export type RoleName = "HOSPITAL" | "CLINIC" | "PATIENT" | "CENTER" | "UNIVERSITY" | "ADMIN";

export interface Actor {
  id: string;
  role: RoleName;
  organizationId: string | null;
  patientId: string | null;
}

export interface PatientRef {
  id: string;
  clinicId: string;
  hospitalId: string;
}

export const HOME: Record<RoleName, string> = {
  HOSPITAL: "/hospital",
  CLINIC: "/clinic",
  PATIENT: "/patient",
  CENTER: "/center",
  UNIVERSITY: "/university",
  ADMIN: "/admin",
};

/** Кто может видеть карточку конкретного пациента */
export function canViewPatient(a: Actor, p: PatientRef): boolean {
  switch (a.role) {
    case "CLINIC": return !!a.organizationId && p.clinicId === a.organizationId;
    case "HOSPITAL": return !!a.organizationId && p.hospitalId === a.organizationId;
    case "PATIENT": return !!a.patientId && p.id === a.patientId;
    default: return false; // центр, вуз и админ не видят отдельных пациентов
  }
}

/** Менять статус, запись, комментарии, снимать метку — только своя поликлиника */
export function canManagePatient(a: Actor, p: PatientRef): boolean {
  return a.role === "CLINIC" && !!a.organizationId && p.clinicId === a.organizationId;
}

/** Фильтр для запросов к базе: пользователь получает только «своих» пациентов */
export function patientScope(a: Actor): { clinicId?: string; hospitalId?: string; id?: string } {
  switch (a.role) {
    case "CLINIC": return { clinicId: a.organizationId ?? "__none__" };
    case "HOSPITAL": return { hospitalId: a.organizationId ?? "__none__" };
    case "PATIENT": return { id: a.patientId ?? "__none__" };
    default: return { id: "__none__" };
  }
}
