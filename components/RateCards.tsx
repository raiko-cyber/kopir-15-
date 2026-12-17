import type { RateResult } from "@/lib/rules";
import type { TFn } from "@/lib/translate";

export function RateCards({ r, t }: { r: RateResult; t: TFn }) {
  const items: [string, string | number, string][] = [
    ["m.total", r.total, "border-slate-300"],
    ["m.onTime", r.onTime, "border-emerald-600"],
    ["m.registered", r.registered, "border-emerald-400"],
    ["m.overdue", r.overdueUnregistered, "border-red-600"],
    ["m.inProgress", r.inProgress, "border-sky-500"],
  ];
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 md:grid-cols-6 gap-3">
        <div className="col-span-2 md:col-span-1 rounded-lg bg-brand-700 text-white p-3" data-testid="rate">
          <div className="text-base">{t("m.rate")}</div>
          <div className="text-3xl font-bold">{r.ratePct === null ? t("common.noData") : r.ratePct + "%"}</div>
        </div>
        {items.map(([k, v, c]) => (
          <div key={k} className={"rounded-lg bg-white border-l-8 border " + c + " p-3"}>
            <div className="text-base text-slate-700">{t(k)}</div>
            <div className="text-2xl font-bold">{v}</div>
          </div>
        ))}
      </div>
      <p className="text-base text-slate-600">{t("m.formula")}</p>
    </div>
  );
}
