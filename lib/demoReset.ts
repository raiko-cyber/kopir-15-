import { prisma } from "./db";
import { almatyDateString } from "./dates";
import { seedDemo, DEMO_RESET_ACTION } from "./demoSeed";

// Ежедневный сброс демо: при первом запросе нового дня (по Алматы) демоданные пересоздаются
// с датами от текущего дня. Включается переменной DEMO_DAILY_RESET=true.
// Сделано «по запросу», а не по таймеру: бесплатный сервер на Render засыпает, и таймер бы не сработал.
let checkedDay = "";
let running: Promise<void> | null = null;

export async function ensureDailyDemoReset() {
  if (process.env.DEMO_DAILY_RESET !== "true") return;
  const today = almatyDateString();
  if (checkedDay === today) return;
  if (!running) {
    running = (async () => {
      const last = await prisma.auditLog.findFirst({ where: { action: DEMO_RESET_ACTION }, orderBy: { at: "desc" } });
      const lastDay = (last?.details as { day?: string } | null)?.day;
      if (lastDay !== today) {
        console.log("Демо: ежедневный сброс данных за", today);
        await seedDemo(prisma);
      }
      checkedDay = today;
    })().catch((e) => { console.error("Демо: сброс не удался", e); }).finally(() => { running = null; });
  }
  await running;
}
