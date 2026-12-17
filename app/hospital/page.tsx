import { prisma } from "@/lib/db";
import { requireRole } from "@/lib/access";
import { audit } from "@/lib/audit";
import { getT, orgName } from "@/lib/i18n";
import { addDays, almatyDateString, formatDate, todayAlmaty } from "@/lib/dates";
import { patientScope } from "@/lib/permissions";
import { deadlineInfo, registeredOnTime } from "@/lib/rules";
import { StatusBadge, DeadlineBadge } from "@/components/Badges";
import { TransferForm } from "./TransferForm";
import { InviteButton } from "./InviteButton";

export default async function HospitalPage() {
  const user = await requireRole("HOSPITAL");
  await audit(user, "VIEW", "screen", "hospital");
  const { t, lang, dict } = await getT();
  const [clinics, patients] = await Promise.all([
    prisma.organization.findMany({ where: { type: "CLINIC" }, orderBy: { nameRu: "asc" } }),
    prisma.patient.findMany({
      where: patientScope(user), // только пациенты своего стационара
      orderBy: [{ createdAt: "desc" }],
      select: { id: true, code: true, diagnosis: true, dischargeDate: true, status: true, registeredAt: true, worseFlag: true, clinic: true, user: { select: { id: true } } },
    }),
  ]);
  const today = todayAlmaty();
  return (
    <div className="space-y-8">
      <TransferForm
        dict={dict}
        lang={lang}
        clinics={clinics.map((c) => ({ id: c.id, name: orgName(c, lang) }))}
        today={almatyDateString()}
        minDate={addDays(today, -30).toISOString().slice(0, 10)}
      />
      <section className="space-y-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-2xl font-bold text-brand-800">{t("hosp.listTitle")}</h2>
          <span className="text-slate-700">{t("hosp.count", { n: patients.length })}</span>
        </div>
        {patients.length === 0 && <p>{t("common.empty")}</p>}
        <ul className="space-y-2" data-testid="hospital-list">
          {patients.map((p) => {
            const info = deadlineInfo(p);
            return (
              <li key={p.id} data-code={p.code} className="row flex flex-wrap items-center gap-x-4 gap-y-2">
                <span className="text-xl font-bold min-w-28">{p.code}</span>
                <span className="min-w-48">{t("diag." + p.diagnosis)}</span>
                <span className="text-slate-700 min-w-56">{orgName(p.clinic, lang)}</span>
                <span className="text-slate-700">{t("field.discharge")}: {formatDate(p.dischargeDate, lang)} · {t("common.dayN", { n: info.day })}</span>
                <span className="flex flex-wrap gap-2 ml-auto">
                  <StatusBadge status={p.status} t={t} />
                  <DeadlineBadge info={info} onTime={registeredOnTime(p)} t={t} />
                  {p.user && <span className="rounded-full border-2 border-brand-600 bg-brand-50 px-3 py-0.5 font-semibold text-brand-800" data-testid="has-account">{t("inv.hasAccount")}</span>}
                </span>
                {!p.user && <InviteButton patientId={p.id} dict={dict} lang={lang} />}
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}
