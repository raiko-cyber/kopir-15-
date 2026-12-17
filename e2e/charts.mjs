// Диаграммы поликлиники и центра: node --env-file=.env e2e/charts.mjs
import { chromium } from "playwright-core";
import { PrismaClient } from "@prisma/client";
const BASE = process.env.BASE_URL || "http://localhost:3000";
const PW = process.env.DEMO_PASSWORD;
const prisma = new PrismaClient();
const browser = await chromium.launch({ channel: "msedge", headless: true });
const results = [];
const check = (name, cond, extra = "") => results.push((cond ? "OK   " : "FAIL ") + name + (cond ? "" : "  " + extra));
const ORDER = ["TRANSFERRED", "ACCEPTED", "APPOINTED", "REGISTERED"];

async function login(user, opts = {}, lang = "ru") {
  const ctx = await browser.newContext(opts); await ctx.addCookies([{ name: "lang", value: lang, url: BASE }]);
  const page = await ctx.newPage();
  await page.goto(BASE + "/login");
  await page.fill("input[name=login]", user); await page.fill("input[name=password]", PW);
  await page.click("button[type=submit]:not([name])");
  await page.waitForURL((u) => u.pathname !== "/login", { timeout: 20000 });
  return page;
}
// Последний ответ каждого пациента — считаем сами по базе
async function lastAnswers(where) {
  const rows = await prisma.surveyResponse.findMany({ where, orderBy: { at: "desc" } });
  const seen = new Map(); for (const r of rows) if (!seen.has(r.patientId)) seen.set(r.patientId, r);
  return [...seen.values()];
}
async function chartChecks(page, label, patients, answers) {
  const total = patients.length;
  const funnel = page.locator("[data-testid=chart-funnel]");
  if (total >= 5) {
    const got = await funnel.locator("[data-k]").evaluateAll((els) => els.map((e) => [e.dataset.k, Number(e.dataset.n)]));
    const want = ORDER.map((s, i) => [s, patients.filter((p) => ORDER.indexOf(p.status) >= i).length]);
    check(label + ": путь пациента совпадает с базой", JSON.stringify(got) === JSON.stringify(want), JSON.stringify(got) + " vs " + JSON.stringify(want));
    check(label + ": рядом с процентом числа «N из M»", (await funnel.innerText()).includes(want[1][1] + " из " + total));
  }
  const weekly = page.locator("[data-testid=chart-weekly]");
  if ((await weekly.getAttribute("data-few")) === "0") {
    const bars = await weekly.locator("[data-week]").evaluateAll((els) => els.map((e) => [Number(e.dataset.discharged), Number(e.dataset.ontime)]));
    const sum = bars.reduce((s, b) => s + b[0], 0);
    const since = new Date(Date.now() - 7 * 7 * 86400000);
    const inWindow = patients.filter((p) => p.dischargeDate > since).length;
    check(label + ": не больше 8 недель, пустых недель в начале нет", bars.length >= 1 && bars.length <= 8 && bars[0][0] > 0, JSON.stringify(bars));
    check(label + ": выписано по неделям = пациенты в базе (все демо за 7 недель)", sum === inWindow, sum + " vs " + inWindow);
    check(label + ": взято в срок не больше выписанных", bars.every(([a, b]) => b <= a));
  }
  const survey = page.locator("[data-testid=chart-survey]");
  if (answers.length >= 5) {
    const got = await survey.locator("[data-k]").evaluateAll((els) => els.map((e) => Number(e.dataset.n)));
    const want = ["gotMedicine", "knowsDate", "feltWorse"].map((k) => answers.filter((a) => a[k]).length);
    check(label + ": опрос — последний ответ каждого", JSON.stringify(got) === JSON.stringify(want), got + " vs " + want);
  } else check(label + ": опрос меньше 5 ответов — «Мало данных»", (await survey.getAttribute("data-few")) === "1" && (await survey.innerText()).includes("Мало данных"));
  const figs = await page.locator("[data-testid=charts] figure").evaluateAll((els) => els.map((f) => ({
    sr: f.querySelector(".sr-only")?.textContent?.length ?? 0,
    hidden: !!f.querySelector(":scope > div[aria-hidden]"),
    red: [...f.querySelectorAll("[fill]")].filter((e) => e.getAttribute("fill").toLowerCase() === "#dc2626").map((e) => e.closest("[data-k]")?.dataset.k ?? "?"),
  })));
  check(label + ": 4 диаграммы, у каждой текст для чтения с экрана", figs.length === 4 && figs.every((f) => f.sr > 10 && f.hidden));
  check(label + ": красный только у «стало хуже»", figs.flatMap((f) => f.red).every((k) => k === "feltWorse"));
}

