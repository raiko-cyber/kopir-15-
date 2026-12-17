// Счётчики ошибок в базе (таблица LoginThrottle): вход, первый вход пациента.
import { headers } from "next/headers";
import { prisma } from "./db";

export const WINDOW_MIN = 15;

/**
 * Адрес посетителя. Render стоит за Cloudflare: cf-connecting-ip ставит она сама, подделать его нельзя.
 * x-forwarded-for посетитель может дописать сам, поэтому берём из него только последний адрес (от ближайшего прокси).
 */
export async function clientIp() {
  const h = await headers();
  return (h.get("cf-connecting-ip")?.trim() || h.get("x-forwarded-for")?.split(",").at(-1)?.trim() || "local").slice(0, 64);
}

// Колонки без часового пояса и хранят UTC (так пишет Prisma), поэтому сравниваем с timezone('utc', now()).
/** Атомарно +1 в окне 15 минут; возвращает число попыток в окне */
export async function bump(key: string): Promise<number> {
  const rows = await prisma.$queryRaw<{ n: number }[]>`
    INSERT INTO "LoginThrottle" ("key", "n", "windowStart") VALUES (${key}, 1, timezone('utc', now()))
    ON CONFLICT ("key") DO UPDATE SET
      "n" = CASE WHEN "LoginThrottle"."windowStart" < timezone('utc', now()) - interval '15 minutes' THEN 1 ELSE "LoginThrottle"."n" + 1 END,
      "windowStart" = CASE WHEN "LoginThrottle"."windowStart" < timezone('utc', now()) - interval '15 minutes' THEN timezone('utc', now()) ELSE "LoginThrottle"."windowStart" END
    RETURNING "n"`;
  return Number(rows[0]?.n ?? 0);
}
