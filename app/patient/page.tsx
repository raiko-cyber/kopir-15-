import { prisma } from "@/lib/db";
import { requireRole } from "@/lib/access";
import { audit } from "@/lib/audit";
import { getT, orgName } from "@/lib/i18n";
import { formatDate, formatDateTime } from "@/lib/dates";
import { STATUS_ORDER, deadlineInfo } from "@/lib/rules";
import { StatusBadge } from "@/components/Badges";
import { DayDial } from "@/components/DayDial";
import { MetalButton } from "@/components/metal/Metal";
import { submitSurvey } from "./actions";

const box = "panel space-y-3";

export default async function PatientPage({ searchParams }: { searchParams: Promise<{ ok?: string; err?: string; worse?: string; welcome?: string }> }) {
  const user = await requireRole("PATIENT");
  const { ok, err, welcome } = await searchParams;
  if (!user.patientId) return null;
  // Только свои данные: id берётся из сессии
  const [p, , { t, lang }] = await Promise.all([
    prisma.patient.findUniqueOrThrow({
      where: { id: user.patientId },
      select: { id: true, code: true, diagnosis: true, dischargeDate: true, status: true, appointmentAt: true,
        recommendations: true, worseFlag: true, clinic: true, hospital: true,
        surveys: { orderBy: { at: "desc" }, take: 5 } },
    }),
    audit(user, "VIEW", "patient", user.patientId, { self: true }),
    getT(),
  ]);
  const info = deadlineInfo(p);
  const yn = (b: boolean) => (b ? t("common.yes") : t("common.no"));
  const stepIdx = STATUS_ORDER.indexOf(p.status);
  const questions = ["gotMedicine", "knowsDate", "feltWorse"] as const;

  return (
    <div className="space-y-5 max-w-3xl">
      <h1 className="text-3xl font-bold text-brand-800">{t("p.hello", { code: p.code })}</h1>

      {p.worseFlag && (
        <div role="alert" data-testid="worse-alert" className="rounded-3xl bg-red-50 border-4 border-red-700 text-red-950 p-4 text-xl font-bold">
          ❗ {t("p.worseAlert")}
          <a href="tel:103" className="block mt-3 w-fit rounded-full bg-red-700 text-white px-6 py-2.5">📞 103</a>
        </div>
      )}
      {welcome && <p role="status" className="rounded-2xl bg-emerald-50 border border-emerald-600 text-emerald-950 px-4 py-2.5 font-semibold">✔ {t("p.welcome")}</p>}
      {ok && !p.worseFlag && <p role="status" className="rounded-2xl bg-emerald-50 border border-emerald-600 text-emerald-950 px-4 py-2.5 font-semibold">✔ {t("p.thanks")}</p>}
      {err && <p role="alert" className="rounded-2xl bg-red-50 border border-red-600 text-red-900 px-4 py-2.5 font-semibold">{t(err.startsWith("perr.") ? err : "err.generic")}</p>}

      <section className="panel flex flex-wrap items-center justify-between gap-x-8 gap-y-5">
        <div className="space-y-3 flex-1 min-w-60">
        <h2 className="text-2xl font-bold text-brand-800">{t("p.appointment")}</h2>
        <p className="text-2xl font-bold" data-testid="appt">
          {p.appointmentAt && p.status !== "TRANSFERRED" ? formatDateTime(p.appointmentAt, lang) : t("p.noAppointment")}
        </p>
        <p className="text-lg">{t("field.clinic")}: <b>{orgName(p.clinic, lang)}</b></p>
        </div>
        {!info.registered && <DayDial info={info} t={t} />}
      </section>

      <section className={box}>
        <h2 className="text-2xl font-bold text-brand-800">{t("p.progress")}</h2>
        <ol className="grid gap-2 sm:grid-cols-4">
          {STATUS_ORDER.map((s, i) => (
            <li key={s} className={"rounded-2xl border px-2 py-2.5 text-center font-semibold " +
              (i <= stepIdx ? "bg-emerald-50 border-emerald-700 text-emerald-950" : "bg-white border-slate-300 text-slate-600")}>
              <span aria-hidden>{i <= stepIdx ? "✔ " : "○ "}</span>{t("status." + s)}
            </li>
          ))}
        </ol>
        <div className="flex flex-wrap items-center gap-2"><StatusBadge status={p.status} t={t} /></div>
        <p className="text-lg">{t("p.status." + p.status)}</p>
        {!info.registered && <p className="text-base text-slate-700">{t("p.deadline", { date: formatDate(info.deadline, lang) })}</p>}
      </section>

      <section className={box}>
        <h2 className="text-2xl font-bold text-brand-800">{t("p.recommendations")}</h2>
        <dl className="grid gap-2 sm:grid-cols-2">
          <div><dt className="text-slate-600 text-base">{t("field.diagnosis")}</dt><dd className="font-semibold">{t("diag." + p.diagnosis)}</dd></div>
          <div><dt className="text-slate-600 text-base">{t("field.discharge")}</dt><dd className="font-semibold">{formatDate(p.dischargeDate, lang)} · {orgName(p.hospital, lang)}</dd></div>
        </dl>
        <p className="text-lg whitespace-pre-line" data-testid="rec">{p.recommendations}</p>
        <p className="text-base text-slate-600">{t("p.recNote")}</p>
      </section>

      <section className={box}>
        <h2 className="text-2xl font-bold text-brand-800">{t("p.survey")}</h2>
        <form action={submitSurvey} className="space-y-4" data-testid="survey">
          {questions.map((q) => (
            <fieldset key={q} className="space-y-2">
              <legend className="text-xl font-semibold">{t("q." + q)}</legend>
              <div className="flex gap-3">
                {(["yes", "no"] as const).map((v) => (
                  <label key={v} className="flex items-center gap-2 rounded-full border border-slate-500 bg-white/80 px-6 py-3 text-lg cursor-pointer has-[:checked]:border-brand-700 has-[:checked]:bg-brand-50">
                    <input type="radio" name={q} value={v} required className="w-5 h-5" />
                    {v === "yes" ? t("common.yes") : t("common.no")}
                  </label>
                ))}
              </div>
            </fieldset>
          ))}
          <MetalButton type="submit" size="lg">{t("p.send")}</MetalButton>
        </form>
      </section>

      {p.surveys.length > 0 && (
        <section className={box}>
          <h2 className="text-xl font-bold text-brand-800">{t("p.myAnswers")}</h2>
          <ul className="space-y-1">
            {p.surveys.map((s) => (
              <li key={s.id} className="text-base">
                <b>{formatDateTime(s.at, lang)}</b> · {t("q.gotMedicine")} {yn(s.gotMedicine)} · {t("q.knowsDate")} {yn(s.knowsDate)} · {t("q.feltWorse")} <span className={s.feltWorse ? "text-red-800 font-bold" : ""}>{yn(s.feltWorse)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