try {
  const c1 = await prisma.organization.findFirst({ where: { type: "CLINIC", nameRu: { contains: "«А»" } } });
  const P1 = await prisma.patient.findMany({ where: { clinicId: c1.id } });
  const A1 = await lastAnswers({ patient: { clinicId: c1.id } });
  const C = await login("clinic1");
  await C.locator("[data-testid=charts]").waitFor();
  const gauge = C.locator("[data-testid=chart-gauge]");
  const cards = await C.locator("[data-testid=rate]").locator("xpath=..").locator("dd").allInnerTexts();
  const [, onTime, registered, overdue] = cards.map((s) => Number(s.replace(/\D/g, "")));
  const denom = registered + overdue;
  check("поликлиника: «Мало данных» считается по пациентам группы, а не по знаменателю", P1.length >= 5 && (await gauge.getAttribute("data-few")) === "0", P1.length + " пациентов, знаменатель " + denom);
  check("у поликлиники «А» не меньше 5 ответивших", A1.length >= 5, String(A1.length));
  const order = await C.evaluate(() => { const y = (s) => document.querySelector(s)?.getBoundingClientRect().top ?? -1;
    return [y("[data-testid=queue]"), y("[data-testid=registered-list]"), y("[data-testid=charts]")]; });
  check("поликлиника: диаграммы ниже очереди и списка «На наблюдении»", order[2] > order[0] && order[2] > order[1] && order[1] > 0, order.join(","));
  if (denom < 1) check("поликлиника: некого считать — «Нет данных»", (await gauge.innerText()).includes("Нет данных"));
  else {
    const g = await gauge.locator("[data-pct]").evaluate((e) => ({ ...e.dataset }));
    check("поликлиника: доля в срок = computeRate", Number(g.ontime) === onTime && Number(g.denom) === denom, JSON.stringify(g));
    check("поликлиника: рядом с процентом «N из M»", (await gauge.innerText()).includes(onTime + " из " + denom));
  }
  await chartChecks(C, "поликлиника", P1, A1);
  check("поликлиника видит только своих: «Передан» = своих пациентов", Number(await C.locator("[data-testid=chart-funnel] [data-k=TRANSFERRED]").getAttribute("data-n")) === P1.length);

  const all = await prisma.patient.findMany();
  const AA = await lastAnswers({});
  const CE = await login("center");
  await CE.locator("[data-testid=charts]").waitFor();
  await chartChecks(CE, "центр", all, AA);
  const cgEl = CE.locator("[data-testid=chart-gauge] [data-pct]");
  const cg = await cgEl.evaluate((e) => ({ ...e.dataset }));
  const overallText = (await CE.locator("[data-testid=overall]").innerText()).match(/([\d.,]+)%/)?.[1]?.replace(",", ".");
  check("центр: полукруг = общая доля в срок", Number(cg.pct) === Number(overallText), cg.pct + " vs " + overallText);
  check("центр: рядом с процентом «N из M»", (await CE.locator("[data-testid=gauge-of]").innerText()) === cg.ontime + " из " + cg.denom);
  check("центр: про ответы опроса — только сводка", (await CE.locator("main").innerText()).includes("Ответы на опросы — только сводкой, без ответов отдельных пациентов"));
  check("центр: на странице нет кодов пациентов", !/\bP-\d{4}\b/.test(await CE.locator("main").innerText()));
  check("центр: в разметке диаграмм нет кодов", !/P-\d{4}/.test(await CE.locator("[data-testid=charts]").innerHTML()));

  const org = await prisma.organization.create({ data: { type: "CLINIC", nameRu: "E2E-диаграммы", nameKk: "E2E-диаграммалар" } });
  const bcrypt = (await import("bcryptjs")).default;
  await prisma.user.create({ data: { login: "e2e-charts", role: "CLINIC", organizationId: org.id, passwordHash: await bcrypt.hash(PW, 10) } });
  const h = await prisma.organization.findFirst({ where: { type: "HOSPITAL" } });
  for (let i = 0; i < 3; i++) await prisma.patient.create({ data: { code: "E2E-CH-" + i, diagnosis: "MI", dischargeDate: new Date(Date.now() - (5 + i) * 86400000), hospitalId: h.id, clinicId: org.id, recommendations: "Контроль.", doctorVerified: true, status: "REGISTERED", registeredAt: new Date() } });
  const F = await login("e2e-charts");
  const fews = await F.locator("[data-testid=charts] figure").evaluateAll((els) => els.map((e) => e.dataset.few));
  check("3 пациента: все 4 диаграммы — «Мало данных»", fews.length === 4 && fews.every((x) => x === "1"), fews.join(","));
  check("«Мало данных»: чисел нет", !(await F.locator("[data-testid=charts]").innerText()).match(/\d+ из \d+/));

  for (const who of ["clinic1", "center"]) {
    const M = await login(who, { viewport: { width: 390, height: 844 } }, "kk");
    await M.locator("[data-testid=charts]").waitFor();
    check(who + ": телефон 390 — без горизонтальной прокрутки", (await M.evaluate(() => document.documentElement.scrollWidth)) <= 390);
    const wide = await M.locator("[data-testid=charts] figure").evaluateAll((els) => els.filter((e) => e.getBoundingClientRect().right > 390).length);
    check(who + ": диаграммы помещаются в 390", wide === 0);
    const txt = await M.locator("[data-testid=charts]").innerText();
    check(who + ": на казахском", txt.includes("Пациенттің жолы") && txt.includes("Мерзімінде үлесі"));
    if (who === "center") check("центр: сводка опроса — текст на казахском", (await M.locator("main").innerText()).includes("тек жиынтық түрінде"));
  }
} catch (e) {
  results.push("FAIL исключение: " + e.message);
} finally {
  await prisma.patient.deleteMany({ where: { code: { startsWith: "E2E-CH-" } } });
  await prisma.user.deleteMany({ where: { login: "e2e-charts" } });
  await prisma.organization.deleteMany({ where: { nameRu: "E2E-диаграммы" } });
  await prisma.$disconnect();
  await browser.close();
}
console.log(results.join("\n"));
const fails = results.filter((r) => r.startsWith("FAIL")).length;
console.log(`\n${results.length - fails} из ${results.length} проверок прошли`);
process.exit(fails ? 1 : 0);
