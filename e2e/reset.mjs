// Восстановление пароля по почте. Письма перехватывает поддельный Brevo на порту 3999.
// Сервер запускать так: BREVO_API_URL=http://127.0.0.1:3999/v3/smtp/email BREVO_API_KEY=test MAIL_FROM="Bridge 15 <test@example.com>" npm start
// Тест: node --env-file=.env e2e/reset.mjs
import http from "node:http";
import { chromium } from "playwright-core";
import { PrismaClient } from "@prisma/client";
const BASE = process.env.BASE_URL || "http://localhost:3000";
const PW = process.env.DEMO_PASSWORD;
const prisma = new PrismaClient();
const results = [];
const check = (name, cond, extra = "") => results.push((cond ? "OK   " : "FAIL ") + name + (cond ? "" : "  " + extra));
const path = (p) => new URL(p.url()).pathname;
const sleep = (ms) => new Promise((f) => setTimeout(f, ms));

// Поддельный Brevo: складывает письма в mails
const mails = [];
const mock = http.createServer((req, res) => {
  let body = ""; req.on("data", (c) => (body += c));
  req.on("end", () => { mails.push({ key: req.headers["api-key"], ...JSON.parse(body) }); res.writeHead(201, { "content-type": "application/json" }); res.end('{"messageId":"test"}'); });
});
await new Promise((f) => mock.listen(3999, "127.0.0.1", f));
async function waitMail(n, ms = 8000) { const t = Date.now(); while (mails.length < n && Date.now() - t < ms) await sleep(100); return mails[n - 1]; }
const codeOf = (m) => m?.textContent.match(/\b(\d{6})\b/)?.[1];

const EMAIL = "e2e-reset@example.com", USER = "clinic2", NEWPW = "Река-Ишим-весной-2026";
const browser = await chromium.launch({ channel: "msedge", headless: true });

async function loginAs(login, pw) {
  const ctx = await browser.newContext(); const page = await ctx.newPage();
  await page.goto(BASE + "/login");
  await page.fill("input[name=login]", login); await page.fill("input[name=password]", pw);
  await page.click("button[type=submit]:not([name])");
  await page.waitForURL((u) => u.pathname !== "/login" || u.search.includes("error"), { timeout: 20000 }).catch(() => {});
  return { ctx, page, ok: path(page) !== "/login" };
}
async function requestCode(page, email) {
  await page.goto(BASE + "/login/forgot");
  await page.fill("input[name=email]", email);
  await Promise.all([page.waitForURL(/\/login\/forgot\/code/, { timeout: 15000 }), page.click("form:has(input[name=email]) button[type=submit]")]);
}
async function enterCode(page, code) {
  await page.fill("input[name=code]", code);
  await Promise.all([page.waitForLoadState("load"), page.waitForURL((u) => u.pathname.endsWith("/new") || u.search.includes("error"), { timeout: 15000 }), page.click("form:has(input[name=code]) button[type=submit]")]);
}
const allowResend = (userId) => prisma.passwordResetCode.updateMany({ where: { userId }, data: { createdAt: new Date(Date.now() - 61_000) } });

