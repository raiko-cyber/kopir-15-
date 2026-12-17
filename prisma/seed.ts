// Заполнение базы демоданными: npm run seed. SEED_MODE=if-empty — только если база пустая.
import { PrismaClient } from "@prisma/client";
import { seedDemo } from "../lib/demoSeed";

const prisma = new PrismaClient();

async function main() {
  if (process.env.SEED_MODE === "if-empty" && (await prisma.organization.count()) > 0) {
    console.log("База уже заполнена — демоданные не перезаписываю.");
    return;
  }
  await seedDemo(prisma);
  const counts = await prisma.patient.groupBy({ by: ["status"], _count: true });
  console.log("Готово. Пациентов:", await prisma.patient.count(), counts.map((c) => c.status + "=" + c._count).join(", "));
}

main().catch((e) => { console.error(e); process.exit(1); }).finally(() => prisma.$disconnect());
