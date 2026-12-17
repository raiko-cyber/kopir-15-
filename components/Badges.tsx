import type { DeadlineInfo, Status } from "@/lib/rules";
import type { TFn } from "@/lib/translate";

const STATUS_STYLE: Record<Status, string> = {
  TRANSFERRED: "bg-slate-100 text-slate-900 border-slate-500",
  ACCEPTED: "bg-sky-50 text-sky-950 border-sky-600",
  APPOINTED: "bg-violet-50 text-violet-950 border-violet-600",
  REGISTERED: "bg-emerald-50 text-emerald-950 border-emerald-700",
};
const STATUS_ICON: Record<Status, string> = { TRANSFERRED: "➜", ACCEPTED: "✓", APPOINTED: "🗓", REGISTERED: "✔" };

const base = "inline-flex items-center gap-1 rounded-full border-2 px-3 py-0.5 text-base font-semibold whitespace-nowrap";

export function StatusBadge({ status, t }: { status: Status; t: TFn }) {
  return (
    <span className={base + " " + STATUS_STYLE[status]} data-status={status}>
      <span aria-hidden>{STATUS_ICON[status]}</span>{t("status." + status)}
    </span>
  );
}

export function DeadlineBadge({ info, onTime, t }: { info: DeadlineInfo; onTime?: boolean; t: TFn }) {
  if (info.registered) {
    return onTime
      ? <span className={base + " bg-emerald-50 text-emerald-950 border-emerald-700"}>{t("dl.onTime")}</span>
      : <span className={base + " bg-orange-50 text-orange-950 border-orange-600"}>{t("dl.late")}</span>;
  }
  if (info.overdue)
    return <span className={base + " bg-red-50 text-red-900 border-red-700"} data-deadline="overdue">⏰ {t("dl.overdue", { n: info.day - 15 })}</span>;
  if (info.soon)
    return <span className={base + " bg-amber-50 text-amber-950 border-amber-600"} data-deadline="soon">
      ⌛ {info.daysLeft === 0 ? t("dl.lastDay") : t("dl.left", { n: info.daysLeft })}</span>;
  return <span className={base + " bg-white text-slate-800 border-slate-400"}>{t("dl.left", { n: info.daysLeft })}</span>;
}

export function WorseBadge({ t }: { t: TFn }) {
  return (
    <span className={base + " bg-red-700 text-white border-red-800"} data-worse="1">
      <span aria-hidden>❗</span>{t("worse.badge")}
    </span>
  );
}
