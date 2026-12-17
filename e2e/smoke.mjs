// Быстрая проверка в настоящем браузере (Edge): node e2e/smoke.mjs
import { chromium } from "playwright-core";
const BASE = process.env.BASE_URL || "http://localhost:3000";
const PW = process.env.DEMO_PASSWORD;
const browser = await chromium.launch({ channel: "msedge", headless: true });
const results = [];
const check = (name, cond) => { results.push((cond ? "OK   " : "FAIL ") + name); };

async function login(page, user, pw = PW) {
  await page.goto(BASE + "/login");
  await page.fill("input[name=login]", user);
  await page.fill("input[name=password]", pw);
  await page.click("button[type=submit]:not([name])");
  await page.waitForURL((u) => u.pathname !== "/login" || u.search.includes("error"), { timeout: 30000 });
  await page.waitForLoadState("networkidle");
}

const roles = { hospital1: "/hospital", clinic1: "/clinic", "P-0001": "/patient", center: "/center", university: "/university", admin: "/admin" };
for (const [user, path] of Object.entries(roles)) {
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  await login(page, user, user === "admin" ? process.env.ADMIN_PASSWORD : PW);
  check(user + " -> " + path, new URL(page.url()).pathname === path);
  check(user + " видит пометку демо", await page.getByText("Демонстрационные данные").count() > 0);
  await ctx.close();
}

{ // неверный пароль
  const ctx = await browser.newContext(); const page = await ctx.newPage();
  await login(page, "clinic1", "wrong");
  check("неверный пароль -> ошибка", (await page.getByText("Неверный логин или пароль").count()) === 1);
  await ctx.close();
}
{ // чужая роль -> нет доступа; переключение языка
  const ctx = await browser.newContext(); const page = await ctx.newPage();
  await login(page, "hospital1");
  await page.goto(BASE + "/admin");
  check("стационар на /admin -> /forbidden", new URL(page.url()).pathname === "/forbidden");
  await page.click("button[value=kk]"); await page.waitForTimeout(800);
  check("казахский язык включается", await page.getByText("Демонстрациялық деректер").count() > 0);
  await page.click("button[value=ru]"); await page.waitForTimeout(800);
  check("русский язык возвращается", await page.getByText("Демонстрационные данные").count() > 0);
  await page.setViewportSize({ width: 390, height: 800 });
  const sw = await page.evaluate(() => document.documentElement.scrollWidth);
  check("телефон: нет горизонтальной прокрутки", sw <= 390);
  await ctx.close();
}
{ // без входа
  const ctx = await browser.newContext(); const page = await ctx.newPage();
  await page.goto(BASE + "/clinic");
  check("без входа /clinic -> /login", new URL(page.url()).pathname === "/login");
  await ctx.close();
}
await browser.close();
console.log(results.join("\n"));
if (results.some((r) => r.startsWith("FAIL"))) process.exit(1);
