// Данные для диаграмм. Только расчёты по настоящим данным, на сервере. Доля в срок — из computeRate.
import { groupSummary, registeredOnTime, MIN_GROUP, STATUS_ORDER, type RulePatient } from "./rules";
import { addDays, todayAlmaty } from "./dates";

type P = Pick<RulePatient, "dischargeDate" | "status" | "registeredAt">;
export type Few = { few: true };

export type GaugeData = Few | { few: false; pct: number | null; onTime: number; denom: number };
/** Полукруг «доля в срок»: взятые в срок из (взятые на наблюдение + просроченные).
 *  «Мало данных» — по числу пациентов в группе, как groupSummary. pct = null — «Нет данных» (некого считать). */
export function gaugeData(list: P[], now = new Date()): GaugeData {
  const s = groupSummary(list, now);
  if (s.tooSmall) return { few: true };
  return { few: false, pct: s.ratePct, onTime: s.onTime, denom: s.registered + s.overdueUnregistered };
}

export type FunnelData = Few | { few: false; total: number; steps: { status: (typeof STATUS_ORDER)[number]; n: number }[] };
/** Путь: сколько пациентов дошли до каждого шага (передан → принят → записан → на наблюдении) */
export function funnelData(list: Pick<P, "status">[]): FunnelData {
  if (list.length < MIN_GROUP) return { few: true };
  const idx = list.map((p) => STATUS_ORDER.indexOf(p.status));
  return { few: false, total: list.length, steps: STATUS_ORDER.map((status, i) => ({ status, n: idx.filter((x) => x >= i).length })) };
}

export type Week = { start: Date; discharged: number; onTime: number };
export type WeeklyData = Few | { few: false; weeks: Week[] };
const weekStart = (d: Date) => addDays(d, -((d.getUTCDay() + 6) % 7)); // понедельник
/** Последние 8 недель по дате выписки: сколько выписано и сколько из них взято на наблюдение в срок.
 *  Пустые недели в начале не показываем. «Мало данных» — по числу пациентов в группе. */
export function weeklyData(list: P[], now = new Date(), count = 8): WeeklyData {
  const current = weekStart(todayAlmaty(now));
  const weeks: Week[] = Array.from({ length: count }, (_, i) => ({ start: addDays(current, -7 * (count - 1 - i)), discharged: 0, onTime: 0 }));
  for (const p of list) {
    const ws = weekStart(p.dischargeDate).getTime();
    const w = weeks.find((x) => x.start.getTime() === ws);
    if (!w) continue;
    w.discharged++;
    if (registeredOnTime(p)) w.onTime++;
  }
  if (list.length < MIN_GROUP) return { few: true };
  const first = weeks.findIndex((w) => w.discharged > 0);
  return { few: false, weeks: first < 0 ? weeks.slice(-1) : weeks.slice(first) };
}

export type SurveyAnswer = { gotMedicine: boolean; knowsDate: boolean; feltWorse: boolean };
export type SurveyData = Few | { few: false; n: number; gotMedicine: number; knowsDate: number; feltWorse: number };
/** Ответы опроса: последний ответ каждого пациента. «Мало данных» — меньше 5 ответивших. */
export function surveyData(last: SurveyAnswer[]): SurveyData {
  if (last.length < MIN_GROUP) return { few: true };
  const c = (k: keyof SurveyAnswer) => last.filter((a) => a[k]).length;
  return { few: false, n: last.length, gotMedicine: c("gotMedicine"), knowsDate: c("knowsDate"), feltWorse: c("feltWorse") };
}

export type ChartsData = { gauge: GaugeData; funnel: FunnelData; weekly: WeeklyData; survey: SurveyData };
export function chartsData(list: (P & Pick<RulePatient, "status">)[], lastAnswers: SurveyAnswer[], now = new Date()): ChartsData {
  return { gauge: gaugeData(list, now), funnel: funnelData(list), weekly: weeklyData(list, now), survey: surveyData(lastAnswers) };
}
