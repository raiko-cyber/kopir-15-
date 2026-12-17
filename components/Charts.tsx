// Диаграммы на SVG без библиотек. Видимая часть скрыта от программ чтения с экрана,
// вместо неё у каждой диаграммы есть текст (sr-only). Красный — только «стало хуже».
import type { ChartsData } from "@/lib/charts";
import type { TFn } from "@/lib/translate";

const C = { track: "#d5e9ee", main: "#1f6f82", deep: "#134653", light: "#a9cfd8", red: "#dc2626" };
const STEP_COLORS = ["#7fb9c6", "#2f8396", "#1f6f82", "#134653"];

const nf = (lang: string, n: number) => new Intl.NumberFormat(lang === "kk" ? "kk-KZ" : "ru-RU", { maximumFractionDigits: 1 }).format(n);
const pct = (lang: string, n: number) => nf(lang, n) + "%";
const share = (a: number, b: number) => (b ? Math.round((a / b) * 1000) / 10 : 0);
const dm = (d: Date) => d.toISOString().slice(8, 10) + "." + d.toISOString().slice(5, 7);

function Card({ id, title, desc, few, t, children }: { id: string; title: string; desc: string; few: boolean; t: TFn; children: React.ReactNode }) {
  return (
    <figure className="panel space-y-3 min-w-0" data-testid={"chart-" + id} data-few={few ? "1" : "0"} aria-labelledby={"ch-" + id}>
      <h3 id={"ch-" + id} className="text-xl font-bold text-brand-800">{title}</h3>
      <p className="sr-only" data-testid="sr">{few ? t("ch.descFew", { title }) : desc}</p>
      {few ? (
        <div aria-hidden className="rounded-2xl bg-brand-50 px-4 py-6 text-center">
          <p className="text-2xl font-bold text-slate-600">{t("common.fewData")}</p>
          <p className="text-base text-slate-600">{t("ch.fewHint")}</p>
        </div>
      ) : <div aria-hidden>{children}</div>}
    </figure>
  );
}

function Row({ label, a, b, color, lang, t, k }: { label: string; a: number; b: number; color: string; lang: string; t: TFn; k: string }) {
  return (
    <div className="space-y-1" data-k={k} data-n={a}>
      <div className="flex flex-wrap justify-between gap-x-3 text-base">
        <span className="font-semibold">{label}</span>
        <span className="text-slate-700">{t("ch.of", { a, b })} · {pct(lang, share(a, b))}</span>
      </div>
      <svg viewBox="0 0 100 6" preserveAspectRatio="none" className="block w-full h-3.5 rounded-full">
        <rect width="100" height="6" rx="3" fill={C.track} />
        {a > 0 && <rect width={Math.max(2, (a / b) * 100)} height="6" rx="3" fill={color} />}
      </svg>
    </div>
  );
}

