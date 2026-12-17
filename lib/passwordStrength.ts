// Подсказка для администратора при создании пароля. Решает длина, а не спецсимволы.
export type PasswordLevel = "short" | "common" | "weak" | "ok" | "strong";

const COMMON = /^(?:(?:password|passw0rd|qwerty|qwertyuiop|admin|administrator|welcome|letmein|iloveyou|parol|privet|doctor|hospital|clinic|kazakhstan|astana|almaty|пароль|йцукен|привет|админ|құпиясөз|сәлем)[\d!@#$%.*_-]*|(\S)\1+|0?1234567890?|123456789|87654321|12341234|11223344|abcd1234|1q2w3e4r(?:5t)?|qazwsx(?:edc)?|1qaz2wsx)$/i;

export function passwordLevel(pw: string): PasswordLevel {
  if (pw.length < 8) return "short";
  if (COMMON.test(pw)) return "common";
  const distinct = new Set(pw.toLowerCase()).size;
  if (pw.length < 11 || distinct < 6) return "weak";
  return pw.length >= 15 && distinct >= 8 ? "strong" : "ok";
}

/** Насколько провисает линия под полем, px */
export const SAG: Record<PasswordLevel, number> = { short: 13, common: 13, weak: 8, ok: 3, strong: 0 };
