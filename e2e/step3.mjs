// Проверка экранов стационара и поликлиники: node --env-file=.env e2e/step3.mjs
import { chromium } from "playwright-core";
import { PrismaClient } from "@prisma/client";
const BASE = process.env.BASE_URL || "http://localhost:3000";
const PW = process.env.DEMO_PASSWORD;
const prisma = new PrismaClient();
const browser = await chromium.launch({ channel: "msedge", headless: true });
const results = [];
const check = (name, cond, extra = "") => results.push((cond ? "OK   " : "FAIL ") + name + (cond ? "" : "  " + extra));
const CODE = "E2E-" + Math.floor(Math.random() * 1e6);

async function session(user) {
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  await page.goto(BASE + "/login");
  await page.fill("input[name=login]", user);
  await page.fill("input[name=password]", PW);
  await page.click("button[type=submit]:not([name])");
  await page.waitForURL((u) => u.pathname !== "/login", { timeout: 30000 });
  return { ctx, page };
}
const path = (page) => new URL(page.url()).pathname;
async function submitAndWait(page, selector) {
  await Promise.all([page.waitForLoadState("networkidle"), page.click(selector)]);
  await page.waitForTimeout(500);
}

try {
  // 1. Стационар: валидация и передача
  const H = await session("hospital1");
  await H.page.fill("input[name=code]", "123456789012");
  await H.page.selectOption("select[name=diagnosis]", "MI");
  await H.page.selectOption("select[name=clinicId]", { index: 1 });
  await H.page.fill("textarea[name=recommendations]", "Контроль давления ежедневно.");
  await H.page.check("input[name=doctorVerified]");
  await submitAndWait(H.page, "form button[type=submit]:not([name])");
  check("стационар: код как ИИН отклонён", await H.page.getByText("Похоже на ИИН").count() > 0);
  check("стационар: введённые данные сохранились после ошибки",
    (await H.page.inputValue("textarea[name=recommendations]")) === "Контроль давления ежедневно.");

  await H.page.fill("input[name=code]", CODE);
  await H.page.selectOption("select[name=diagnosis]", "MI");
  const clinicA = await H.page.locator("select[name=clinicId] option", { hasText: "«А»" }).getAttribute("value");
  await H.page.selectOption("select[name=clinicId]", clinicA);
  await H.page.fill("textarea[name=recommendations]", "Контроль давления ежедневно.");
  if (!(await H.page.isChecked("input[name=doctorVerified]"))) await H.page.check("input[name=doctorVerified]");
  await submitAndWait(H.page, "form button[type=submit]:not([name])");
  check("стационар: пациент передан (сообщение)", await H.page.getByText(CODE + " передан").count() > 0);
  check("стационар: пациент в моём списке", await H.page.locator('[data-testid=hospital-list] li[data-code="' + CODE + '"]').count() === 1);

  // 2. Поликлиника «А» сразу видит пациента
  const C1 = await session("clinic1");
  check("поликлиника А: новый пациент в очереди", await C1.page.locator('[data-testid=queue] li[data-code="' + CODE + '"]').count() === 1);

  // 3. Порядок очереди: хуже → просрочен → ≤3 дней → остальные
  const groups = await C1.page.$$eval("[data-testid=queue] li", (lis) => lis.map((li) =>
    li.querySelector("[data-worse]") ? 0 : li.querySelector("[data-deadline=overdue]") ? 1 : li.querySelector("[data-deadline=soon]") ? 2 : 3));
  check("очередь: группы идут по порядку", groups.every((g, i) => i === 0 || groups[i - 1] <= g), groups.join(""));
  check("очередь: «стало хуже» наверху", groups[0] === 0);

  // 4. Поликлиника «Б» не видит и не может открыть пациента «А»
  const C2 = await session("clinic2");
  check("поликлиника Б: чужого пациента нет в очереди", await C2.page.locator('li[data-code="' + CODE + '"]').count() === 0);
  const p = await prisma.patient.findUnique({ where: { code: CODE } });
  await C2.page.goto(BASE + "/clinic/patients/" + p.id);
  check("поликлиника Б: карточка чужого пациента -> Нет доступа", path(C2.page) === "/forbidden");
  await C2.page.goto(BASE + "/clinic/patients/does-not-exist");
  check("несуществующий пациент -> тот же ответ «Нет доступа»", path(C2.page) === "/forbidden");
  const denied = await prisma.auditLog.count({ where: { action: "DENIED", entityId: p.id } });
  check("попытка записана в журнал", denied >= 1);

  // 5. Статусы строго по порядку
  await C1.page.goto(BASE + "/clinic/patients/" + p.id);
  await submitAndWait(C1.page, "[data-action=accept]");
  check("статус -> Принят", await C1.page.locator('[data-status=ACCEPTED]').count() > 0);
  // попытка перескочить (подменяем поле формы в браузере — сервер должен отказать)
  await C1.page.evaluate(() => { const f = document.querySelector("[data-action=appoint]").form; f.querySelector("input[name=to]").value = "REGISTERED"; });
  await submitAndWait(C1.page, "[data-action=appoint]");
  check("сервер не даёт перескочить статус", await C1.page.getByText("переход не разрешён").first().waitFor({ timeout: 8000 }).then(() => true, () => false));
  check("статус остался Принят", (await prisma.patient.findUnique({ where: { id: p.id } })).status === "ACCEPTED");
  await C1.page.goto(BASE + "/clinic/patients/" + p.id);
  await submitAndWait(C1.page, "[data-action=appoint]");
  check("статус -> Записан на приём", (await prisma.patient.findUnique({ where: { id: p.id } })).status === "APPOINTED");
  await submitAndWait(C1.page, "[data-action=register]");
  const after = await prisma.patient.findUnique({ where: { id: p.id } });
  check("статус -> На наблюдении, дата постановки записана", after.status === "REGISTERED" && !!after.registeredAt);
  check("история: 4 статуса", (await prisma.statusChange.count({ where: { patientId: p.id } })) === 4);
  await H.page.reload();
  check("стационар видит новый статус", await H.page.locator('li[data-code="' + CODE + '"] [data-status=REGISTERED]').count() === 1);

  // 6. Комментарий
  await C1.page.fill("textarea[name=text]", "Тестовый комментарий");
  await submitAndWait(C1.page, "form:has(textarea[name=text]) button");
  const seen = await C1.page.getByText("Тестовый комментарий").first().waitFor({ timeout: 8000 }).then(() => true, () => false);
  check("комментарий добавлен и виден", seen && (await prisma.clinicComment.count({ where: { patientId: p.id } })) === 1);

  // 7. Отметка «стало хуже»: без комментария нельзя
  const worse = await prisma.patient.findFirst({ where: { worseFlag: true, clinic: { nameRu: { contains: "«А»" } } } });
  await C1.page.goto(BASE + "/clinic/patients/" + worse.id);
  await C1.page.evaluate(() => document.querySelector("textarea[name=comment]").removeAttribute("required") || document.querySelector("textarea[name=comment]").removeAttribute("minlength"));
  await submitAndWait(C1.page, "[data-testid=worse-panel] button");
  check("снять отметку без комментария нельзя", (await prisma.patient.findUnique({ where: { id: worse.id } })).worseFlag === true);
  await C1.page.fill("textarea[name=comment]", "Позвонили, состояние стабильное");
  await submitAndWait(C1.page, "[data-testid=worse-panel] button");
  check("отметка снята с комментарием", (await prisma.patient.findUnique({ where: { id: worse.id } })).worseFlag === false);
  // вернуть демо как было
  await prisma.patient.update({ where: { id: worse.id }, data: { worseFlag: true, worseFlagAt: worse.worseFlagAt } });
  await prisma.worseFlagEvent.deleteMany({ where: { patientId: worse.id, action: "CLEARED", comment: "Позвонили, состояние стабильное" } });

  // 8. Казахский язык на экранах
  await C1.page.click("button[value=kk]"); await C1.page.waitForTimeout(800);
  check("карточка на казахском", await C1.page.getByText("Келесі қадам").count() > 0);
  await C1.page.goto(BASE + "/clinic");
  check("очередь на казахском", await C1.page.getByText("Пациенттер кезегі").count() > 0);
  await H.page.click("button[value=kk]"); await H.page.waitForTimeout(800);
  check("стационар на казахском", await H.page.getByText("Пациентті емханаға беру").count() > 0);

  // 9. Телефон
  for (const [name, pg] of [["очередь", C1.page], ["стационар", H.page]]) {
    await pg.setViewportSize({ width: 390, height: 800 });
    const sw = await pg.evaluate(() => document.documentElement.scrollWidth);
    check("телефон (" + name + "): без горизонтальной прокрутки", sw <= 390, "scrollWidth=" + sw);
  }
} catch (e) {
  results.push("FAIL исключение: " + e.message);
} finally {
  await prisma.patient.deleteMany({ where: { code: { startsWith: "E2E-" } } });
  await prisma.$disconnect();
  await browser.close();
}
console.log(results.join("\n"));
if (results.some((r) => r.startsWith("FAIL"))) process.exit(1);
