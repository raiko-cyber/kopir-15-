// Проверка опубликованного сайта (без доступа к базе): BASE_URL=https://... node e2e/remote.mjs
import { chromium } from "playwright-core";
const BASE = process.env.BASE_URL || "http://localhost:3000";
const SHOT = process.env.SHOT_DIR;
const browser = await chromium.launch({ channel: "msedge", headless: true });
const results = [];
const check = (name, cond, extra = "") => results.push((cond ? "OK   " : "FAIL ") + name + (cond ? "" : "  " + extra));
const CODE = "CHECK-" + Math.floor(Math.random() * 1e5);
const path = (p) => new URL(p.url()).pathname;
const shot = async (p, n) => { if (SHOT) await p.screenshot({ path: SHOT + "/" + n + ".png", fullPage: true }); };
async function demo(which, opts = {}) {
  const ctx = await browser.newContext(opts); const page = await ctx.newPage();
  await page.goto(BASE + "/login", { timeout: 90000 });
  await Promise.all([page.waitForURL((u) => u.pathname !== "/login", { timeout: 60000 }), page.click("[data-testid=demo-login] button[value=" + which + "]")]);
  return page;
}
async function submit(page, sel) { await Promise.all([page.waitForLoadState("networkidle"), page.click(sel)]); await page.waitForTimeout(800); }
try {
  const anon = await (await browser.newContext()).newPage();
  await anon.goto(BASE + "/admin", { timeout: 90000 });
  check("без входа /admin -> /login", path(anon) === "/login");
  check("на входе 2 демо-кнопки, без администратора", (await anon.locator("[data-testid=demo-login] button").count()) === 2 && !/admin/i.test(await anon.locator("[data-testid=demo-login]").innerHTML()));
  check("HTTPS", BASE.startsWith("https://") ? anon.url().startsWith("https://") : true);
  await shot(anon, "r01-login-ru");
  await submit(anon, "button[value=kk]");
  const kk = await anon.locator("body").innerText();
  check("вход на казахском", kk.includes("Аурухана ретінде кіру") && kk.includes("15 күн ішінде динамикалық бақылауға алу"));
  await shot(anon, "r02-login-kk");

  const H = await demo("hospital");
  check("демо: больница -> /hospital", path(H) === "/hospital");
  await H.fill("input[name=code]", CODE);
  await H.selectOption("select[name=diagnosis]", "MI");
  const cA = await H.locator("select[name=clinicId] option", { hasText: "«А»" }).getAttribute("value");
  await H.selectOption("select[name=clinicId]", cA);
  await H.fill("textarea[name=recommendations]", "Контроль давления ежедневно.");
  await H.check("input[name=doctorVerified]");
  await submit(H, "form button[type=submit]:not([name])");
  check("выписка оформлена", await H.getByText(CODE + " передан").first().waitFor({ timeout: 15000 }).then(() => true, () => false));
  await H.goto(BASE + "/admin"); check("больнице /admin закрыт", path(H) === "/forbidden");

  const C = await demo("clinic");
  check("демо: поликлиника -> /clinic", path(C) === "/clinic");
  const li = C.locator('[data-testid=queue] li[data-code="' + CODE + '"]');
  check("пациент в очереди поликлиники", (await li.count()) === 1);
  await Promise.all([C.waitForURL(/\/clinic\/patients\//), li.locator("a").first().click()]);
  await submit(C, "[data-action=accept]");
  check("принят", (await C.locator("[data-status=ACCEPTED]").count()) > 0 || (await C.locator("main").innerText()).includes("2. Принят ✓"));
  await submit(C, "[data-action=appoint]");
  check("назначен визит", (await C.locator("main").innerText()).includes("3. Записан на приём ✓"));
  await submit(C, "[data-action=register]");
  check("поставлен на наблюдение", (await C.locator("main").innerText()).includes("Пациент на динамическом наблюдении"));
  await shot(C, "r03-registered");
  await C.goto(BASE + "/admin"); check("поликлинике /admin закрыт", path(C) === "/forbidden");

  await H.goto(BASE + "/hospital");
  check("больница видит «На наблюдении»", (await H.locator('li[data-code="' + CODE + '"]').innerText()).includes("На наблюдении"));
  await submit(H, "button[value=kk]");
  check("больница на казахском", (await H.locator('li[data-code="' + CODE + '"]').innerText()).includes("Динамикалық бақылауда"));
  await shot(H, "r04-hospital-kk");

  const M = await demo("clinic", { viewport: { width: 390, height: 844 } });
  check("телефон: без горизонтальной прокрутки", (await M.evaluate(() => document.documentElement.scrollWidth)) <= 390);
  await shot(M, "r05-mobile-clinic");
} catch (e) { results.push("FAIL исключение: " + e.message); }
finally { await browser.close(); }
console.log("CODE=" + CODE);
console.log(results.join("\n"));
const fails = results.filter((r) => r.startsWith("FAIL")).length;
console.log(`\n${results.length - fails} из ${results.length} проверок прошли`);
process.exit(fails ? 1 : 0);
