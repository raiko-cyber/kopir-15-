// Сквозной путь через кнопки демо-входа: выписка → приём → визит → наблюдение.
// node --env-file=.env e2e/flow.mjs   (SHOT_DIR=папка — сохранить скриншоты)
import { chromium } from "playwright-core";
import { PrismaClient } from "@prisma/client";
const BASE = process.env.BASE_URL || "http://localhost:3000";
const SHOT = process.env.SHOT_DIR;
const prisma = new PrismaClient();
const browser = await chromium.launch({ channel: "msedge", headless: true });
const results = [];
const check = (name, cond, extra = "") => results.push((cond ? "OK   " : "FAIL ") + name + (cond ? "" : "  " + extra));
const CODE = "FLOW-" + Math.floor(Math.random() * 1e5);
const shot = async (page, name) => { if (SHOT) await page.screenshot({ path: SHOT + "/" + name + ".png", fullPage: true }); };
const errors = [];

async function demo(which, mobile = false) {
  const ctx = await browser.newContext(mobile ? { viewport: { width: 390, height: 844 } } : { viewport: { width: 1280, height: 900 } });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push(which + ": " + e.message));
  page.on("console", (m) => { if (m.type() === "error") errors.push(which + " console: " + m.text()); });
  await page.goto(BASE + "/login");
  await Promise.all([page.waitForURL((u) => u.pathname !== "/login", { timeout: 30000 }), page.click("[data-testid=demo-login] button[value=" + which + "]")]);
  return { ctx, page };
}
const path = (page) => new URL(page.url()).pathname;
async function submit(page, sel) {
  await Promise.all([page.waitForLoadState("networkidle"), page.click(sel)]);
  await page.waitForTimeout(400);
}

try {
  // Страница входа: нет кнопки администратора, нет пароля в HTML
  const L = await (await browser.newContext()).newPage();
  await L.goto(BASE + "/login");
  await shot(L, "01-login");
  const html = await L.content();
  check("вход: две демо-кнопки", (await L.locator("[data-testid=demo-login] button").count()) === 2);
  check("вход: нет кнопки администратора", !/admin/i.test(await L.locator("[data-testid=demo-login]").innerHTML()));
  check("вход: пароль не попал в HTML", !html.includes(process.env.DEMO_PASSWORD));

  // 1. Больница
  const H = await demo("hospital");
  check("больница: демо-кнопка ведёт на /hospital", path(H.page) === "/hospital");
  await H.page.fill("input[name=code]", CODE);
  await H.page.selectOption("select[name=diagnosis]", "STROKE");
  const clinicA = await H.page.locator("select[name=clinicId] option", { hasText: "«А»" }).getAttribute("value");
  await H.page.selectOption("select[name=clinicId]", clinicA);
  await H.page.fill("textarea[name=recommendations]", "Контроль давления, упражнения по плану реабилитации.");
  await H.page.check("input[name=doctorVerified]");
  await submit(H.page, "form button[type=submit]:not([name])");
  check("больница: выписка оформлена", await H.page.getByText(CODE + " передан").count() > 0);
  await shot(H.page, "02-hospital-sent");
  const p = await prisma.patient.findUnique({ where: { code: CODE } });
  check("в базе: статус Передан", p?.status === "TRANSFERRED");

  // 2. Поликлиника
  const C = await demo("clinic");
  check("поликлиника: демо-кнопка ведёт на /clinic", path(C.page) === "/clinic");
  check("поликлиника: новый пациент в очереди", (await C.page.locator('[data-testid=queue] li[data-code="' + CODE + '"]').count()) === 1);
  await shot(C.page, "03-clinic-queue");
  await C.page.goto(BASE + "/clinic/patients/" + p.id);
  await submit(C.page, "[data-action=accept]");
  check("приём в поликлинике", (await prisma.patient.findUnique({ where: { id: p.id } })).status === "ACCEPTED");
  await shot(C.page, "04-accepted");
  await submit(C.page, "[data-action=appoint]");
  const ap = await prisma.patient.findUnique({ where: { id: p.id } });
  check("назначен визит (дата записана)", ap.status === "APPOINTED" && !!ap.appointmentAt);
  await shot(C.page, "05-appointed");
  await submit(C.page, "[data-action=register]");
  const rg = await prisma.patient.findUnique({ where: { id: p.id } });
  check("поставлен на наблюдение", rg.status === "REGISTERED" && !!rg.registeredAt);
  check("экран: «На наблюдении»", (await C.page.locator("main").innerText()).includes("динамическом наблюдении"));
  await shot(C.page, "06-registered");

  // 3. Больница видит итог
  await H.page.reload();
  check("больница видит «На наблюдении»", (await H.page.locator('li[data-code="' + CODE + '"]').innerText()).includes("На наблюдении"));
  check("история: 4 записи", (await prisma.statusChange.count({ where: { patientId: p.id } })) === 4);

  // 4. Телефон
  const HM = await demo("hospital", true); await shot(HM.page, "07-mobile-hospital");
  const CM = await demo("clinic", true); await shot(CM.page, "08-mobile-clinic");
  await CM.page.goto(BASE + "/clinic/patients/" + p.id); await shot(CM.page, "09-mobile-card");
  const LM = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage();
  await LM.goto(BASE + "/login"); await shot(LM, "10-mobile-login");
  for (const [n, pg] of [["вход", LM], ["больница", HM.page], ["поликлиника", CM.page]]) {
    const sw = await pg.evaluate(() => document.documentElement.scrollWidth);
    check("телефон (" + n + "): без горизонтальной прокрутки", sw <= 390, "scrollWidth=" + sw);
  }
  check("ошибок JavaScript в браузере нет", errors.length === 0, errors.join(" ; "));
} catch (e) {
  results.push("FAIL исключение: " + e.message);
} finally {
  await prisma.patient.deleteMany({ where: { code: { startsWith: "FLOW-" } } });
  await prisma.$disconnect();
  await browser.close();
}
console.log(results.join("\n"));
const fails = results.filter((r) => r.startsWith("FAIL")).length;
console.log(`\n${results.length - fails} из ${results.length} проверок прошли`);
process.exit(fails ? 1 : 0);
