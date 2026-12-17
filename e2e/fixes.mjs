// Исправления из проверки: node --env-file=.env e2e/fixes.mjs
import { chromium } from "playwright-core";
import { PrismaClient } from "@prisma/client";
const BASE = process.env.BASE_URL || "http://localhost:3000";
const PW = process.env.DEMO_PASSWORD;
const prisma = new PrismaClient();
const browser = await chromium.launch({ channel: "msedge", headless: true });
const results = [];
const check = (name, cond, extra = "") => results.push((cond ? "OK   " : "FAIL ") + name + (cond ? "" : "  " + extra));
const RUN = String(Math.floor(Math.random() * 1e5));
// Время в Алматы в формате поля datetime-local
const almaty = (d) => d.toLocaleString("sv-SE", { timeZone: "Asia/Almaty" }).replace(" ", "T").slice(0, 16);

async function login(user, opts = {}, lang = "ru") {
  const ctx = await browser.newContext(opts); await ctx.addCookies([{ name: "lang", value: lang, url: BASE }]);
  const page = await ctx.newPage();
  await page.goto(BASE + "/login");
  await page.fill("input[name=login]", user); await page.fill("input[name=password]", PW);
  await page.click("button[type=submit]:not([name])");
  await page.waitForURL((u) => u.pathname !== "/login", { timeout: 20000 });
  return page;
}
const enter = (login, password) => fetch(BASE + "/login/enter", { method: "POST", headers: { Origin: BASE }, body: new URLSearchParams({ login, password }) }).then((r) => r.json());
async function submitAppt(page, value) {
  const form = page.locator("form:has(input[name=appointmentAt])").last();
  await form.locator("input[name=appointmentAt]").evaluate((el, v) => { el.removeAttribute("min"); el.value = v; }, value);
  const before = page.url();
  await form.locator("button[type=submit]").click();
  await page.waitForURL((u) => u.href !== before && (u.search.includes("ok=") || u.search.includes("err=")), { timeout: 15000 });
  return new URL(page.url()).search;
}

