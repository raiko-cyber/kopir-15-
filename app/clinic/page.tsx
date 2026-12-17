import Link from "next/link";
import { prisma } from "@/lib/db";
import { requireRole } from "@/lib/access";
import { audit } from "@/lib/audit";
import { getT, orgName } from "@/lib/i18n";
import { formatDate, formatDateTime } from "@/lib/dates";
import { patientScope } from "@/lib/permissions";
import { computeRate, deadlineInfo, registeredOnTime, sortQueue } from "@/lib/rules";
import { StatusBadge, DeadlineBadge, WorseBadge } from "@/components/Badges";
import { RateCards } from "@/components/RateCards";

export default async function ClinicPage() {
  const user = await requireRole("CLINIC");
  await audit(user, "VIEW", "screen", "clinic-queue");
  const { t, lang } = await getT();
  const patients = await prisma.patient.findMany({
    where: patientScope(user), // только пациенты своей поликлиники
    select: { id: true, code: true, diagnosis: true, dischargeDate: true, status: true, registeredAt: true,
      appointmentAt: true, worseFlag: true, hospital: true },
  });
  const queue = sortQueue(patients.filter((p) => p.status !== "REGISTERED" || p.worseFlag));
  const registered = patients.filter((p) => p.status === "REGISTERED" && !p.worseFlag)
    .sort((a, b) => (b.registeredAt?.getTime() ?? 0) - (a.registeredAt?.getTime() ?? 0));
  const rate = computeRate(patients);
  const byDiag = (["MI", "STROKE", "T2DM"] as const).map((d) => ({ d, r: computeRate(patients.filter((p) => p.diagnosis === d)) }));

  return (
    <div className="space-y-8">
      <section className="space-y-3">
        <h2 className="text-2xl font-bold text-brand-800">{t("clinic.metrics")} · {orgName(user.organization, lang)}</h2>
        <RateCards r={rate} t={t} />
        <details className="bg-white rounded-lg border border-slate-200 p-3">
          <summary className="font-semibold cursor-pointer">{t("m.byDiag")}</summary>
          <table className="w-full mt-2 text-left">
            <thead><tr className="border-b"><th className="py-1">{t("field.diagnosis")}</th><th>{t("m.total")}</th><th>{t("m.onTime")}</th><th>{t("m.overdue")}</th><th>{t("m.rate")}</th></tr></thead>
            <tbody>
              {byDiag.map(({ d, r }) => (
                <tr key={d} className="border-b last:border-0">
                  <td className="py-1">{t("diag." + d)}</td><td>{r.total}</td><td>{r.onTime}</td><td>{r.overdueUnregistered}</td>
                  <td className="font-semibold">{r.ratePct === null ? t("common.noData") : r.ratePct + "%"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </details>
      </section>

      <section className="space-y-3">
        <h2 className="text-2xl font-bold text-brand-800">{t("clinic.queue")} ({queue.length})</h2>
        <p className="text-base text-slate-700">{t("clinic.queueHint")}</p>
        {queue.length === 0 && <p>{t("common.empty")}</p>}
        <ol className="space-y-2" data-testid="queue">
          {queue.map((p, i) => {
            const info = deadlineInfo(p);
            return (
              <li key={p.id} data-code={p.code}
                className={"rounded-lg border-2 p-3 flex flex-wrap items-center gap-x-4 gap-y-2 " +
                  (p.worseFlag ? "bg-red-50 border-red-600" : info.overdue ? "bg-white border-red-300" : "bg-white border-slate-200")}>
                <span className="text-slate-500 w-8 text-right">{i + 1}.</span>
                <Link href={"/clinic/patients/" + p.id} className="text-xl font-bold text-brand-800 underline underline-offset-4 min-w-28">{p.code}</Link>
                <span className="min-w-48">{t("diag." + p.diagnosis)}</span>
                <span className="text-slate-700">{t("field.discharge")}: {formatDate(p.dischargeDate, lang)} · {t("common.dayN", { n: info.day })}</span>
                {p.appointmentAt && p.status === "APPOINTED" && (
                  <span className="text-slate-700">{t("field.appointment")}: {formatDateTime(p.appointmentAt, lang)}</span>
                )}
                <span className="flex flex-wrap gap-2 ml-auto">
                  {p.worseFlag && <WorseBadge t={t} />}
                  <StatusBadge status={p.status} t={t} />
                  <DeadlineBadge info={info} onTime={registeredOnTime(p)} t={t} />
                </span>
              </li>
            );
          })}
        </ol>
      </section>

      <section className="space-y-3">
        <h2 className="text-2xl font-bold text-brand-800">{t("clinic.registered")} ({registered.length})</h2>
        <ul className="space-y-2">
          {registered.map((p) => (
            <li key={p.id} data-code={p.code} className="bg-white rounded-lg border border-slate-200 p-3 flex flex-wrap items-center gap-x-4 gap-y-2">
              <Link href={"/clinic/patients/" + p.id} className="text-lg font-bold text-brand-800 underline underline-offset-4 min-w-28">{p.code}</Link>
              <span className="min-w-48">{t("diag." + p.diagnosis)}</span>
              <span className="text-slate-700">{t("field.discharge")}: {formatDate(p.dischargeDate, lang)}</span>
              <span className="flex flex-wrap gap-2 ml-auto">
                <StatusBadge status={p.status} t={t} />
                <DeadlineBadge info={deadlineInfo(p)} onTime={registeredOnTime(p)} t={t} />
              </span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
