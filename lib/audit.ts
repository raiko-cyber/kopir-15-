import { prisma } from "./db";
import type { Prisma } from "@prisma/client";

type Who = { id: string; login: string; role: Prisma.AuditLogCreateInput["role"] } | null;

/** Журнал: кто, когда и что посмотрел или изменил. Ошибка журнала не ломает работу. */
export async function audit(who: Who, action: string, entity?: string | null, entityId?: string | null, details?: Prisma.InputJsonValue) {
  try {
    await prisma.auditLog.create({
      data: {
        userId: who?.id ?? null,
        userLogin: who?.login ?? null,
        role: who?.role ?? null,
        action,
        entity: entity ?? null,
        entityId: entityId ?? null,
        details: details ?? undefined,
      },
    });
  } catch (e) {
    console.error("audit failed", e);
  }
}
