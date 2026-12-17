// Проверка шага 4 (пациент, центр, вуз): node --env-file=.env e2e/step4.mjs
import { chromium } from "playwright-core";
import { PrismaClient } from "@prisma/client";
const BASE = process.env.BASE_URL || "http://localhost:3000";
const PW = process.env.DEMO_PASSWORD;
const prisma = new PrismaClient();
const browser = await chromium.launch({ channel: "msedge", headless: true });
const results = [];
const check = (name, cond, extra = "") => results.push((cond ? "OK   " : "FAIL ") + name + (cond ? "" : "  " + extra));
const path = (page) => new URL(page.url()).pathname;

async function login(user, lang = "ru", mobile = false) {
  const ctx = await browser.newContext(mobile ? { viewport: { width: 390, height: 844 } } : {});
  await ctx.addCookies([{ name: "lang", value: lang, url: BASE }]);
  const page = await ctx.newPage();
  await page.goto(BASE + "/login");
  await page.fill("input[name=login]", user); await page.fill("input[name=password]", PW);
  await page.click("button[type=submit]:not([name])");
  await page.waitForURL((u) => u.pathname !== "/login", { timeout: 30000 });
  return { ctx, page };
}
async function forbidden(page, url) {
  await page.goto(BASE + url);
  return path(page) === "/forbidden";
}
const noOverflow = (page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);

