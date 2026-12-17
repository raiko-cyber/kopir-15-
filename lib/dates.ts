// Все расчёты дней — по календарю Asia/Almaty.
// Дата выписки хранится как дата без времени (полночь UTC этого календарного дня).
export const TZ = "Asia/Almaty";
const DAY_MS = 86_400_000;

/** Календарная дата в Алматы в формате YYYY-MM-DD */
export function almatyDateString(moment: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit",
  }).format(moment);
}

export function dateOnly(s: string): Date {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) throw new Error("bad date");
  const d = new Date(s + "T00:00:00Z");
  if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== s) throw new Error("bad date");
  return d;
}

/** Сегодняшняя дата в Алматы как дата без времени */
export function todayAlmaty(now: Date = new Date()): Date {
  return dateOnly(almatyDateString(now));
}

export function addDays(d: Date, n: number): Date {
  return new Date(d.getTime() + n * DAY_MS);
}

export function daysBetween(from: Date, to: Date): number {
  return Math.round((to.getTime() - from.getTime()) / DAY_MS);
}

/** Номер дня после выписки для момента moment (день выписки = 0) */
export function dayIndex(dischargeDate: Date, moment: Date = new Date()): number {
  return daysBetween(dischargeDate, todayAlmaty(moment));
}

/** Момент времени: календарная дата Алматы + часы:минуты по Алматы (UTC+5) */
export function almatyMoment(date: Date, hours: number, minutes = 0): Date {
  return new Date(date.getTime() + (hours - 5) * 3_600_000 + minutes * 60_000);
}

/** "2026-12-20T10:30" из поля datetime-local — время по Алматы (UTC+5) */
export function parseAlmatyDateTime(s: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(s)) return null;
  const d = new Date(s + ":00+05:00");
  return Number.isNaN(d.getTime()) ? null : d;
}

/** Значение для поля datetime-local по времени Алматы */
export function toAlmatyInput(d: Date): string {
  return new Date(d.getTime() + 5 * 3_600_000).toISOString().slice(0, 16);
}

/** Для дат без времени (дата выписки, срок) */
export function formatDate(d: Date | string, lang: string): string {
  return new Intl.DateTimeFormat(lang === "kk" ? "kk-KZ" : "ru-RU", {
    timeZone: "UTC", day: "2-digit", month: "2-digit", year: "numeric",
  }).format(new Date(d));
}

/** Для моментов времени (приём, ответы) — по Алматы */
export function formatDateTime(d: Date | string, lang: string): string {
  return new Intl.DateTimeFormat(lang === "kk" ? "kk-KZ" : "ru-RU", {
    timeZone: TZ, day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit",
  }).format(new Date(d));
}
