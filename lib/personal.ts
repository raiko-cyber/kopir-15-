/** Похоже на ИИН или телефон: подряд 10 и больше цифр (пробелы, дефисы, скобки и «+» не считаются). */
export function looksPersonal(text: string): boolean {
  const runs = text.match(/\+?\d[\d\s()\-]{8,}\d/g) ?? [];
  return runs.some((r) => r.replace(/\D/g, "").length >= 10);
}