const p1 = await prisma.patient.findUniqueOrThrow({ where: { code: "P-0001" } });
const startedAt = new Date();
try {
  // ---------- Пациент ----------
  const P = await login("P-0001", "ru", true);
  check("пациент попадает на /patient", path(P.page) === "/patient");
  const body = await P.page.locator("main").innerText();
  check("видит свой код, приём и рекомендации", body.includes("P-0001") && body.includes("Ваш приём") && (await P.page.locator("[data-testid=rec]").innerText()).length > 10);
  check("три вопроса опроса", ["Вы получили лекарства?", "Вы знаете дату приёма?", "Вам стало хуже?"].every((q) => body.includes(q)));
  check("пометка «Демонстрационные данные»", (await P.page.locator("body").innerText()).includes("Демонстрационные данные"));
  check("сначала сигнала нет", (await P.page.locator("[data-testid=worse-alert]").count()) === 0);
  check("телефон: без горизонтальной прокрутки", await noOverflow(P.page));
  for (const [q, v] of [["gotMedicine", "yes"], ["knowsDate", "yes"], ["feltWorse", "yes"]])
    await P.page.check(`input[name=${q}][value=${v}]`);
  await P.page.click("[data-testid=survey] button[type=submit]");
  await P.page.waitForURL((u) => u.search.includes("ok=1"), { timeout: 15000 });
  const alert = await P.page.locator("[data-testid=worse-alert]").innerText().catch(() => "");
  check("после «стало хуже» — текст про 103", alert.includes("Поликлиника получила сигнал. Если состояние резко ухудшилось, звоните 103"), alert);
  const p1db = await prisma.patient.findUniqueOrThrow({ where: { id: p1.id } });
  check("в базе стоит отметка", p1db.worseFlag === true);
  for (const u of ["/clinic", "/center", "/university", "/admin", "/hospital", "/clinic/patients/" + p1.id])
    check("пациенту закрыт " + u, await forbidden(P.page, u));

  // Ответ без всех вопросов — сервер отказывает (обходим required)
  await P.page.goto(BASE + "/patient");
  await P.page.evaluate(() => document.querySelectorAll("[data-testid=survey] input").forEach((i) => i.removeAttribute("required")));
  await P.page.check("input[name=gotMedicine][value=no]");
  await P.page.click("[data-testid=survey] button[type=submit]");
  await P.page.waitForURL((u) => u.search.includes("err="), { timeout: 15000 });
  check("неполный опрос не принимается", await P.page.getByText("Ответьте на все три вопроса").waitFor({ timeout: 8000 }).then(() => true, () => false));

  // Казахский
  const PK = await login("P-0001", "kk");
  const kk = await PK.page.locator("main").innerText();
  check("пациент на казахском", ["Дәрілеріңізді алдыңыз ба?", "Қабылдау күнін білесіз бе?", "Жағдайыңыз нашарлады ма?", "103"].every((s) => kk.includes(s)));

  // ---------- Поликлиника видит сигнал наверху ----------
  const C = await login("clinic1");
  const items = await C.page.locator("[data-testid=queue] > li").evaluateAll((ls) => ls.map((l) => ({ code: l.dataset.code, worse: !!l.querySelector("[data-worse]") })));
  const idx = items.findIndex((x) => x.code === "P-0001");
  const firstNonWorse = items.findIndex((x) => !x.worse);
  check("P-0001 в группе «стало хуже» наверху очереди", idx >= 0 && items[idx].worse && (firstNonWorse === -1 || idx < firstNonWorse), JSON.stringify(items.slice(0, 5)));
  check("поликлинике закрыт центр и вуз", (await forbidden(C.page, "/center")) && (await forbidden(C.page, "/university")));

  // ---------- Центр ----------
  const Z = await login("center");
  check("центр попадает на /center", path(Z.page) === "/center");
  const ztext = await Z.page.locator("main").innerText();
  check("центр не видит коды пациентов", !/P-\d{4}/.test(ztext));
  const clinics = await prisma.organization.findMany({ where: { type: "CLINIC" } });
  let match = true; const why = [];
  for (const c of clinics) {
    const row = Z.page.locator(`[data-testid=clinics] tr[data-clinic="${c.nameRu}"]`);
    const total = await prisma.patient.count({ where: { clinicId: c.id } });
    const reg = await prisma.patient.count({ where: { clinicId: c.id, status: "REGISTERED" } });
    const worse = await prisma.patient.count({ where: { clinicId: c.id, worseFlag: true } });
    const got = { total: await row.locator("[data-k=total]").innerText(), reg: await row.locator("[data-k=registered]").innerText(), worse: await row.locator("[data-k=worse]").innerText() };
    if (+got.total !== total || +got.reg !== reg || +got.worse !== worse) { match = false; why.push(c.nameRu, JSON.stringify(got), total, reg, worse); }
  }
  check("цифры центра совпадают с базой", match, why.join(" "));
  // «Мало данных» там, где в группе < 5
  let small = 0;
  for (const c of clinics) for (const d of ["MI", "STROKE", "T2DM"])
    if ((await prisma.patient.count({ where: { clinicId: c.id, diagnosis: d } })) < 5) small++;
  for (const d of ["MI", "STROKE", "T2DM"]) if ((await prisma.patient.count({ where: { diagnosis: d } })) < 5) small++;
  const fewCells = await Z.page.locator("[data-testid=diag] [data-few]").count();
  check("«Мало данных» ровно в группах меньше 5", fewCells === small, `ячеек ${fewCells}, ожидалось ${small}`);
  check("центру закрыты пациенты", (await forbidden(Z.page, "/clinic/patients/" + p1.id)) && (await forbidden(Z.page, "/patient")));
  const ZK = await login("center", "kk");
  check("центр на казахском", (await ZK.page.locator("main").innerText()).includes("Емханалар бойынша жиынтық"));

  // ---------- Вуз ----------
  const U = await login("university", "ru", true);
  check("вуз попадает на /university", path(U.page) === "/university");
  const t1 = "[data-task='1']";
  check("до ответа объяснения нет", (await U.page.locator(t1 + " [data-result]").count()) === 0);
  await U.page.check(t1 + " input[value=A]"); await U.page.click(t1 + " button");
  await U.page.waitForURL((u) => u.search.includes("done=1"), { timeout: 15000 });
  check("неверный ответ отмечен и объяснён", (await U.page.locator(t1 + " [data-result=bad]").innerText()).includes("Правильный ответ: B"));
  await U.page.check(t1 + " input[value=B]"); await U.page.click(t1 + " button");
  await U.page.waitForURL((u) => u.search.includes("done=1"), { timeout: 15000 });
  await U.page.waitForSelector(t1 + " [data-result=ok]");
  check("верный ответ засчитан", (await U.page.locator(t1 + " [data-result=ok]").count()) === 1);
  check("результат: верно сейчас 1, с первой попытки 0",
    (await U.page.locator("[data-testid=score] [data-k=now]").innerText()) === "1" && (await U.page.locator("[data-testid=score] [data-k=first]").innerText()) === "0");
  // подмена ответа в браузере
  await U.page.evaluate(() => { const i = document.querySelector("[data-task='2'] input[value=A]"); i.value = "Z"; i.checked = true; });
  await U.page.click("[data-task='2'] button");
  await U.page.waitForURL((u) => u.search.includes("err="), { timeout: 15000 });
  check("подменённый ответ отклонён сервером", (await prisma.trainingAttempt.count({ where: { answer: "Z" } })) === 0);
  check("телефон: без горизонтальной прокрутки (вуз)", await noOverflow(U.page));
  check("вузу закрыты пациенты", (await forbidden(U.page, "/clinic/patients/" + p1.id)) && (await forbidden(U.page, "/center")));
  const UK = await login("university", "kk");
  const uk = await UK.page.locator("main").innerText();
  check("вуз на казахском", uk.includes("Кімге бірінші қоңырау шалу керек?") && uk.includes("Дұрыс"));

  const views = await prisma.auditLog.count({ where: { at: { gte: startedAt }, action: "VIEW", entity: "screen", entityId: { in: ["center", "university"] } } });
  const denied = await prisma.auditLog.count({ where: { at: { gte: startedAt }, action: "DENIED" } });
  check("журнал: просмотры и отказы записаны", views >= 2 && denied >= 6, `views=${views} denied=${denied}`);
} catch (e) {
  results.push("FAIL исключение: " + e.message);
} finally {
  // Убираем за собой
  const uni = await prisma.user.findUnique({ where: { login: "university" } });
  if (uni) await prisma.trainingAttempt.deleteMany({ where: { userId: uni.id } });
  await prisma.surveyResponse.deleteMany({ where: { patientId: p1.id, at: { gte: startedAt } } });
  await prisma.worseFlagEvent.deleteMany({ where: { patientId: p1.id, at: { gte: startedAt } } });
  await prisma.patient.update({ where: { id: p1.id }, data: { worseFlag: p1.worseFlag, worseFlagAt: p1.worseFlagAt } });
  await browser.close(); await prisma.$disconnect();
}
console.log(results.join("\n"));
const fails = results.filter((r) => r.startsWith("FAIL")).length;
console.log(`\n${results.length - fails} из ${results.length} проверок прошли`);
process.exit(fails ? 1 : 0);
