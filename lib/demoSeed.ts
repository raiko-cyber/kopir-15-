// Демоданные. Все организации и пациенты вымышленные. Даты считаются от сегодняшнего дня (Asia/Almaty).
// Используется командой `npm run seed` и ежедневным сбросом демо (lib/demoReset.ts).
import type { PrismaClient, Diagnosis, PatientStatus, Role } from "@prisma/client";
import bcrypt from "bcryptjs";
import { todayAlmaty, addDays, almatyMoment, almatyDateString } from "./dates";
import { normalizeEmail } from "./email";


// Детерминированный генератор случайных чисел, чтобы демо было одинаковым
function rng(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const REC: Record<Diagnosis, string> = {
  MI: "Наблюдение кардиолога ПМСП. Ежедневно контролировать давление и пульс. Продолжать препараты, назначенные при выписке. / МСАК кардиологының бақылауы. Қан қысымы мен тамыр соғуын күн сайын бақылау. Шығарылған кезде тағайындалған дәрілерді жалғастыру.",
  STROKE: "Наблюдение невролога ПМСП. Контролировать давление. Упражнения по плану реабилитации стационара. / МСАК неврологының бақылауы. Қан қысымын бақылау. Стационардың оңалту жоспары бойынша жаттығулар.",
  T2DM: "Наблюдение эндокринолога ПМСП. Вести дневник глюкозы крови. Продолжать препараты, назначенные при выписке. / МСАК эндокринологының бақылауы. Қандағы глюкоза күнделігін жүргізу. Шығарылған кезде тағайындалған дәрілерді жалғастыру.",
};

const CLINIC_COMMENTS = [
  "Позвонили пациенту, приём подтверждён.",
  "Пациент не ответил, повторим звонок завтра.",
  "Направлены результаты анализов из стационара.",
];

export const DEMO_RESET_ACTION = "DEMO_RESET";

/** Полностью пересоздаёт демоданные. Пароли берутся только из переменных окружения. */
export async function seedDemo(prisma: PrismaClient) {
  const pw = process.env.DEMO_PASSWORD;
  const adminPw = process.env.ADMIN_PASSWORD;
  if (!pw) throw new Error("DEMO_PASSWORD не задан в переменных окружения");
  if (!adminPw || adminPw.length < 16) throw new Error("ADMIN_PASSWORD не задан или короче 16 символов");
  if (adminPw === pw) throw new Error("ADMIN_PASSWORD должен отличаться от DEMO_PASSWORD");
  const hash = await bcrypt.hash(pw, 10);
  const adminHash = await bcrypt.hash(adminPw, 10);
  const now = new Date();
  const today = todayAlmaty(now);
  const notFuture = (d: Date) => (d.getTime() > now.getTime() - 60_000 ? new Date(now.getTime() - 60_000) : d);

  // Очистка (в правильном порядке)
  await prisma.auditLog.deleteMany();
  await prisma.trainingAttempt.deleteMany();
  await prisma.trainingCase.deleteMany();
  await prisma.session.deleteMany();
  await prisma.passwordResetCode.deleteMany();
  await prisma.patientInvite.deleteMany();
  await prisma.loginThrottle.deleteMany();
  await prisma.worseFlagEvent.deleteMany();
  await prisma.surveyResponse.deleteMany();
  await prisma.clinicComment.deleteMany();
  await prisma.statusChange.deleteMany();
  await prisma.user.deleteMany();
  await prisma.patient.deleteMany();
  await prisma.organization.deleteMany();

  const org = (type: any, nameRu: string, nameKk: string) => prisma.organization.create({ data: { type, nameRu, nameKk } });
  const h1 = await org("HOSPITAL", "Демо-стационар №1", "№1 демо-стационар");
  const h2 = await org("HOSPITAL", "Демо-стационар №2", "№2 демо-стационар");
  const c1 = await org("CLINIC", "Демо-поликлиника «А»", "«А» демо-емханасы");
  const c2 = await org("CLINIC", "Демо-поликлиника «Б»", "«Б» демо-емханасы");
  const c3 = await org("CLINIC", "Демо-поликлиника «В»", "«В» демо-емханасы");
  const center = await org("CENTER", "Демо-центр мониторинга", "Демо мониторинг орталығы");
  const uni = await org("UNIVERSITY", "Демо-медуниверситет", "Демо медицина университеті");
  const adm = await org("ADMIN", "Администрация сервиса (демо)", "Сервис әкімшілігі (демо)");

  const mk = (login: string, role: Role, organizationId: string | null, patientId: string | null = null, passwordHash = hash) =>
    prisma.user.create({ data: { login, role, organizationId, patientId, passwordHash } });
  const uH1 = await mk("hospital1", "HOSPITAL", h1.id);
  const uH2 = await mk("hospital2", "HOSPITAL", h2.id);
  // Почта для показа восстановления пароля: сброс демо удаляет пользователей, поэтому задаём её здесь
  const recovery = normalizeEmail(process.env.DEMO_RECOVERY_EMAIL);
  if (recovery) await prisma.user.update({ where: { id: uH2.id }, data: { email: recovery } });
  const uC1 = await mk("clinic1", "CLINIC", c1.id);
  const uC2 = await mk("clinic2", "CLINIC", c2.id);
  const uC3 = await mk("clinic3", "CLINIC", c3.id);
  await mk("center", "CENTER", center.id);
  await mk("university", "UNIVERSITY", uni.id);
  await mk("admin", "ADMIN", adm.id, null, adminHash); // отдельный пароль администратора

  const hospitals = [{ o: h1, u: uH1 }, { o: h2, u: uH2 }];
  const clinics = [{ o: c1, u: uC1 }, { o: c2, u: uC2 }, { o: c3, u: uC3 }];
  const diags: Diagnosis[] = ["MI", "STROKE", "T2DM"];
  // 25 вымышленных пациентов, по 4 группам по очереди: в сроке → срок истекает (≤3 дня) → просрочен → на наблюдении.
  // Даты считаются от сегодняшнего дня, поэтому группы верны в любой день запуска.
  type Spec = { status: PatientStatus; day: number; regDay?: number };
  const GROUPS: Spec[][] = [
    // в сроке: дни 0..11, ещё не на наблюдении
    [{ status: "APPOINTED", day: 3 }, { status: "TRANSFERRED", day: 0 }, { status: "ACCEPTED", day: 1 }, { status: "ACCEPTED", day: 5 },
     { status: "APPOINTED", day: 8 }, { status: "TRANSFERRED", day: 10 }, { status: "APPOINTED", day: 11 }],
    // срок истекает: дни 12..15
    [{ status: "ACCEPTED", day: 12 }, { status: "TRANSFERRED", day: 13 }, { status: "APPOINTED", day: 14 },
     { status: "ACCEPTED", day: 15 }, { status: "APPOINTED", day: 13 }, { status: "TRANSFERRED", day: 15 }],
    // просрочен: день 16 и позже, не на наблюдении
    [{ status: "ACCEPTED", day: 16 }, { status: "TRANSFERRED", day: 18 }, { status: "APPOINTED", day: 20 },
     { status: "ACCEPTED", day: 22 }, { status: "TRANSFERRED", day: 24 }, { status: "APPOINTED", day: 25 }],
    // взят на наблюдение: 5 в срок, 1 с опозданием (день 17)
    [{ status: "REGISTERED", day: 6, regDay: 4 }, { status: "REGISTERED", day: 10, regDay: 8 }, { status: "REGISTERED", day: 14, regDay: 11 },
     { status: "REGISTERED", day: 19, regDay: 13 }, { status: "REGISTERED", day: 23, regDay: 17 }, { status: "REGISTERED", day: 25, regDay: 12 }],
  ];
  const used = [0, 0, 0, 0];
  const WORSE = new Set([6, 7, 14]); // «стало хуже» (7 — поликлиника «А»)
  const CLEARED = 10; // пример снятой отметки
  const r = rng(20261215);

  for (let i = 1; i <= 25; i++) {
    const code = "P-" + String(i).padStart(4, "0");
    const hosp = hospitals[(i - 1) % 2];
    const cl = clinics[(i - 1) % 3];
    const diagnosis = diags[Math.floor((i - 1) / 3) % 3];
    const g = (i - 1) % 4;
    const spec = GROUPS[g][used[g]++];
    const day = spec.day;
    const discharge = addDays(today, -day);
    const status: PatientStatus = spec.status;

    const acceptDay = Math.min(day, 1);
    const regDay = spec.regDay ?? day;
    const apptSetDay = Math.min(day, regDay, acceptDay + 1 + (i % 3));

    let appointmentAt: Date | null = null;
    let registeredAt: Date | null = null;
    if (status === "APPOINTED") appointmentAt = almatyMoment(addDays(today, 1 + (i % 5)), 10, 30);
    if (status === "REGISTERED") {
      appointmentAt = notFuture(almatyMoment(addDays(discharge, regDay), 9, 30));
      registeredAt = notFuture(almatyMoment(addDays(discharge, regDay), 10, 15));
    }
    const worse = WORSE.has(i);

    const p = await prisma.patient.create({
      data: {
        code, diagnosis, dischargeDate: discharge, hospitalId: hosp.o.id, clinicId: cl.o.id,
        recommendations: REC[diagnosis], doctorVerified: true, status, appointmentAt, registeredAt,
        worseFlag: worse, worseFlagAt: worse ? notFuture(almatyMoment(today, 8, 0)) : null,
        createdById: hosp.u.id, createdAt: notFuture(almatyMoment(discharge, 12)),
      },
    });

    // История статусов
    const steps: { to: PatientStatus; at: Date; by: string }[] = [
      { to: "TRANSFERRED", at: almatyMoment(discharge, 12), by: hosp.u.id },
    ];
    const idx = ["TRANSFERRED", "ACCEPTED", "APPOINTED", "REGISTERED"].indexOf(status);
    if (idx >= 1) steps.push({ to: "ACCEPTED", at: almatyMoment(addDays(discharge, acceptDay), 9), by: cl.u.id });
    if (idx >= 2) steps.push({ to: "APPOINTED", at: almatyMoment(addDays(discharge, apptSetDay), 11), by: cl.u.id });
    if (idx >= 3) steps.push({ to: "REGISTERED", at: registeredAt!, by: cl.u.id });
    let prev: PatientStatus | null = null;
    for (const s of steps) {
      await prisma.statusChange.create({ data: { patientId: p.id, fromStatus: prev, toStatus: s.to, userId: s.by, at: notFuture(s.at) } });
      prev = s.to;
    }

    // Опросы пациента
    if (worse) {
      const at = notFuture(almatyMoment(today, 8, 0));
      await prisma.surveyResponse.create({ data: { patientId: p.id, gotMedicine: r() < 0.5, knowsDate: status === "APPOINTED", feltWorse: true, at } });
      await prisma.worseFlagEvent.create({ data: { patientId: p.id, action: "RAISED", at } });
    } else if (i === CLEARED) {
      const at = notFuture(almatyMoment(addDays(today, -1), 9, 0));
      await prisma.surveyResponse.create({ data: { patientId: p.id, gotMedicine: true, knowsDate: true, feltWorse: true, at } });
      await prisma.worseFlagEvent.create({ data: { patientId: p.id, action: "RAISED", at } });
      await prisma.worseFlagEvent.create({
        data: { patientId: p.id, action: "CLEARED", userId: cl.u.id, at: notFuture(almatyMoment(addDays(today, -1), 11, 0)),
          comment: "Позвонили пациенту: состояние стабильное, приём подтверждён." },
      });
    } else if (day >= 2 && r() < 0.4) {
      await prisma.surveyResponse.create({
        data: { patientId: p.id, gotMedicine: r() < 0.8, knowsDate: status === "APPOINTED" || status === "REGISTERED", feltWorse: false,
          at: notFuture(almatyMoment(addDays(discharge, 2), 19)) },
      });
    }

    // Комментарии поликлиники
    if (status !== "TRANSFERRED" && r() < 0.3) {
      await prisma.clinicComment.create({
        data: { patientId: p.id, userId: cl.u.id, text: CLINIC_COMMENTS[i % CLINIC_COMMENTS.length],
          at: notFuture(almatyMoment(addDays(discharge, acceptDay), 9, 30)) },
      });
    }

    if (i === 1) await mk(code, "PATIENT", null, p.id); // демо-пациент входит по своему коду
  }

  // У поликлиники «А» не меньше 5 ответивших на опрос (иначе диаграмма опроса — «Мало данных»).
  // Число пациентов не меняется: ответы добавляются тем, кто ещё не отвечал, выписан 2+ дня назад.
  const cA = clinics[0].o.id;
  const answered = new Set((await prisma.surveyResponse.findMany({ where: { patient: { clinicId: cA } }, select: { patientId: true } })).map((s) => s.patientId));
  const quiet = await prisma.patient.findMany({ where: { clinicId: cA, dischargeDate: { lte: addDays(today, -2) } }, orderBy: { code: "asc" } });
  for (const p of quiet) {
    if (answered.size >= 5) break;
    if (answered.has(p.id)) continue;
    await prisma.surveyResponse.create({
      data: { patientId: p.id, gotMedicine: answered.size % 3 !== 0, knowsDate: p.status === "APPOINTED" || p.status === "REGISTERED", feltWorse: false,
        at: notFuture(almatyMoment(addDays(p.dischargeDate, 2), 19)) },
    });
    answered.add(p.id);
  }

  // Учебные задачи для вуза (только вымышленные случаи)
  type C = { label: string; diagnosis: Diagnosis; day: number; status: PatientStatus; worse: boolean };
  const tasks: { cases: C[]; correct: string; ru: string; kk: string }[] = [
    {
      cases: [
        { label: "A", diagnosis: "MI", day: 5, status: "ACCEPTED", worse: false },
        { label: "B", diagnosis: "STROKE", day: 17, status: "TRANSFERRED", worse: false },
        { label: "C", diagnosis: "T2DM", day: 13, status: "ACCEPTED", worse: false },
      ],
      correct: "B",
      ru: "B просрочен: идёт день 17, а срок закончился в день 15. Просроченные стоят выше тех, у кого срок скоро (C — осталось 2 дня).",
      kk: "B мерзімі өтіп кеткен: 17-күн, ал мерзім 15-күні аяқталды. Мерзімі өткендер мерзімі жақындағандардан жоғары тұрады (C — 2 күн қалды).",
    },
    {
      cases: [
        { label: "A", diagnosis: "T2DM", day: 16, status: "APPOINTED", worse: false },
        { label: "B", diagnosis: "MI", day: 4, status: "ACCEPTED", worse: true },
        { label: "C", diagnosis: "STROKE", day: 14, status: "TRANSFERRED", worse: false },
      ],
      correct: "B",
      ru: "B ответил «Стало хуже». Такой сигнал всегда первый в очереди, даже если у других срок просрочен.",
      kk: "B «Жағдайым нашарлады» деп жауап берді. Мұндай белгі әрқашан кезекте бірінші, басқалардың мерзімі өтсе де.",
    },
    {
      cases: [
        { label: "A", diagnosis: "STROKE", day: 12, status: "TRANSFERRED", worse: false },
        { label: "B", diagnosis: "MI", day: 9, status: "ACCEPTED", worse: false },
        { label: "C", diagnosis: "T2DM", day: 20, status: "REGISTERED", worse: false },
      ],
      correct: "A",
      ru: "C уже на наблюдении — звонок не срочный. У A осталось 3 дня, у B — 6 дней. Первым звоним A.",
      kk: "C динамикалық бақылауда — қоңырау шұғыл емес. A-ға 3 күн, B-ға 6 күн қалды. Алдымен A-ға қоңырау шаламыз.",
    },
    {
      cases: [
        { label: "A", diagnosis: "MI", day: 18, status: "ACCEPTED", worse: false },
        { label: "B", diagnosis: "T2DM", day: 22, status: "TRANSFERRED", worse: false },
        { label: "C", diagnosis: "STROKE", day: 14, status: "APPOINTED", worse: false },
      ],
      correct: "B",
      ru: "A и B оба просрочены. Внутри группы порядок по сроку: у B срок закончился раньше (день 22 против дня 18).",
      kk: "A мен B екеуінің де мерзімі өткен. Топ ішінде мерзім бойынша: B-ның мерзімі ертерек аяқталды (22-күн, A — 18-күн).",
    },
    {
      cases: [
        { label: "A", diagnosis: "T2DM", day: 3, status: "ACCEPTED", worse: true },
        { label: "B", diagnosis: "MI", day: 10, status: "APPOINTED", worse: true },
        { label: "C", diagnosis: "STROKE", day: 19, status: "ACCEPTED", worse: false },
      ],
      correct: "B",
      ru: "A и B оба сообщили «Стало хуже» — они выше просроченного C. Между ними порядок по сроку: B выписан раньше.",
      kk: "A мен B екеуі де «Жағдайым нашарлады» деді — олар мерзімі өткен C-дан жоғары. Олардың арасында мерзім бойынша: B ертерек шығарылды.",
    },
  ];
  let n = 0;
  for (const tk of tasks) {
    n++;
    await prisma.trainingCase.create({
      data: {
        order: n,
        titleRu: `Задача ${n}. Кому позвонить первым?`,
        titleKk: `${n}-тапсырма. Кімге бірінші қоңырау шалу керек?`,
        cases: tk.cases as any, correctLabel: tk.correct, explanationRu: tk.ru, explanationKk: tk.kk,
      },
    });
  }

  // Отметка для ежедневного сброса: в какой день (по Алматы) демо пересоздано
  await prisma.auditLog.create({ data: { action: DEMO_RESET_ACTION, entity: "demo", details: { day: almatyDateString(now) } } });
}

