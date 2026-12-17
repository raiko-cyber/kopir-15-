import { DEADLINE_DAY, type DeadlineInfo } from "@/lib/rules";
import type { TFn } from "@/lib/translate";

const START = -135, SWEEP = 270;
const angle = (day: number) => START + (Math.min(Math.max(day, 0), DEADLINE_DAY) / DEADLINE_DAY) * SWEEP;

/** Циферблат срока: ручка показывает, какой из 15 дней идёт. Цвета те же, что у меток срока. */
export function DayDial({ info, t }: { info: DeadlineInfo; t: TFn }) {
  const color = info.overdue ? "#b91c1c" : info.soon ? "#d97706" : "#1f6f82";
  const left = info.overdue ? t("dl.overdue", { n: info.day - DEADLINE_DAY }) : info.daysLeft === 0 ? t("dl.lastDay") : t("dl.left", { n: info.daysLeft });
  return (
    <div className="dial" role="img" aria-label={t("common.dayN", { n: info.day }) + ". " + left}>
      <svg viewBox="-80 -80 160 160" aria-hidden>
        {Array.from({ length: DEADLINE_DAY + 1 }, (_, d) => (
          <line key={d} x1="0" x2="0" y1={d % 5 ? -68 : -65} y2="-76" transform={`rotate(${angle(d)})`}
            stroke={d <= info.day ? color : "#8fb3bc"} strokeWidth={d <= info.day ? 4 : 2.5} strokeLinecap="round" />
        ))}
      </svg>
      <div className="dial-rim" aria-hidden><div className="dial-knob" /><i style={{ rotate: angle(info.day) + "deg", color }} /></div>
      <div className="dial-text" aria-hidden><b>{info.day}</b><span>/ {DEADLINE_DAY}</span></div>
    </div>
  );
}
