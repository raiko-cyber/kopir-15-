// Проверка админ-панели: node --env-file=.env e2e/admin.mjs
import { chromium } from "playwright-core";
import { PrismaClient } from "@prisma/client";
const BASE = process.env.BASE_URL || "http://localhost:3000";
const PW = process.env.DEMO_PASSWORD;
const ADMIN_PW = process.env.ADMIN_PASSWORD;
const prisma = new PrismaClient();
const browser = await chromium.launch({ channel: "msedge", headless: true });
const results = [];
const check = (name, cond, extra = "") => results.push((cond ? "OK   " : "FAIL ") + name + (cond ? "" : "  " + extra));
const path = (page) => new URL(page.url()).pathname;

async function tryLogin(user, pw) {
  const ctx = await browser.newContext(); const page = await ctx.newPage();
  await page.goto(BASE + "/login");
  await page.fill("input[name=login]", user); await page.fill("input[name=password]", pw);
  await page.click("button[type=submit]:not([name])");
  await page.waitForURL((u) => u.pathname !== "/login" || u.search.includes("error"), { timeout: 30000 });
  return { ctx, page, ok: path(page) !== "/login" };
}
async function submit(page, sel) {
  await page.click(sel);
  await page.waitForURL((u) => u.search.includes("ok=") || u.search.includes("err="), { timeout: 15000 });
}

try {
  check("admin не входит с общим демо-паролем", !(await tryLogin("admin", PW)).ok);
  const A = await tryLogin("admin", ADMIN_PW);
  check("admin входит", A.ok);
  await A.page.goto(BASE + "/admin?tab=users");
  check("список пользователей", await A.page.locator("[data-testid=users] li").count() >= 9);
  { const L = await browser.newPage(); await L.goto(BASE + "/login");
    check("на входе есть подсказка «Забыли пароль»", await L.getByText("Забыли пароль").count() > 0); await L.close(); }

  // смена пароля clinic3
  const row = '[data-testid=users] li[data-login="clinic3"]';
  await A.page.fill(row + " input[name=password]", "NewPass-123");
  await submit(A.page, row + " form:has(input[name=password]) button");
  check("пароль сменён (сообщение)", await A.page.getByText("Готово").first().waitFor({ timeout: 8000 }).then(() => true, () => false));
  check("clinic3 входит с новым паролем", (await tryLogin("clinic3", "NewPass-123")).ok);
  check("clinic3 со старым паролем не входит", !(await tryLogin("clinic3", PW)).ok);
  const pwAudit = await prisma.auditLog.findFirst({ where: { action: "UPDATE", entity: "user" }, orderBy: { at: "desc" } });
  check("в журнале смена пароля без самого пароля", !!pwAudit && !JSON.stringify(pwAudit.details).includes("NewPass"));

  // блокировка
  await A.page.goto(BASE + "/admin?tab=users");
  await submit(A.page, row + " form:not(:has(input[name=password])) button");
  check("заблокированный clinic3 не входит", !(await tryLogin("clinic3", "NewPass-123")).ok);
  await A.page.goto(BASE + "/admin?tab=users");
  await submit(A.page, row + " form:not(:has(input[name=password])) button");
  // вернуть демо-пароль
  await A.page.goto(BASE + "/admin?tab=users");
  await A.page.fill(row + " input[name=password]", PW);
  await submit(A.page, row + " form:has(input[name=password]) button");
  check("clinic3 снова входит с демо-паролем", (await tryLogin("clinic3", PW)).ok);

  // короткий пароль
  await A.page.goto(BASE + "/admin?tab=users");
  await A.page.evaluate(() => document.querySelectorAll("input[name=password]").forEach((i) => i.removeAttribute("minlength")));
  await A.page.fill(row + " input[name=password]", "123");
  await submit(A.page, row + " form:has(input[name=password]) button");
  check("пароль короче 8 символов не принимается", await A.page.getByText("не короче 8").first().waitFor({ timeout: 8000 }).then(() => true, () => false));

  // новая организация и пользователь
  await A.page.goto(BASE + "/admin?tab=orgs");
  await A.page.selectOption("select[name=type]", "CLINIC");
  await A.page.fill("form:has(select[name=type]) input[name=nameRu]", "Тест-поликлиника E2E");
  await A.page.fill("form:has(select[name=type]) input[name=nameKk]", "E2E тест емханасы");
  await submit(A.page, "form:has(select[name=type]) button");
  const org = await prisma.organization.findFirst({ where: { nameRu: "Тест-поликлиника E2E" } });
  check("организация создана", !!org);
  await A.page.goto(BASE + "/admin?tab=users");
  await A.page.selectOption("select[name=role]", "CLINIC");
  await A.page.selectOption("select[name=organizationId]", org.id);
  await A.page.fill("form:has(select[name=role]) input[name=login]", "e2e-doctor");
  await A.page.fill("form:has(select[name=role]) input[name=password]", "Doctor-E2E-1");
  await submit(A.page, "form:has(select[name=role]) button[type=submit]");
  const D = await tryLogin("e2e-doctor", "Doctor-E2E-1");
  check("новый пользователь входит в свою поликлинику", D.ok && path(D.page) === "/clinic");
  check("у новой поликлиники пустая очередь (чужих не видно)", (await D.page.locator("[data-testid=queue] li").count()) === 0);

  // роль и организация должны совпадать
  await A.page.goto(BASE + "/admin?tab=users");
  await A.page.selectOption("select[name=role]", "HOSPITAL");
  await A.page.selectOption("select[name=organizationId]", org.id);
  await A.page.fill("form:has(select[name=role]) input[name=login]", "e2e-wrong");
  await A.page.fill("form:has(select[name=role]) input[name=password]", "Doctor-E2E-1");
  await submit(A.page, "form:has(select[name=role]) button[type=submit]");
  check("стационарный пользователь в поликлинике не создаётся", !(await prisma.user.findUnique({ where: { login: "e2e-wrong" } })));

  // журнал
  await A.page.goto(BASE + "/admin?tab=audit&action=LOGIN_FAILED");
  check("журнал: фильтр неудачных входов", await A.page.locator("[data-testid=audit] tbody tr").count() > 0);
  // не-админ
  const C = await tryLogin("clinic1", PW);
  await C.page.goto(BASE + "/admin");
  check("поликлиника не открывает админку", path(C.page) === "/forbidden");
  // казахский и телефон
  await A.page.goto(BASE + "/admin?tab=users");
  await A.page.click("button[value=kk]"); await A.page.waitForTimeout(800);
  check("админка на казахском", await A.page.getByText("Пайдаланушылар").count() > 0);
  await A.page.setViewportSize({ width: 390, height: 800 });
  const sw = await A.page.evaluate(() => document.documentElement.scrollWidth);
  check("телефон: без горизонтальной прокрутки", sw <= 390, "scrollWidth=" + sw);
} catch (e) {
  results.push("FAIL исключение: " + e.message);
} finally {
  await prisma.user.deleteMany({ where: { login: { startsWith: "e2e-" } } });
  await prisma.organization.deleteMany({ where: { nameRu: "Тест-поликлиника E2E" } });
  await prisma.user.updateMany({ where: { login: "clinic3" }, data: { isActive: true } });
  await prisma.$disconnect();
  await browser.close();
}
console.log(results.join("\n"));
if (results.some((r) => r.startsWith("FAIL"))) process.exit(1);
