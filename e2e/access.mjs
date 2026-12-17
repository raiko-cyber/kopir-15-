// Права доступа: node --env-file=.env e2e/access.mjs
import { chromium } from "playwright-core";
import { PrismaClient } from "@prisma/client";
const BASE = process.env.BASE_URL || "http://localhost:3000";
const PW = process.env.DEMO_PASSWORD;
const prisma = new PrismaClient();
const browser = await chromium.launch({ channel: "msedge", headless: true });
const results = [];
const check = (name, cond, extra = "") => results.push((cond ? "OK   " : "FAIL ") + name + (cond ? "" : "  " + extra));
const path = (page) => new URL(page.url()).pathname;
async function login(user) {
  const ctx = await browser.newContext(); const page = await ctx.newPage();
  await page.goto(BASE + "/login");
  await page.fill("input[name=login]", user); await page.fill("input[name=password]", PW);
  await Promise.all([page.waitForURL((u) => u.pathname !== "/login", { timeout: 30000 }), page.click("button[type=submit]:not([name])")]);
  return page;
}
const codesOn = async (page, sel) => page.locator(sel + " li[data-code]").evaluateAll((ls) => ls.map((l) => l.dataset.code));
try {
  const orgs = Object.fromEntries((await prisma.organization.findMany()).map((o) => [o.nameRu, o.id]));
  const h1 = orgs["Демо-стационар №1"], h2 = orgs["Демо-стационар №2"], cA = orgs["Демо-поликлиника «А»"], cB = orgs["Демо-поликлиника «Б»"];
  const dbCodes = async (where) => (await prisma.patient.findMany({ where, select: { code: true } })).map((p) => p.code).sort();

  // Больницы: каждая видит только своих
  for (const [u, id] of [["hospital1", h1], ["hospital2", h2]]) {
    const pg = await login(u);
    const seen = (await codesOn(pg, "[data-testid=hospital-list]")).sort();
    const own = await dbCodes({ hospitalId: id });
    check(u + ": видит ровно своих пациентов (" + own.length + ")", JSON.stringify(seen) === JSON.stringify(own), seen.length + " vs " + own.length);
    const foreign = await prisma.patient.findFirst({ where: { hospitalId: { not: id } } });
    await pg.goto(BASE + "/clinic/patients/" + foreign.id);
    check(u + ": карточка поликлиники закрыта", path(pg) === "/forbidden");
    for (const r of ["/clinic", "/admin", "/center", "/university", "/patient"]) { await pg.goto(BASE + r); check(u + ": закрыт " + r, path(pg) === "/forbidden"); }
  }
  // Поликлиники: каждая видит только своих
  for (const [u, id] of [["clinic1", cA], ["clinic2", cB]]) {
    const pg = await login(u);
    const seen = [...(await codesOn(pg, "[data-testid=queue]")), ...(await codesOn(pg, "[data-testid=registered-list]"))];
    const own = await dbCodes({ clinicId: id });
    const uniq = [...new Set(seen)].sort();
    check(u + ": видит только своих пациентов", uniq.every((c) => own.includes(c)) && uniq.length === own.length, uniq.length + " vs " + own.length);
    const foreign = await prisma.patient.findFirst({ where: { clinicId: { not: id } } });
    await pg.goto(BASE + "/clinic/patients/" + foreign.id);
    check(u + ": чужая карточка -> Нет доступа", path(pg) === "/forbidden");
    for (const r of ["/hospital", "/admin"]) { await pg.goto(BASE + r); check(u + ": закрыт " + r, path(pg) === "/forbidden"); }
  }
  // Без входа
  const anon = await (await browser.newContext()).newPage();
  for (const r of ["/admin", "/hospital", "/clinic", "/center"]) { await anon.goto(BASE + r); check("без входа " + r + " -> /login", path(anon) === "/login"); }
  // Подделка демо-входа: только hospital и clinic
  for (const v of ["admin", "center", "university", "P-0001"]) {
    const ctx = await browser.newContext(); const pg = await ctx.newPage();
    await pg.goto(BASE + "/login");
    await pg.evaluate((v) => { const b = document.querySelector("[data-testid=demo-login] button"); b.value = v; }, v);
    await Promise.all([pg.waitForLoadState("networkidle"), pg.click("[data-testid=demo-login] button >> nth=0")]);
    await pg.waitForTimeout(500);
    const cookies = await ctx.cookies();
    check("подменённый демо-вход «" + v + "» не пускает", path(pg) === "/login" && !cookies.some((c) => c.name === "k15_session"), path(pg));
  }
} catch (e) { results.push("FAIL исключение: " + e.message); }
finally { await prisma.$disconnect(); await browser.close(); }
console.log(results.join("\n"));
const fails = results.filter((r) => r.startsWith("FAIL")).length;
console.log(`\n${results.length - fails} из ${results.length} проверок прошли`);
process.exit(fails ? 1 : 0);