const u = await prisma.user.findUnique({ where: { login: USER } });
try {
  await prisma.passwordResetCode.deleteMany();
  await prisma.user.updateMany({ where: { email: EMAIL }, data: { email: null } });
  await prisma.user.update({ where: { id: u.id }, data: { email: EMAIL } });
  await prisma.user.update({ where: { login: "clinic1" }, data: { email: "e2e-shared@example.com" } }); // как будто почту задали в обход админки

  { const P = await (await browser.newContext()).newPage(); await P.goto(BASE + "/login");
    await Promise.all([P.waitForURL(/\/login\/forgot$/), P.getByRole("link", { name: "Забыли пароль?" }).click()]);
    check("на входе ссылка «Забыли пароль?» ведёт на шаг 1", path(P) === "/login/forgot"); }

  // Чужая почта и общий аккаунт: тот же ответ, письма нет
  const A = await (await browser.newContext()).newPage();
  await requestCode(A, "nobody-e2e@example.com");
  const sentText = await A.locator("[data-testid=reset-sent] b").innerText();
  check("неизвестная почта: «Если такая почта есть, мы отправили код»", sentText.includes("Если такая почта есть, мы отправили код"));
  await requestCode(A, "e2e-shared@example.com");
  check("clinic1 (общий): тот же ответ", (await A.locator("[data-testid=reset-sent] b").innerText()) === sentText);
  await sleep(1500);
  check("писем на чужую почту и clinic1 нет", mails.length === 0, String(mails.length));

  // Старая сессия clinic2 — должна закрыться после смены пароля
  const old = await loginAs(USER, PW);
  check("clinic2 вошёл со старым паролем", old.ok);

  // Шаг 1: верная почта (с пробелами и заглавными буквами)
  const B = await (await browser.newContext()).newPage();
  await requestCode(B, "  E2E-Reset@Example.com ");
  check("своя почта: тот же ответ", (await B.locator("[data-testid=reset-sent]").innerText()).includes("Если такая почта есть, мы отправили код"));
  const m1 = await waitMail(1);
  const code1 = codeOf(m1);
  check("письмо отправлено на почту пользователя", m1?.to?.[0]?.email === EMAIL);
  check("в письме код из 6 цифр", /^\d{6}$/.test(code1 ?? ""));
  check("ключ и отправитель из переменных", m1?.key === process.env.TEST_BREVO_KEY || m1?.key === "test", String(m1?.key));
  const mailAll = JSON.stringify(m1 ?? {});
  check("в письме нет данных о пациентах и диагнозах", !/P-\d{4}|Инфаркт|Инсульт|диабет|Демо-поликлиника|clinic2/i.test(mailAll));
  check("в письме текст на русском и казахском", mailAll.includes("Код для восстановления") && mailAll.includes("қалпына келтіру коды"));
  const rows = await prisma.passwordResetCode.findMany({ where: { userId: u.id } });
  check("в базе хеш, а не код", rows.length === 1 && rows[0].codeHash.length === 64 && !JSON.stringify(rows).includes(code1));
  const req = await prisma.auditLog.findFirst({ where: { action: "RESET_REQUEST", userId: u.id } });
  check("запрос кода записан в журнал без кода", !!req && !JSON.stringify(req).includes(code1));

  // Повтор раньше 60 секунд: кнопка ждёт, сервер письмо не шлёт
  check("кнопка повтора ждёт 60 секунд", await B.locator("[data-testid=resend]").isDisabled());
  await requestCode(B, EMAIL); await sleep(1500);
  check("повтор раньше 60 секунд — письма нет", mails.length === 1, String(mails.length));

  // Шаг 2: неверный код
  const wrong = code1 === "000000" ? "111111" : "000000";
  await enterCode(B, wrong);
  check("неверный код — ошибка", (await B.locator("#code-message").innerText()).includes("Код неверный"));
  // Шаг 3 без верного кода не открывается
  await B.goto(BASE + "/login/forgot/new");
  check("шаг 3 без кода закрыт", path(B) === "/login/forgot");
  await B.goto(BASE + "/login/forgot/code");
  await enterCode(B, code1);
  check("верный код — шаг 3", path(B) === "/login/forgot/new");
  check("на шаге 3 упругое поле пароля", await B.locator(".elastic input[name=password]").count() === 1);

  // Слабый пароль отклоняет и сервер
  await B.evaluate(() => { const i = document.querySelector("input[name=password]"); i.removeAttribute("minlength"); });
  await B.fill("input[name=password]", "123");
  await Promise.all([B.waitForURL(/error=weak/, { timeout: 15000 }), B.click("form:has(input[name=password]) button[type=submit]")]);
  check("короткий пароль не принимается", await B.getByText("Пароль слишком короткий или слишком простой").waitFor({ timeout: 10000 }).then(() => true, () => false));
  await B.fill("input[name=password]", NEWPW);
  await Promise.all([B.waitForURL((x) => x.pathname === "/login", { timeout: 15000 }), B.click("form:has(input[name=password]) button[type=submit]")]);
  check("пароль сменён — сообщение на входе", (await B.locator("[role=status]").innerText()).includes("Пароль изменён"));

  await old.page.goto(BASE + "/clinic");
  check("старая сессия завершена", path(old.page) === "/login");
  check("вход с новым паролем", (await loginAs(USER, NEWPW)).ok);
  check("старый пароль не подходит", !(await loginAs(USER, PW)).ok);
  const done = await prisma.auditLog.findFirst({ where: { action: "PASSWORD_RESET", userId: u.id } });
  check("смена пароля в журнале, без пароля", !!done && !JSON.stringify(done).includes(NEWPW));
  check("код и журнал не содержат кода", !JSON.stringify(await prisma.auditLog.findMany({ where: { userId: u.id } })).includes(code1));

  // Тот же код второй раз не работает
  const C = await (await browser.newContext()).newPage();
  await allowResend(u.id);
  await requestCode(C, EMAIL);
  const code2 = codeOf(await waitMail(2));
  check("новый код отличается или хотя бы пришёл", /^\d{6}$/.test(code2 ?? ""));
  if (code2 !== code1) { await enterCode(C, code1); check("старый код больше не действует", path(C) !== "/login/forgot/new"); }

  // 5 неверных попыток — код сгорает
  for (let i = 0; i < 5; i++) await enterCode(C, code2 === "999999" ? "888888" : "999999");
  await enterCode(C, code2);
  check("после 5 ошибок верный код не принимается", path(C) !== "/login/forgot/new");

  // Код старше 10 минут
  await allowResend(u.id);
  await requestCode(C, EMAIL);
  const code3 = codeOf(await waitMail(3));
  await prisma.passwordResetCode.updateMany({ where: { userId: u.id, usedAt: null }, data: { expiresAt: new Date(Date.now() - 1000) } });
  await enterCode(C, code3);
  check("код через 10 минут не принимается", path(C) !== "/login/forgot/new");

  // Повтор кнопкой через 60 секунд
  await allowResend(u.id);
  await C.goto(BASE + "/login/forgot/code");
  await C.evaluate(() => { document.querySelector("[data-testid=resend]").disabled = false; });
  await Promise.all([C.waitForURL(/sent=1/, { timeout: 15000 }), C.click("[data-testid=resend]")]);
  const m4 = await waitMail(4);
  check("кнопка «Отправить код ещё раз» присылает новый код", !!m4);

  // 30 одновременных запросов на одну почту — ровно одно письмо
  await allowResend(u.id);
  {
    const html = await (await fetch(BASE + "/login/forgot")).text();
    const emailForm = html.split("<form").find((f) => f.includes('name="email"')) ?? "";
    const actionField = emailForm.match(/name="(\$ACTION_ID_[0-9a-f]+)"/)?.[1];
    check("форма шага 1 работает без JavaScript (есть ACTION_ID)", !!actionField);
    const before30 = mails.length;
    const send = () => { const fd = new FormData(); fd.append(actionField, ""); fd.append("email", EMAIL);
      return fetch(BASE + "/login/forgot", { method: "POST", body: fd, headers: { Origin: BASE }, redirect: "manual" }).then((r) => r.status, () => 0); };
    const statuses = await Promise.all(Array.from({ length: 30 }, send));
    await sleep(4000);
    check("30 одновременных запросов: ответы без ошибок сервера", statuses.every((s) => s > 0 && s < 500), statuses.join(","));
    check("30 одновременных запросов: ровно 1 письмо", mails.length - before30 === 1, String(mails.length - before30));
  }

  // Дневной лимит на пользователя: 5 писем в сутки
  await allowResend(u.id);
  const before = mails.length;
  const extra = 5 - (await prisma.passwordResetCode.count({ where: { userId: u.id } }));
  for (let i = 0; i < extra; i++) await prisma.passwordResetCode.create({ data: { userId: u.id, codeHash: "x".repeat(64), expiresAt: new Date(), usedAt: new Date(), createdAt: new Date(Date.now() - 3_600_000) } });
  await requestCode(C, EMAIL); await sleep(1500);
  check("дневной лимит: шестого письма нет", mails.length === before, String(mails.length - before));
  check("дневной лимит: запись RESET_LIMIT", !!(await prisma.auditLog.findFirst({ where: { action: "RESET_LIMIT", userId: u.id } })));
  check("дневной лимит: ответ тот же", (await C.locator("[data-testid=reset-sent]").innerText()).includes("Если такая почта есть"));

  // Казахский
  const K = await (await browser.newContext()).newPage();
  await K.goto(BASE + "/login/forgot");
  await Promise.all([K.waitForLoadState("networkidle"), K.click("button[value=kk]")]); await K.waitForTimeout(800);
  check("шаг 1 на казахском", (await K.locator("body").innerText()).includes("Құпиясөзді қалпына келтіру"));
  await requestCode(K, "nobody-e2e@example.com");
  check("шаг 2 на казахском", (await K.locator("[data-testid=reset-sent]").innerText()).includes("Егер мұндай пошта болса, біз код жібердік"));

  // Без JavaScript
  const N = await (await browser.newContext({ javaScriptEnabled: false })).newPage();
  await requestCode(N, "nobody-e2e@example.com");
  check("без JavaScript шаг 1 работает", path(N) === "/login/forgot/code");

  // Телефон
  const M = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage();
  await M.goto(BASE + "/login/forgot");
  check("телефон: без горизонтальной прокрутки", (await M.evaluate(() => document.documentElement.scrollWidth)) <= 390);

  // Админка: почту задаёт администратор
  const adm = await loginAs("admin", process.env.ADMIN_PASSWORD);
  const row3 = '[data-testid=users] li[data-login="clinic3"]';
  await adm.page.goto(BASE + "/admin?tab=users");
  await adm.page.fill(row3 + " [data-testid=email-form] input[name=email]", "E2E-Admin@Example.com");
  await Promise.all([adm.page.waitForURL(/ok=1|err=/), adm.page.click(row3 + " [data-testid=email-form] button")]);
  check("админ задаёт почту (в нижнем регистре)", (await prisma.user.findUnique({ where: { login: "clinic3" } })).email === "e2e-admin@example.com");
  const em = await prisma.auditLog.findFirst({ where: { action: "UPDATE", entityId: (await prisma.user.findUnique({ where: { login: "clinic3" } })).id }, orderBy: { at: "desc" } });
  check("в журнале «почта задана», без самой почты", !!em && !JSON.stringify(em.details).includes("e2e-admin"));
  await adm.page.goto(BASE + "/admin?tab=users");
  await adm.page.fill('[data-testid=users] li[data-login="clinic2"] [data-testid=email-form] input[name=email]', "e2e-admin@example.com");
  await Promise.all([adm.page.waitForURL(/ok=1|err=/), adm.page.click('[data-testid=users] li[data-login="clinic2"] [data-testid=email-form] button')]);
  check("одна почта у двух пользователей — ошибка", adm.page.url().includes("aerr.emailTaken"));
  check("у clinic1 и hospital1 нет поля почты", (await adm.page.locator('[data-testid=users] li[data-login="clinic1"] [data-testid=email-form], [data-testid=users] li[data-login="hospital1"] [data-testid=email-form]').count()) === 0);
  await adm.page.goto(BASE + "/admin?tab=users");
  await adm.page.fill(row3 + " [data-testid=email-form] input[name=email]", "");
  await Promise.all([adm.page.waitForURL(/ok=1|err=/), adm.page.click(row3 + " [data-testid=email-form] button")]);
  check("пустое поле убирает почту", (await prisma.user.findUnique({ where: { login: "clinic3" } })).email === null);

  // Демо: почта hospital2 из DEMO_RECOVERY_EMAIL
  if (process.env.DEMO_RECOVERY_EMAIL) {
    const h2 = await prisma.user.findUnique({ where: { login: "hospital2" } });
    check("hospital2 получил почту из DEMO_RECOVERY_EMAIL", h2?.email === process.env.DEMO_RECOVERY_EMAIL.trim().toLowerCase());
  }
  if (process.env.SERVER_LOG) {
    const fs = await import("node:fs");
    const log = fs.readFileSync(process.env.SERVER_LOG, "utf8");
    check("кодов нет в логах сервера", ![code1, code2, code3].some((c) => c && log.includes(c)));
  }
} catch (e) {
  results.push("FAIL исключение: " + e.message);
} finally {
  // вернуть как было
  const { default: bcrypt } = await import("bcryptjs");
  await prisma.user.update({ where: { id: u.id }, data: { email: null, passwordHash: await bcrypt.hash(PW, 10) } });
  await prisma.user.update({ where: { login: "clinic1" }, data: { email: null } });
  await prisma.user.update({ where: { login: "clinic3" }, data: { email: null } });
  await prisma.passwordResetCode.deleteMany({ where: { userId: u.id } });
  await prisma.$disconnect();
  await browser.close();
  mock.close();
}
console.log(results.join("\n"));
const fails = results.filter((r) => r.startsWith("FAIL")).length;
console.log(`\n${results.length - fails} из ${results.length} проверок прошли`);
process.exit(fails ? 1 : 0);
