// Первый вход пациента по коду из больницы: node --env-file=.env e2e/invite.mjs
import { chromium } from "playwright-core";
import { PrismaClient } from "@prisma/client";
const BASE = process.env.BASE_URL || "http://localhost:3000";
const PW = process.env.DEMO_PASSWORD;
const prisma = new PrismaClient();
const browser = await chromium.launch({ channel: "msedge", headless: true });
const results = [];
const check = (name, cond, extra = "") => results.push((cond ? "OK   " : "FAIL ") + name + (cond ? "" : "  " + extra));
const path = (p) => new URL(p.url()).pathname;
const RUN = String(Math.floor(Math.random() * 1e5));
const C1 = "INV-A" + RUN, C2 = "INV-B" + RUN, C3 = "INV-C" + RUN;
const NEWPW = "Тёплый-апрель-в-Шымкенте";
const ERR = "Коды неверные, код устарел или уже использован";

async function login(user, pw = PW, opts = {}) {
  const ctx = await browser.newContext(opts); const page = await ctx.newPage();
  await page.goto(BASE + "/login");
  await page.fill("input[name=login]", user); await page.fill("input[name=password]", pw);
  await page.click("button[type=submit]:not([name])");
  await page.waitForURL((u) => u.pathname !== "/login" || u.search.includes("error"), { timeout: 20000 });
  return { ctx, page, ok: path(page) !== "/login" };
}
async function transfer(H, code) {
  await H.goto(BASE + "/hospital");
  await H.fill("input[name=code]", code);
  await H.selectOption("select[name=diagnosis]", "STROKE");
  await H.selectOption("select[name=clinicId]", { index: 1 });
  await H.fill("textarea[name=recommendations]", "Контроль давления ежедневно.");
  await H.check("input[name=doctorVerified]");
  await H.click("form:has(input[name=code]) button[type=submit]");
  await H.getByText(code + " передан").first().waitFor({ timeout: 15000 });
  return (await H.locator("[data-testid=invite-code]").first().innerText()).trim();
}
async function enter(P, patientCode, invite) {
  await P.goto(BASE + "/login/first");
  await P.fill("input[name=patientCode]", patientCode); await P.fill("input[name=invite]", invite);
  await Promise.all([P.waitForURL((u) => u.pathname.endsWith("/password") || u.search.includes("error"), { timeout: 15000 }), P.click("form:has(input[name=invite]) button[type=submit]")]);
}
async function newCode(H, code) {
  await H.goto(BASE + "/hospital");
  const row = H.locator('[data-testid=hospital-list] li[data-code="' + code + '"]');
  await row.locator("[data-action=new-invite]").click();
  await row.locator("[data-testid=invite-code]").waitFor({ timeout: 15000 });
  return (await row.locator("[data-testid=invite-code]").innerText()).trim();
}