try {
  // 1. Приём не раньше текущего времени — и при записи, и при переносе
  const clinic = await prisma.organization.findFirst({ where: { type: "CLINIC", nameRu: { contains: "«А»" } } });
  const acc = await prisma.patient.findFirst({ where: { clinicId: clinic.id, status: "ACCEPTED" } });
  const C = await login("clinic1");
  await C.goto(BASE + "/clinic/patients/" + acc.id);
  const minAttr = await C.locator("form:has(input[name=appointmentAt]) input[name=appointmentAt]").last().getAttribute("min");
  check("в поле даты min не раньше текущего времени", minAttr >= almaty(new Date(Date.now() - 120_000)), minAttr);
  const past = almaty(new Date(Date.now() - 2 * 3600_000));
  check("запись на прошедшее время отклонена", (await submitAppt(C, past)).includes("err=err.appointment"));
  check("после отказа статус не изменился", (await prisma.patient.findUnique({ where: { id: acc.id } })).status === "ACCEPTED");
  check("текст ошибки про прошлое", await C.getByText("не в прошлом").first().waitFor({ timeout: 8000 }).then(() => true, () => false));
  const future = almaty(new Date(Date.now() + 2 * 86400_000));
  check("запись на будущее проходит", (await submitAppt(C, future)).includes("ok=1"));
  const ap = await prisma.patient.findUnique({ where: { id: acc.id } });
  check("статус «записан»", ap.status === "APPOINTED");
  check("перенос на прошедшее время отклонён", (await submitAppt(C, past)).includes("err=err.appointment"));
  check("после отказа дата приёма та же", (await prisma.patient.findUnique({ where: { id: acc.id } })).appointmentAt.getTime() === ap.appointmentAt.getTime());

  // 2. Своя страница 404 на двух языках
  const P = await (await browser.newContext()).newPage();
  const r404 = await P.goto(BASE + "/net-takoy-stranicy-" + RUN);
  check("404: код ответа 404", r404.status() === 404, String(r404.status()));
  check("404: своя страница на русском", (await P.locator("[data-testid=not-found]").innerText()).includes("Страница не найдена"));
  check("404: в стиле сайта (шапка и панель)", (await P.locator("header").count()) > 0 && (await P.locator(".panel[data-testid=not-found]").count()) === 1);
  const K = await browser.newContext(); await K.addCookies([{ name: "lang", value: "kk", url: BASE }]);
  const PK = await K.newPage(); await PK.goto(BASE + "/clinic/patients/x/y/z");
  check("404: на казахском", (await PK.locator("[data-testid=not-found]").innerText()).includes("Бет табылмады"));

  // 3. «По диагнозам» на телефоне 390
  const M = await login("clinic1", { viewport: { width: 390, height: 844 } }, "kk");
  await M.locator("details summary").first().click();
  check("390: карточки по диагнозам видны, таблица скрыта", await M.locator("[data-testid=by-diag-cards]").isVisible() && !(await M.locator("details table").isVisible()));
  check("390: без горизонтальной прокрутки", (await M.evaluate(() => document.documentElement.scrollWidth)) <= 390);
  const W = await login("clinic1", { viewport: { width: 1200, height: 900 } });
  await W.locator("details summary").first().click();
  check("широкий экран: таблица по диагнозам", await W.locator("details table").isVisible());

  // 4. Счётчик ошибок входа в базе
  const lg = "thr-" + RUN;
  for (let i = 0; i < 5; i++) await enter(lg, "wrong");
  check("5 ошибок по логину — пауза", (await enter(lg, "wrong")).reason === "locked");
  const row = await prisma.loginThrottle.findUnique({ where: { key: "login:" + lg } });
  check("счётчик лежит в базе", !!row && row.until > new Date());
  await prisma.loginThrottle.deleteMany({ where: { key: { startsWith: "ip:" } } });
  for (let i = 0; i < 49; i++) await enter("ip-" + RUN + "-" + i, "wrong");
  check("49 ошибок с адреса — верный вход ещё проходит", (await enter("clinic1", PW)).ok === true);
  for (let i = 49; i < 51; i++) await enter("ip-" + RUN + "-" + i, "wrong");
  check("50 ошибок с адреса за 15 минут — пауза для всех логинов адреса", (await enter("clinic1", PW)).reason === "locked");
  await prisma.loginThrottle.deleteMany({ where: { key: { startsWith: "ip:" } } });
  check("после снятия паузы вход снова работает", (await enter("clinic1", PW)).ok === true);

  // Подделка адреса: cf-connecting-ip ставит Cloudflare, x-forwarded-for посетитель может дописать сам
  const from = (real, fake, login, pw) => fetch(BASE + "/login/enter", { method: "POST", headers: { Origin: BASE, "cf-connecting-ip": real, "x-forwarded-for": fake + ", " + real }, body: new URLSearchParams({ login, password: pw }) }).then((r) => r.json());
  for (let i = 0; i < 50; i++) await from("203.0.113.9", "198.51.100.7", "sp-" + RUN + "-" + i, "wrong");
  check("чужой адрес нельзя заблокировать подделкой", (await from("198.51.100.7", "198.51.100.7", "hospital1", PW)).ok === true);
  check("блокируется настоящий адрес", (await from("203.0.113.9", "192.0.2.1", "hospital1", PW)).reason === "locked");
  await prisma.loginThrottle.deleteMany({ where: { key: { startsWith: "ip:" } } });

  // 5. ИИН и телефон в рекомендациях
  const H = await login("hospital1");
  async function transfer(code, rec) {
    await H.goto(BASE + "/hospital");
    await H.fill("input[name=code]", code); await H.selectOption("select[name=diagnosis]", "MI");
    await H.selectOption("select[name=clinicId]", { index: 1 });
    await H.fill("textarea[name=recommendations]", rec); await H.check("input[name=doctorVerified]");
    await H.click("form:has(input[name=code]) button[type=submit]");
    await H.waitForTimeout(300);
    await H.locator(".panel:has(input[name=code]) [role=alert], .panel:has(input[name=code]) [role=status]").first().waitFor({ timeout: 15000 });
    return H.locator(".panel:has(input[name=code])").innerText();
  }
  const PERS = "похоже на ИИН или номер телефона";
  check("телефон +7 701 123 45 67 не пропускается", (await transfer("FIX-A" + RUN, "Звонить дочери +7 (701) 123-45-67 каждый день.")).includes(PERS));
  check("телефон 87011234567 не пропускается", (await transfer("FIX-B" + RUN, "Связь: 87011234567")).includes(PERS));
  check("ИИН не пропускается", (await transfer("FIX-C" + RUN, "Пациент ИИН 900101 300123, контроль АД.")).includes(PERS));
  check("пациенты с личными данными не созданы", (await prisma.patient.count({ where: { code: { startsWith: "FIX-" } } })) === 0);
  check("обычные рекомендации с дозами проходят", (await transfer("FIX-D" + RUN, "Аспирин 75 мг 1 раз в день. АД 130/80. Приём через 10 дней.")).includes("FIX-D" + RUN + " передан"));

  // 6. Запятая в процентах
  const CE = await login("center");
  const ctext = await CE.locator("main").innerText();
  check("центр: в процентах запятая, не точка", !/\d\.\d+%/.test(ctext) && /\d,\d%|\d%/.test(ctext));
  const cl = await C.goto(BASE + "/clinic").then(() => C.locator("main").innerText());
  check("поликлиника: в процентах нет точки", !/\d\.\d+%/.test(cl));

  // 7. Старые сессии удаляются при входе
  const u = await prisma.user.findUnique({ where: { login: "hospital1" } });
  const old = await prisma.session.create({ data: { userId: u.id, tokenHash: "old-" + RUN, expiresAt: new Date(Date.now() - 3600_000) } });
  await login("hospital1");
  check("истёкшая сессия удалена при входе", !(await prisma.session.findUnique({ where: { id: old.id } })));
  check("действующие сессии остались", (await prisma.session.count({ where: { expiresAt: { gt: new Date() } } })) > 0);
} catch (e) {
  results.push("FAIL исключение: " + e.message);
} finally {
  await prisma.patient.deleteMany({ where: { code: { startsWith: "FIX-" } } });
  await prisma.loginThrottle.deleteMany({ where: { OR: [{ key: { startsWith: "ip:" } }, { key: { contains: RUN } }] } });
  await prisma.$disconnect();
  await browser.close();
}
console.log(results.join("\n"));
const fails = results.filter((r) => r.startsWith("FAIL")).length;
console.log(`\n${results.length - fails} из ${results.length} проверок прошли`);
process.exit(fails ? 1 : 0);
