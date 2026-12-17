import { prisma } from "@/lib/db";
import { requireRole } from "@/lib/access";
import { audit } from "@/lib/audit";
import { getT } from "@/lib/i18n";
import { DEADLINE_DAY, SOON_DAYS, type Status } from "@/lib/rules";
import { StatusBadge, DeadlineBadge, WorseBadge } from "@/components/Badges";
import { answerTask, resetMyAttempts } from "./actions";

type Case = { label: string; diagnosis: string; day: number; status: Status; worse: boolean };
const box = "bg-white rounded-xl border border-slate-200 p-4 space-y-3 scroll-mt-4";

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

      <section className="rounded-xl bg-brand-700 text-white p-4 flex flex-wrap gap-x-8 gap-y-2 items-center" data-testid="score">
        <div><div className="text-base">{t("u.answered")}</div><div className="text-3xl font-bold">{answered.length} / {tasks.length}</div></div>
        <div><div className="text-base">{t("u.firstTry")}</div><div className="text-3xl font-bold" data-k="first">{firstTry}</div></div>
        <div><div className="text-base">{t("u.correctNow")}</div><div className="text-3xl font-bold" data-k="now">{nowCorrect}</div></div>
        <div><div className="text-base">{t("u.attempts")}</div><div className="text-3xl font-bold">{attempts.length}</div></div>
        {attempts.length > 0 && (
          <form action={resetMyAttempts} className="ml-auto">
            <button className="rounded-md bg-white text-brand-800 font-bold px-4 py-2">{t("u.reset")}</button>
          </form>
        )}
      </section>

      {err && <p role="alert" className="rounded-md bg-red-50 border-2 border-red-600 text-red-900 px-3 py-2 font-semibold">{t(err.startsWith("uerr.") ? err : "err.generic")}</p>}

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
                    <label key={c.label} className="block rounded-lg border-2 border-slate-300 p-3 space-y-2 cursor-pointer has-[:checked]:border-brand-700 has-[:checked]:bg-brand-50">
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
              <button className="rounded-md bg-brand-700 hover:bg-brand-800 text-white font-bold px-5 py-2 text-lg">
                {last ? t("u.again") : t("u.check")}
              </button>
            </form>
            {last && (
              <div data-result={last.isCorrect ? "ok" : "bad"}
                className={"rounded-lg border-2 p-3 space-y-1 " + (last.isCorrect ? "bg-emerald-50 border-emerald-700 text-emerald-950" : "bg-orange-50 border-orange-600 text-orange-950")}>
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
