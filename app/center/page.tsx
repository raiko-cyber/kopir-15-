import { prisma } from "@/lib/db";
import { requireRole } from "@/lib/access";
import { audit } from "@/lib/audit";
import { getT, orgName } from "@/lib/i18n";
import { formatDateTime } from "@/lib/dates";
import { MetalSkin } from "@/components/metal/Metal";
import { MIN_GROUP, groupSummary, type GroupSummary } from "@/lib/rules";
import { fmtPct, type TFn } from "@/lib/translate";
import { Charts } from "@/components/Charts";
import { chartsData } from "@/lib/charts";

const DIAGS = ["MI", "STROKE", "T2DM"] as const;
const th = "py-2 pr-3 text-left font-semibold";
const td = "py-2 pr-3";

function RateCell({ s, t }: { s: GroupSummary; t: TFn }) {
  if (s.tooSmall) return <span className="text-slate-600 italic" data-few="1">{t("common.fewData")}</span>;
  return <b>{s.ratePct === null ? t("common.noData") : fmtPct(s.ratePct)}</b>;
}

export default async function CenterPage() {
  const user = await requireRole("CENTER");
  // Берём только поля для расчёта: без кодов пациентов и рекомендаций. Независимые запросы — параллельно
  const [, { t, lang }, clinics, rows, lastAnswers] = await Promise.all([
    audit(user, "VIEW", "screen", "center"),
    getT(),
    prisma.organization.findMany({ where: { type: "CLINIC" }, orderBy: { nameRu: "asc" } }),
    prisma.patient.findMany({ select: { clinicId: true, diagnosis: true, dischargeDate: true, status: true, registeredAt: true, worseFlag: true } }),
    // Последний ответ каждого пациента, без кодов и без привязки к пациенту
    prisma.surveyResponse.findMany({
      orderBy: [{ patientId: "asc" }, { at: "desc" }],
      distinct: ["patientId"],
      select: { gotMedicine: true, knowsDate: true, feltWorse: true },
    }),
  ]);
  const all = groupSummary(rows);
  const charts = chartsData(rows, lastAnswers);
  const data = clinics.map((c) => {
    const list = rows.filter((r) => r.clinicId === c.id);
    return {
      c, s: groupSummary(list),
      worse: list.filter((r) => r.worseFlag).length,
      byDiag: DIAGS.map((d) => groupSummary(list.filter((r) => r.diagnosis === d))),
    };
  });
  const allByDiag = DIAGS.map((d) => groupSummary(rows.filter((r) => r.diagnosis === d)));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold text-brand-800">{t("c.title")}</h1>
        <p className="text-base text-slate-700">{t("c.hint", { n: MIN_GROUP })}</p>
        <p className="text-base text-slate-600">{t("c.asOf", { at: formatDateTime(new Date(), lang) })}</p>
      </div>

      <section className="metal metal-deep rounded-[1.75rem] px-7 py-6" style={{ "--bevel": 20 } as React.CSSProperties} data-testid="overall">
        <MetalSkin tone="deep" />
        <div className="text-lg">{t("c.overall")}</div>
        <div className="text-6xl font-bold tracking-tight my-1">{all.tooSmall ? t("common.fewData") : all.ratePct === null ? t("common.noData") : fmtPct(all.ratePct)}</div>
        <p className="text-base mt-1">{t("m.formula")}</p>
      </section>

      <section className="space-y-2">
        <h2 className="text-2xl font-bold text-brand-800">{t("ch.title")}</h2>
        <Charts data={charts} t={t} lang={lang} />
      </section>

      <section className="space-y-2">
        <h2 className="text-2xl font-bold text-brand-800">{t("c.byClinic")}</h2>
        <div className="overflow-x-auto panel">
          <table className="w-full min-w-[720px]" data-testid="clinics">
            <thead><tr className="border-b-2">
              <th className={th}>{t("field.clinic")}</th><th className={th}>{t("m.total")}</th><th className={th}>{t("m.onTime")}</th>
              <th className={th}>{t("m.registered")}</th><th className={th}>{t("m.overdue")}</th><th className={th}>{t("m.inProgress")}</th>
              <th className={th}>{t("c.signals")}</th><th className={th}>{t("m.rate")}</th>
            </tr></thead>
            <tbody>
              {data.map(({ c, s, worse }) => (
                <tr key={c.id} className="border-b last:border-0" data-clinic={c.nameRu}>
                  <td className={td + " font-semibold"}>{orgName(c, lang)}</td>
                  {s.tooSmall ? (
                    <td className={td} colSpan={7}><RateCell s={s} t={t} /></td>
                  ) : (<>
                    <td className={td} data-k="total">{s.total}</td><td className={td} data-k="onTime">{s.onTime}</td>
                    <td className={td} data-k="registered">{s.registered}</td><td className={td} data-k="overdue">{s.overdueUnregistered}</td>
                    <td className={td} data-k="inProgress">{s.inProgress}</td><td className={td} data-k="worse">{worse}</td>
                    <td className={td} data-k="rate"><RateCell s={s} t={t} /></td>
                  </>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="space-y-2">
        <h2 className="text-2xl font-bold text-brand-800">{t("c.byDiag")}</h2>
        <div className="overflow-x-auto panel">
          <table className="w-full min-w-[560px]" data-testid="diag">
            <thead><tr className="border-b-2">
              <th className={th}>{t("field.clinic")}</th>
              {DIAGS.map((d) => <th key={d} className={th}>{t("diag." + d)}</th>)}
            </tr></thead>
            <tbody>
              {data.map(({ c, byDiag }) => (
                <tr key={c.id} className="border-b">
                  <td className={td + " font-semibold"}>{orgName(c, lang)}</td>
                  {byDiag.map((s, i) => <td key={i} className={td}><RateCell s={s} t={t} /></td>)}
                </tr>
              ))}
              <tr className="bg-slate-50">
                <td className={td + " font-bold"}>{t("c.allClinics")}</td>
                {allByDiag.map((s, i) => <td key={i} className={td}><RateCell s={s} t={t} /></td>)}
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <p className="text-base text-slate-700">{t("c.privacy")}</p>
    </div>
  );
}
