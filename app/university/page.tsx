import { prisma } from "@/lib/db";
import { requireRole } from "@/lib/access";
import { audit } from "@/lib/audit";
import { getT } from "@/lib/i18n";
import { DEADLINE_DAY, SOON_DAYS, type Status } from "@/lib/rules";
import { MetalButton, MetalSkin } from "@/components/metal/Metal";
import { StatusBadge, DeadlineBadge, WorseBadge } from "@/components/Badges";
import { answerTask, resetMyAttempts } from "./actions";

type Case = { label: string; diagnosis: string; day: number; status: Status; worse: boolean };
const box = "panel space-y-3";

export default async function UniversityPage({ searchParams }: { searchParams: Promise<{ err?: string; done?: string }> }) {
  const user = await requireRole("UNIVERSITY");
  const { err } = await searchParams;
  await audit(user, "VIEW", "screen", "university");
  const { t, lang } = await getT();
  const [tasks, attempts] = await Promise.all([
    prisma.trainingCase.findMany({ orderBy: { order: "asc" } }),
    prisma.trainingAttempt.findMany({ where: { userId: user.id }, orderBy: { at: "asc" } }),
  ]);
  const byCase = new Map<string, typeof attempts>();
  for (const a of attempts) byCase.set(a.caseId, [...(byCase.get(a.caseId) ?? []), a]);
  const answered = tasks.filter((x) => byCase.has(x.id));
  const firstTry = answered.filter((x) => byCase.get(x.id)![0].isCorrect).length;
  const nowCorrect = answered.filter((x) => byCase.get(x.id)!.at(-1)!.isCorrect).length;

  return (
    <div className="space-y-5 max-w-4xl">
      <div>
        <h1 className="text-3xl font-bold text-brand-800">{t("u.title")}</h1>
        <p className="text-lg">{t("u.intro")}</p>
        <p className="text-base text-slate-700">{t("clinic.queueHint")}</p>
      </div>

      <section className="metal metal-deep rounded-[1.75rem] px-7 py-5 flex flex-wrap gap-x-9 gap-y-3 items-center" style={{ "--bevel": 20 } as React.CSSProperties} data-testid="score">
        <MetalSkin tone="deep" />
        <div><div className="text-base">{t("u.answered")}</div><div className="text-3xl font-bold">{answered.length} / {tasks.length}</div></div>
        <div><div className="text-base">{t("u.firstTry")}</div><div className="text-3xl font-bold" data-k="first">{firstTry}</div></div>
        <div><div className="text-base">{t("u.correctNow")}</div><div className="text-3xl font-bold" data-k="now">{nowCorrect}</div></div>
        <div><div className="text-base">{t("u.attempts")}</div><div className="text-3xl font-bold">{attempts.length}</div></div>
        {attempts.length > 0 && (
          <form action={resetMyAttempts} className="ml-auto">
            <MetalButton tone="silver">{t("u.reset")}</MetalButton>
          </form>
        )}
      </section>

      {err && <p role="alert" className="rounded-2xl bg-red-50 border border-red-600 text-red-900 px-4 py-2.5 font-semibold">{t(err.startsWith("uerr.") ? err : "err.generic")}</p>}

      {tasks.map((task) => {
        const cases = task.cases as Case[];
        const mine = byCase.get(task.id);
        const last = mine?.at(-1);
        return (
          <section key={task.id} id={"task-" + task.order} className={box} data-task={task.order}>
            <h2 className="text-2xl font-bold text-brand-800">{lang === "kk" ? task.titleKk : task.titleRu}</h2>
            <form action={answerTask} className="space-y-3">
              <input type="hidden" name="caseId" value={task.id} />
              <div className="grid gap-3 md:grid-cols-3">
                {cases.map((c) => {
                  const daysLeft = DEADLINE_DAY - c.day;
                  const registered = c.status === "REGISTERED";
                  const overdue = !registered && c.day > DEADLINE_DAY;
                  const info = { day: c.day, daysLeft, deadline: new Date(), registered, overdue, soon: !registered && !overdue && daysLeft <= SOON_DAYS };
                  return (
                    <label key={c.label} className="block rounded-2xl border border-slate-400 bg-white/70 p-4 space-y-2 cursor-pointer has-[:checked]:border-brand-700 has-[:checked]:bg-brand-50">
                      <span className="flex items-center gap-2 text-2xl font-bold">
                        <input type="radio" name="answer" value={c.label} required className="w-5 h-5" />
                        {t("u.case", { l: c.label })}
                      </span>
                      <span className="block">{t("diag." + c.diagnosis)}</span>
                      <span className="block text-slate-700">{t("common.dayN", { n: c.day })}</span>
                      <span className="flex flex-wrap gap-2">
                        {c.worse && <WorseBadge t={t} />}
                        <StatusBadge status={c.status} t={t} />
                        {!registered && <DeadlineBadge info={info} t={t} />}
                      </span>
                    </label>
                  );
                })}
              </div>
              <MetalButton>{last ? t("u.again") : t("u.check")}</MetalButton>
            </form>
            {last && (
              <div data-result={last.isCorrect ? "ok" : "bad"}
                className={"rounded-2xl border px-4 py-3 space-y-1 " + (last.isCorrect ? "bg-emerald-50 border-emerald-700 text-emerald-950" : "bg-orange-50 border-orange-600 text-orange-950")}>
                <p className="font-bold text-lg">
                  {last.isCorrect ? "✔ " + t("u.right", { l: last.answer }) : "✖ " + t("u.wrong", { l: last.answer, c: task.correctLabel })}
                </p>
                <p>{lang === "kk" ? task.explanationKk : task.explanationRu}</p>
                <p className="text-base">{t("u.tries", { n: mine!.length })}</p>
              </div>
            )}
          </section>
        );
      })}
      <p className="text-base text-slate-700">{t("u.fictional")}</p>
    </div>
  );
}