try {
  const { page: H } = await login("hospital1");
  const code1 = await transfer(H, C1);
  check("после передачи виден код из 8 символов", /^[A-Z2-9]{4}-[A-Z2-9]{4}$/.test(code1), code1);
  check("на листке есть кнопка «Распечатать»", await H.getByRole("button", { name: "Распечатать" }).count() > 0);
  check("на листке нет диагноза и рекомендаций", !/(Инсульт|давления)/.test(await H.locator("[data-testid=invite-slip]").first().innerText()));
  const qr = H.locator("[data-testid=invite-qr]").first();
  const qrUrl = await qr.getAttribute("data-url");
  check("на листке есть QR", (await qr.locator("svg path").count()) === 1 && (await qr.locator("svg path").getAttribute("d")).length > 500);
  check("QR ведёт на страницу первого входа", qrUrl === BASE + "/login/first", qrUrl);
  const slipCode = (await H.locator("[data-testid=invite-code]").first().innerText()).trim();
  check("в QR нет кода входа", !qrUrl.includes(slipCode) && !qrUrl.includes(slipCode.replace("-", "")) && !qrUrl.includes("?"));
  check("на листке код пациента, код входа и адрес", await H.locator("[data-testid=invite-slip]").first().innerText().then((s) => s.includes("/login/first") && s.includes(slipCode)));
  // Печать: окно печати подменяем, листок должен занять ровно одну страницу
  await H.evaluate(() => { window.print = () => {}; });
  await H.locator("[data-testid=invite-slip] button").click();
  await H.emulateMedia({ media: "print" });
  const onPaper = await H.evaluate(() => ({ copy: getComputedStyle(document.querySelector(".print-copy")).display, rest: [...document.body.children].filter((e) => !e.classList.contains("print-copy") && e.getClientRects().length).length, button: getComputedStyle(document.querySelector(".print-copy button")).display }));
  check("при печати виден только листок, без кнопки", onPaper.copy === "block" && onPaper.rest === 0 && onPaper.button === "none", JSON.stringify(onPaper));
  const pages = (await H.pdf({ format: "A4" })).toString("latin1").match(/\/Type\s*\/Page[^s]/g)?.length;
  check("листок занимает одну страницу", pages === 1, String(pages));
  await H.emulateMedia({ media: "screen" });
  await H.evaluate(() => dispatchEvent(new Event("afterprint")));
  check("после печати копия листка убрана", (await H.locator(".print-copy").count()) === 0);
  const p1 = await prisma.patient.findUnique({ where: { code: C1 }, include: { invites: true } });
  const raw1 = code1.replace("-", "");
  check("в базе хеш, а не код", p1.invites.length === 1 && p1.invites[0].codeHash.length === 64 && !JSON.stringify(p1.invites).includes(raw1));
  check("срок кода 14 дней", Math.abs(p1.invites[0].expiresAt - Date.now() - 14 * 86400000) < 120000);
  const aud = await prisma.auditLog.findFirst({ where: { action: "INVITE_ISSUED", entityId: p1.id } });
  check("выдача кода в журнале без кода", !!aud && !JSON.stringify(aud).includes(raw1));
  await H.goto(BASE + "/hospital");
  check("после обновления страницы код больше не виден", (await H.locator("[data-testid=invite-code]").count()) === 0);
  check("у пациента без входа есть «Выдать новый код»", await H.locator('li[data-code="' + C1 + '"] [data-action=new-invite]').count() === 1);
  check("у P-0001 (вход есть) кнопки нет", await H.locator('li[data-code="P-0001"] [data-action=new-invite]').count() === 0 && await H.locator('li[data-code="P-0001"] [data-testid=has-account]').count() === 1);

  // Вход: ссылка и ошибки
  const P = await (await browser.newContext()).newPage();
  await P.goto(BASE + "/login");
  await Promise.all([P.waitForURL(/\/login\/first$/), P.getByRole("link", { name: "Я пациент, вхожу впервые" }).click()]);
  check("ссылка «Я пациент, вхожу впервые» ведёт на /login/first", path(P) === "/login/first");
  await enter(P, C1, "ABCD-EFGH");
  const e1 = await P.locator("#first-message").innerText();
  await enter(P, "NO-SUCH-" + RUN, code1);
  const e2 = await P.locator("#first-message").innerText();
  await enter(P, "P-0001", code1);
  const e3 = await P.locator("#first-message").innerText();
  check("неверный код — ошибка", e1.includes(ERR), e1);
  check("ответ одинаковый: чужой код пациента и пациент со входом", e1 === e2 && e2 === e3);

  // Новый код гасит старый
  const code2 = await newCode(H, C1);
  check("новый код выдан и отличается", code2 !== code1 && /^[A-Z2-9]{4}-[A-Z2-9]{4}$/.test(code2));
  await enter(P, C1, code1);
  check("старый код после нового не работает", path(P) === "/login/first");
  await enter(P, C1.toLowerCase(), code2.toLowerCase().replace("-", " "));
  check("новый код работает (регистр и пробелы не важны)", path(P) === "/login/first/password");
  check("на шаге 2 виден логин пациента", (await P.locator("body").innerText()).includes(C1));
  check("поле пароля — упругое", await P.locator(".elastic input[name=password]").count() === 1);
  // Закрыл страницу и ввёл код снова: верный код действует, пока вход не создан
  const R = await (await browser.newContext()).newPage();
  await enter(R, C1, "ZZZZ-ZZZZ");
  await enter(R, C1, code2);
  check("закрыл страницу и ввёл код снова — снова шаг «пароль»", path(R) === "/login/first/password");
  const invR = await prisma.patientInvite.findFirst({ where: { patientId: p1.id, usedAt: null } });
  check("после верного кода счётчик ошибок обнулён", invR.attempts === 0 && !invR.lockedUntil);
  await P.goto(BASE + "/login/first/password");
  check("старый токен погас: в первой вкладке снова ввод кодов", path(P) === "/login/first");
  await enter(P, C1, code2);
  await R.goto(BASE + "/login/first/password");
  check("токен второй вкладки погас после нового ввода", path(R) === "/login/first");
  check("первая вкладка снова на шаге «пароль»", path(P) === "/login/first/password");
  await P.evaluate(() => document.querySelector("input[name=password]").removeAttribute("minlength"));
  await P.fill("input[name=password]", "12345");
  await Promise.all([P.waitForURL(/error=weak/), P.click("form:has(input[name=password]) button[type=submit]")]);
  check("слабый пароль не принимается", await P.getByText("слишком короткий или слишком простой").waitFor({ timeout: 8000 }).then(() => true, () => false));
  await P.fill("input[name=password]", NEWPW);
  await P.fill("input[name=email]", "E2E-Patient-" + RUN + "@Example.com");
  await Promise.all([P.waitForURL(/\/patient/), P.click("form:has(input[name=password]) button[type=submit]")]);
  check("после пароля — кабинет пациента", path(P) === "/patient");
  check("приветствие «Вход создан»", (await P.locator("[role=status]").first().innerText()).includes("Вход создан"));
  check("пациент видит свой код", (await P.locator("h1").innerText()).includes(C1));
  const u1 = await prisma.user.findUnique({ where: { login: C1 } });
  check("создан пользователь-пациент с почтой", u1?.role === "PATIENT" && u1.patientId === p1.id && u1.email === ("e2e-patient-" + RUN + "@example.com"));
  check("в журнале PATIENT_ACTIVATED", !!(await prisma.auditLog.findFirst({ where: { action: "PATIENT_ACTIVATED", entityId: p1.id } })));
  check("пароль и коды не в журнале", !JSON.stringify(await prisma.auditLog.findMany({ where: { entityId: p1.id } })).match(new RegExp(NEWPW + "|" + raw1 + "|" + code2.replace("-", ""))));
  check("пациент входит по коду и паролю", (await login(C1, NEWPW)).ok);
  const P2 = await (await browser.newContext()).newPage();
  await enter(P2, C1, code2);
  check("код второй раз не работает", path(P2) === "/login/first");
  await H.goto(BASE + "/hospital");
  check("у больницы: «Вход создан», кнопки кода нет", await H.locator('li[data-code="' + C1 + '"] [data-testid=has-account]').count() === 1 && await H.locator('li[data-code="' + C1 + '"] [data-action=new-invite]').count() === 0);

  // Код выдаёт только своя больница: подменяем patientId в форме hospital2
  const { page: H2 } = await login("hospital2");
  const c2code = await transfer(H2, C2);
  check("hospital2 тоже получает код своему пациенту", /^[A-Z2-9]{4}-[A-Z2-9]{4}$/.test(c2code));
  const p3 = await (async () => { await transfer(H, C3); return prisma.patient.findUnique({ where: { code: C3 } }); })();
  const before = await prisma.patientInvite.count({ where: { patientId: p3.id } });
  await H2.goto(BASE + "/hospital");
  const row2 = H2.locator('[data-testid=hospital-list] li[data-code="' + C2 + '"]');
  await row2.locator("input[name=patientId]").evaluate((i, id) => { i.value = id; }, p3.id);
  await row2.locator("[data-action=new-invite]").click();
  await row2.getByText("Код не выдан").waitFor({ timeout: 10000 });
  check("чужая больница код не выдаёт", (await prisma.patientInvite.count({ where: { patientId: p3.id } })) === before);
  check("попытка записана как DENIED", !!(await prisma.auditLog.findFirst({ where: { action: "DENIED", entity: "invite", entityId: p3.id } })));
  // Пациенту со входом код не выдаётся (подмена на P-0001)
  const p0001 = await prisma.patient.findUnique({ where: { code: "P-0001" } });
  await H.goto(BASE + "/hospital");
  const row3 = H.locator('[data-testid=hospital-list] li[data-code="' + C3 + '"]');
  await row3.locator("input[name=patientId]").evaluate((i, id) => { i.value = id; }, p0001.id);
  await row3.locator("[data-action=new-invite]").click();
  await row3.getByText("Код не выдан").waitFor({ timeout: 10000 });
  check("пациенту со входом код не выдаётся", (await prisma.patientInvite.count({ where: { patientId: p0001.id } })) === 0);

  // 5 попыток
  const code3 = await newCode(H, C3);
  for (let i = 0; i < 5; i++) await enter(P2, C3, "ZZZZ-ZZZZ"); // 5 чужих ошибок
  const Q = await (await browser.newContext()).newPage();
  await enter(Q, C3, code3);
  check("после 5 ошибок верный код не принимается (пауза)", path(Q) === "/login/first");
  const pauseMsg = await Q.locator("#first-message").innerText();
  check("ответ тот же, что при ошибке, и с «подождите 15 минут»", pauseMsg === e1 && pauseMsg.includes("подождите 15 минут"), pauseMsg);
  const lk = await prisma.patientInvite.findFirst({ where: { patientId: p3.id }, orderBy: { createdAt: "desc" } });
  const key = await prisma.loginThrottle.findFirst({ where: { key: { startsWith: "invite:" + lk.id + ":" } } });
  check("код не сгорел, пауза стоит только на этом адресе", !lk.usedAt && !lk.lockedUntil && key?.n > 5);
  const other = await (await browser.newContext({ extraHTTPHeaders: { "cf-connecting-ip": "203.0.113.50" } })).newPage();
  await enter(other, C3, code3);
  check("чужие 5 ошибок не мешают пациенту с другого адреса", path(other) === "/login/first/password");
  await prisma.$executeRaw`UPDATE "LoginThrottle" SET "windowStart" = "windowStart" - interval '16 minutes' WHERE "key" LIKE 'invite:%'`; // прошло 15 минут
  await enter(Q, C3, code3);
  check("после паузы верный код принимается", path(Q) === "/login/first/password");
  // 14 дней
  const code4 = await newCode(H, C3);
  await prisma.patientInvite.updateMany({ where: { patientId: p3.id, usedAt: null }, data: { expiresAt: new Date(Date.now() - 1000) } });
  await enter(P2, C3, code4);
  check("просроченный код не принимается", path(P2) === "/login/first");
  // без входа на шаг 2 нельзя
  await P2.goto(BASE + "/login/first/password");
  check("шаг 2 без кодов закрыт", path(P2) === "/login/first");

  // Код не создался при передаче: передача успешна, больница видит «Выдать новый код»
  if (/localhost|127\.0\.0\.1/.test(process.env.DATABASE_URL ?? "")) {
    const CF = "INV-F" + RUN;
    await prisma.$executeRawUnsafe(`CREATE OR REPLACE FUNCTION e2e_fail_invite() RETURNS trigger AS $$ BEGIN
      IF EXISTS (SELECT 1 FROM "Patient" WHERE id = NEW."patientId" AND code LIKE 'INV-F%') THEN RAISE EXCEPTION 'e2e: invite fail'; END IF;
      RETURN NEW; END $$ LANGUAGE plpgsql`);
    await prisma.$executeRawUnsafe(`CREATE TRIGGER e2e_fail_invite BEFORE INSERT ON "PatientInvite" FOR EACH ROW EXECUTE FUNCTION e2e_fail_invite()`);
    try {
      await H.goto(BASE + "/hospital");
      await H.fill("input[name=code]", CF); await H.selectOption("select[name=diagnosis]", "MI");
      await H.selectOption("select[name=clinicId]", { index: 1 });
      await H.fill("textarea[name=recommendations]", "Контроль давления ежедневно."); await H.check("input[name=doctorVerified]");
      await H.click("form:has(input[name=code]) button[type=submit]");
      await H.getByText(CF + " передан").first().waitFor({ timeout: 15000 });
      check("код не создался — передача всё равно успешна", !!(await prisma.patient.findUnique({ where: { code: CF } })));
      check("больница видит «код не создался» и кнопку", await H.locator("[data-testid=invite-missing] [data-action=new-invite]").count() === 1 && await H.locator("[data-testid=invite-code]").count() === 0);
    } finally {
      await prisma.$executeRawUnsafe(`DROP TRIGGER IF EXISTS e2e_fail_invite ON "PatientInvite"`);
      await prisma.$executeRawUnsafe(`DROP FUNCTION IF EXISTS e2e_fail_invite()`);
    }
    await H.locator("[data-testid=invite-missing] [data-action=new-invite]").click();
    await H.locator("[data-testid=invite-missing] [data-testid=invite-code]").waitFor({ timeout: 15000 });
    check("кнопка «Выдать новый код» выдаёт код", /^[A-Z2-9]{4}-[A-Z2-9]{4}$/.test((await H.locator("[data-testid=invite-missing] [data-testid=invite-code]").innerText()).trim()));
  }
  // Листок: крупный шрифт
  const fs = await H.locator("[data-testid=invite-slip]").first().evaluate((s) => [parseFloat(getComputedStyle(s).fontSize), parseFloat(getComputedStyle(s.querySelector("[data-testid=invite-code]")).fontSize)]);
  check("листок крупным шрифтом (текст ≥ 20 px, код ≥ 30 px)", fs[0] >= 20 && fs[1] >= 30, fs.join(","));

  // Казахский и телефон
  const K = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage();
  await K.goto(BASE + "/login/first");
  await Promise.all([K.waitForLoadState("networkidle"), K.click("button[value=kk]")]); await K.waitForTimeout(800);
  check("первый вход на казахском", (await K.locator("body").innerText()).includes("Пациенттің алғашқы кіруі"));
  check("телефон: /login/first без горизонтальной прокрутки", (await K.evaluate(() => document.documentElement.scrollWidth)) <= 390);
  const { page: HM } = await login("hospital1", PW, { viewport: { width: 390, height: 844 } });
  await newCode(HM, C3);
  check("телефон: листок с кодом помещается", (await HM.evaluate(() => document.documentElement.scrollWidth)) <= 390);
  // Без JavaScript
  const N = await (await browser.newContext({ javaScriptEnabled: false })).newPage();
  await enter(N, C3, "ZZZZ-ZZZZ");
  check("без JavaScript форма первого входа отвечает", (await N.locator("#first-message").innerText()).includes(ERR));
} catch (e) {
  results.push("FAIL исключение: " + e.message);
} finally {
  await prisma.patient.deleteMany({ where: { code: { startsWith: "INV-" } } });
  await prisma.loginThrottle.deleteMany({ where: { key: { startsWith: "invite:" } } });
  await prisma.$disconnect();
  await browser.close();
}
console.log(results.join("\n"));
const fails = results.filter((r) => r.startsWith("FAIL")).length;
console.log(`\n${results.length - fails} из ${results.length} проверок прошли`);
process.exit(fails ? 1 : 0);
