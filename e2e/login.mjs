// Вход с анимацией: node --env-file=.env e2e/login.mjs
import { chromium } from "playwright-core";
const BASE = process.env.BASE_URL || "http://localhost:3000";
const PW = process.env.DEMO_PASSWORD;
const browser = await chromium.launch({ channel: "msedge", headless: true });
const results = [];
const check = (name, cond, extra = "") => results.push((cond ? "OK   " : "FAIL ") + name + (cond ? "" : "  " + extra));
const path = (page) => new URL(page.url()).pathname;
const SUBMIT = "button[type=submit]:not([name])";
async function open(opts = {}) {
  const ctx = await browser.newContext(opts); const page = await ctx.newPage();
  const errors = []; page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(BASE + "/login"); await page.waitForLoadState("networkidle");
  return { ctx, page, errors };
}
async function fill(page, login, pw) { await page.fill("input[name=login]", login); await page.fill("input[name=password]", pw); }
try {
  { // неверный пароль, потом верный — без перезагрузки страницы
    const { ctx, page, errors } = await open();
    await page.evaluate(() => { window.__same = true; });
    await fill(page, "clinic1", "wrong-password"); await page.click(SUBMIT);
    await page.getByText("Неверный логин или пароль").waitFor({ timeout: 15000 });
    check("неверный пароль: поле очищено", (await page.inputValue("input[name=password]")) === "");
    check("неверный пароль: логин остался", (await page.inputValue("input[name=login]")) === "clinic1");
    check("неверный пароль: курсор в поле пароля", await page.evaluate(() => document.activeElement?.getAttribute("name") === "password"));
    check("страница не перезагружалась", await page.evaluate(() => window.__same === true));
    await page.waitForTimeout(2500);
    check("после анимации лишнего холста нет", (await page.locator("body > canvas").count()) === 0);
    await page.fill("input[name=password]", PW);
    await Promise.all([page.waitForURL((u) => u.pathname === "/clinic", { timeout: 20000 }), page.click(SUBMIT)]);
    check("верный пароль -> /clinic", path(page) === "/clinic");
    check("нет ошибок в консоли", errors.length === 0, errors.join("; "));
    await ctx.close();
  }
  { // обрыв связи: пароль не теряется
    const { ctx, page } = await open();
    await page.route("**/login/enter", (r) => r.abort());
    await fill(page, "clinic1", PW); await page.click(SUBMIT);
    await page.getByText("Нет связи с сервером").waitFor({ timeout: 10000 });
    check("нет связи: пароль остался в поле", (await page.inputValue("input[name=password]")) === PW);
    await ctx.close();
  }
  { // без JavaScript
    const { ctx, page } = await open({ javaScriptEnabled: false });
    await fill(page, "hospital1", "wrong-password"); await page.click(SUBMIT); await page.waitForURL(/error=1/, { timeout: 15000 });
    check("без JavaScript: ошибка видна", (await page.locator("#login-message").textContent()).includes("Неверный"));
    await fill(page, "hospital1", PW); await page.click(SUBMIT); await page.waitForURL(/\/hospital/, { timeout: 15000 });
    check("без JavaScript: вход работает", path(page) === "/hospital");
    await ctx.close();
  }
  { // «уменьшить движение»
    const { ctx, page } = await open({ reducedMotion: "reduce" });
    await fill(page, "hospital1", PW);
    await Promise.all([page.waitForURL((u) => u.pathname === "/hospital", { timeout: 15000 }), page.click(SUBMIT)]);
    check("без анимаций вход работает", path(page) === "/hospital");
    await ctx.close();
  }
  { // запрос с чужого сайта и без Origin
    const body = new URLSearchParams({ login: "clinic1", password: PW });
    const bad = await fetch(BASE + "/login/enter", { method: "POST", body, headers: { Origin: "https://example.com" } });
    check("чужой сайт: 403 и без cookie", bad.status === 403 && !bad.headers.get("set-cookie"), String(bad.status));
    const none = await fetch(BASE + "/login/enter", { method: "POST", body });
    check("без Origin: 403", none.status === 403, String(none.status));
  }
  { // 5 ошибок подряд — пауза; счётчик общий для обоих путей входа
    const login = "lock-" + Date.now(), send = () => fetch(BASE + "/login/enter", { method: "POST", headers: { Origin: BASE }, body: new URLSearchParams({ login, password: "x" }) }).then((r) => r.json());
    for (let i = 0; i < 5; i++) await send();
    check("после 5 ошибок вход на паузе", (await send()).reason === "locked");
    const { ctx, page } = await open({ javaScriptEnabled: false });
    await fill(page, login, "x"); await page.click(SUBMIT); await page.waitForURL(/error=/, { timeout: 15000 });
    check("пауза действует и без JavaScript", page.url().includes("error=locked"), page.url());
    await ctx.close();
  }
} catch (e) { results.push("FAIL исключение: " + e.message); }
finally { await browser.close(); }
console.log(results.join("\n"));
const fails = results.filter((r) => r.startsWith("FAIL")).length;
console.log(`\n${results.length - fails} из ${results.length} проверок прошли`);
process.exit(fails ? 1 : 0);
