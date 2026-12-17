import type { RateResult } from "@/lib/rules";
import { fmtPct, type TFn } from "@/lib/translate";
import { MetalSkin } from "./metal/Metal";

export function RateCards({ r, t }: { r: RateResult; t: TFn }) {
  const items: [string, string | number, string][] = [
    ["m.total", r.total, "bg-slate-400"],
    ["m.onTime", r.onTime, "bg-emerald-600"],
    ["m.registered", r.registered, "bg-emerald-400"],
    ["m.overdue", r.overdueUnregistered, "bg-red-600"],
    ["m.inProgress", r.inProgress, "bg-sky-500"],
  ];
  return (
    <div className="space-y-3">
      <div className="grid md:grid-cols-[16rem_1fr] gap-3">
        <div className="metal metal-deep rounded-[1.75rem] px-6 py-5 flex flex-col justify-between gap-3" style={{ "--bevel": 20 } as React.CSSProperties} data-testid="rate">
          <MetalSkin tone="deep" />
          <div className="text-lg font-semibold">{t("m.rate")}</div>
          <div className="text-6xl font-bold tracking-tight leading-none">{r.ratePct === null ? t("common.noData") : fmtPct(r.ratePct)}</div>
        </div>
        <dl className="panel grid grid-cols-2 lg:grid-cols-5 gap-x-5 gap-y-4">
          {items.map(([k, v, c]) => (
            <div key={k} className="flex flex-col justify-between gap-2">
              <dt className="text-base leading-snug text-slate-700">{t(k)}</dt>
              <dd className="flex items-center gap-2.5 text-3xl font-bold"><span aria-hidden className={"h-7 w-1.5 rounded-full " + c} />{v}</dd>
            </div>
          ))}
        </dl>
      </div>
      <p className="text-base text-slate-700">{t("m.formula")}</p>
    </div>
  );
}
