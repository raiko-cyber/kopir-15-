import { NextResponse } from "next/server";
import { attemptLogin } from "@/lib/login";

/**
 * Вход без перезагрузки страницы: ответ приходит в форму, и та успевает показать анимацию.
 * Запросы с чужих сайтов отклоняем (у server actions такая проверка встроена, здесь делаем сами).
 */
export async function POST(req: Request) {
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  let from: string | null = null;
  try { from = new URL(req.headers.get("origin") ?? "").host; } catch { /* нет или неверный Origin */ }
  if (!host || from !== host) return NextResponse.json({ ok: false, reason: "origin" }, { status: 403 });

  let fd: FormData;
  try { fd = await req.formData(); } catch { return NextResponse.json({ ok: false, reason: "form" }, { status: 400 }); }
  return NextResponse.json(await attemptLogin(fd), { headers: { "Cache-Control": "no-store" } });
}
