// Правила сервиса. Без ИИ: только сроки и статусы. Решения принимает врач.
import { addDays, dayIndex } from "./dates";

export const DEADLINE_DAY = 15;  // срок включает день 15
export const SOON_DAYS = 3;      // «осталось 3 дня или меньше»
export const MIN_GROUP = 5;      // меньше 5 пациентов — «Мало данных»

export const STATUS_ORDER = ["TRANSFERRED", "ACCEPTED", "APPOINTED", "REGISTERED"] as const;
export type Status = (typeof STATUS_ORDER)[number];

export function nextStatus(s: Status): Status | null {
  const i = STATUS_ORDER.indexOf(s);
  return i >= 0 && i < STATUS_ORDER.length - 1 ? STATUS_ORDER[i + 1] : null;
}

/** Перейти можно только на следующий статус, без перескоков и назад */
export function canTransition(from: Status, to: Status): boolean {
  return nextStatus(from) === to;
}

export interface RulePatient {
  code: string;
  dischargeDate: Date;
  status: Status;
  registeredAt: Date | null;
  worseFlag: boolean;
}

export interface DeadlineInfo {
  day: number;        // день после выписки (выписка = 0)
  daysLeft: number;   // сколько дней осталось до конца дня 15
  deadline: Date;     // последний день срока
  registered: boolean;
  overdue: boolean;   // с дня 16 без «На учёте»
  soon: boolean;      // осталось 0..3 дня
}

export function deadlineInfo(p: Pick<RulePatient, "dischargeDate" | "status">, now: Date = new Date()): DeadlineInfo {
  const day = dayIndex(p.dischargeDate, now);
  const daysLeft = DEADLINE_DAY - day;
  const registered = p.status === "REGISTERED";
  const overdue = !registered && day > DEADLINE_DAY;
  const soon = !registered && !overdue && daysLeft <= SOON_DAYS;
  return { day, daysLeft, deadline: addDays(p.dischargeDate, DEADLINE_DAY), registered, overdue, soon };
}

/** 0 — стало хуже, 1 — просрочен, 2 — осталось ≤3 дней, 3 — остальные */
export function queueGroup(p: RulePatient, now: Date = new Date()): 0 | 1 | 2 | 3 {
  if (p.worseFlag) return 0;
  const d = deadlineInfo(p, now);
  if (d.overdue) return 1;
  if (d.soon) return 2;
  return 3;
}

export function sortQueue<T extends RulePatient>(list: T[], now: Date = new Date()): T[] {
  return [...list]
    .map((p) => ({ p, g: queueGroup(p, now) }))
    .sort((a, b) =>
      a.g - b.g ||
      a.p.dischargeDate.getTime() - b.p.dischargeDate.getTime() ||
      a.p.code.localeCompare(b.p.code))
    .map((x) => x.p);
}

/** Взят на учёт не позже дня 15 */
export function registeredOnTime(p: Pick<RulePatient, "dischargeDate" | "status" | "registeredAt">): boolean {
  if (p.status !== "REGISTERED" || !p.registeredAt) return false;
  return dayIndex(p.dischargeDate, p.registeredAt) <= DEADLINE_DAY;
}

export interface RateResult {
  total: number;
  registered: number;          // все взятые на учёт
  onTime: number;              // взятые на учёт за 15 дней
  overdueUnregistered: number; // просроченные без учёта
  inProgress: number;          // ещё в сроке, не на учёте
  ratePct: number | null;      // null = «Нет данных»
}

/** Доля в срок = onTime / (registered + overdueUnregistered) * 100% */
export function computeRate(list: Pick<RulePatient, "dischargeDate" | "status" | "registeredAt">[], now: Date = new Date()): RateResult {
  let registered = 0, onTime = 0, overdue = 0, inProgress = 0;
  for (const p of list) {
    if (p.status === "REGISTERED") {
      registered++;
      if (registeredOnTime(p)) onTime++;
    } else if (deadlineInfo(p, now).overdue) {
      overdue++;
    } else {
      inProgress++;
    }
  }
  const denom = registered + overdue;
  const ratePct = denom === 0 ? null : Math.round((onTime / denom) * 1000) / 10;
  return { total: list.length, registered, onTime, overdueUnregistered: overdue, inProgress, ratePct };
}

export type GroupSummary = { tooSmall: true } | ({ tooSmall: false } & RateResult);

/** Сводка для центра: если в группе меньше 5 пациентов — только «Мало данных», без чисел */
export function groupSummary(list: Pick<RulePatient, "dischargeDate" | "status" | "registeredAt">[], now: Date = new Date()): GroupSummary {
  if (list.length < MIN_GROUP) return { tooSmall: true };
  return { tooSmall: false, ...computeRate(list, now) };
}