export function Charts({ data, t, lang }: { data: ChartsData; t: TFn; lang: string }) {
  const { gauge, funnel, weekly, survey } = data;
  const arc = "M 20 100 A 80 80 0 0 1 180 100";
  return (
    <div className="grid gap-4 md:grid-cols-2" data-testid="charts">
      <Card id="gauge" title={t("ch.gauge")} few={gauge.few} t={t}
        desc={gauge.few ? "" : gauge.pct === null ? t("ch.descNoData", { title: t("ch.gauge") }) : t("ch.descGauge", { p: pct(lang, gauge.pct), a: gauge.onTime, b: gauge.denom })}>
        {!gauge.few && gauge.pct === null && (
          <div className="rounded-2xl bg-brand-50 px-4 py-6 text-center" data-pct="" data-ontime={gauge.onTime} data-denom={gauge.denom}>
            <p className="text-2xl font-bold text-slate-600">{t("common.noData")}</p>
            <p className="text-base text-slate-600">{t("ch.noDataHint")}</p>
          </div>
        )}
        {!gauge.few && gauge.pct !== null && (
          <div className="max-w-xs mx-auto" data-pct={gauge.pct} data-ontime={gauge.onTime} data-denom={gauge.denom}>
            <svg viewBox="0 0 200 112" className="w-full">
              <path d={arc} fill="none" stroke={C.track} strokeWidth="20" />
              <path d={arc} fill="none" stroke={C.main} strokeWidth="20" pathLength={100} strokeDasharray={gauge.pct + " 100"} />
              <text x="100" y="92" textAnchor="middle" fontSize="30" fontWeight="700" fill={C.deep}>{pct(lang, gauge.pct)}</text>
            </svg>
            <p className="text-center text-lg font-semibold" data-testid="gauge-of">{t("ch.of", { a: gauge.onTime, b: gauge.denom })}</p>
            <p className="text-center text-base text-slate-700">{t("ch.gaugeNote")}</p>
          </div>
        )}
      </Card>

      <Card id="funnel" title={t("ch.funnel")} few={funnel.few} t={t}
        desc={funnel.few ? "" : t("ch.descFunnel", { t: funnel.total, a: funnel.steps[1].n, b: funnel.steps[2].n, c: funnel.steps[3].n })}>
        {!funnel.few && (
          <div className="space-y-3">
            {funnel.steps.map((s, i) => <Row key={s.status} k={s.status} label={(i + 1) + ". " + t("status." + s.status)} a={s.n} b={funnel.total} color={STEP_COLORS[i]} lang={lang} t={t} />)}
          </div>
        )}
      </Card>

      <Card id="weekly" title={t("ch.weekly")} few={weekly.few} t={t}
        desc={weekly.few ? "" : weekly.weeks.map((w) => t("ch.descWeek", { d: dm(w.start), a: w.discharged, b: w.onTime })).join(" ")}>
        {!weekly.few && (() => {
          const max = Math.max(1, ...weekly.weeks.map((w) => w.discharged));
          const H = 120, top = 14, x0 = 6, gw = Math.min(76, 304 / weekly.weeks.length);
          const y = (v: number) => top + H - (v / max) * H;
          return (
            <div className="space-y-2">
              <svg viewBox="0 0 316 164" className="w-full">
                <line x1={x0} x2="312" y1={top + H} y2={top + H} stroke="#5f8b96" strokeWidth="1" />
                {weekly.weeks.map((w, i) => {
                  const x = x0 + i * gw + (gw - 30) / 2;
                  return (
                    <g key={i} data-week={dm(w.start)} data-discharged={w.discharged} data-ontime={w.onTime}>
                      <rect x={x} y={y(w.discharged)} width="14" height={top + H - y(w.discharged)} rx="2" fill={C.light} />
                      <rect x={x + 16} y={y(w.onTime)} width="14" height={top + H - y(w.onTime)} rx="2" fill={C.main} />
                      {w.discharged > 0 && <text x={x + 7} y={y(w.discharged) - 3} textAnchor="middle" fontSize="12" fill={C.deep}>{w.discharged}</text>}
                      {w.onTime > 0 && <text x={x + 23} y={y(w.onTime) - 3} textAnchor="middle" fontSize="12" fill={C.deep}>{w.onTime}</text>}
                      <text x={x + 15} y={top + H + 16} textAnchor="middle" fontSize="11.5" fill="#334155">{dm(w.start)}</text>
                    </g>
                  );
                })}
              </svg>
              <p className="flex flex-wrap gap-x-5 gap-y-1 text-base">
                <span className="flex items-center gap-2"><span className="inline-block w-4 h-4 rounded" style={{ background: C.light }} />{t("ch.discharged")}</span>
                <span className="flex items-center gap-2"><span className="inline-block w-4 h-4 rounded" style={{ background: C.main }} />{t("ch.onTime")}</span>
              </p>
              <p className="text-base text-slate-700">{t("ch.weeklyNote")}</p>
            </div>
          );
        })()}
      </Card>

      <Card id="survey" title={t("ch.survey")} few={survey.few} t={t}
        desc={survey.few ? "" : t("ch.descSurvey", { n: survey.n, a: survey.gotMedicine, b: survey.knowsDate, c: survey.feltWorse })}>
        {!survey.few && (
          <div className="space-y-3" data-answered={survey.n}>
            <Row k="gotMedicine" label={t("ch.gotMedicine")} a={survey.gotMedicine} b={survey.n} color={C.main} lang={lang} t={t} />
            <Row k="knowsDate" label={t("ch.knowsDate")} a={survey.knowsDate} b={survey.n} color={C.main} lang={lang} t={t} />
            <Row k="feltWorse" label={t("ch.feltWorse")} a={survey.feltWorse} b={survey.n} color={C.red} lang={lang} t={t} />
            <p className="text-base text-slate-700">{t("ch.surveyNote", { n: survey.n })}</p>
          </div>
        )}
      </Card>
    </div>
  );
}
