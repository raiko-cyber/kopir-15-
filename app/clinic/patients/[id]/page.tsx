import Link from "next/link";
import { prisma } from "@/lib/db";
import { requireRole } from "@/lib/access";
import { audit } from "@/lib/audit";
import { redirect } from "next/navigation";
import { canViewPatient } from "@/lib/permissions";
import { getT, orgName } from "@/lib/i18n";
import { addDays, almatyMoment, formatDate, formatDateTime, toAlmatyInput, todayAlmaty } from "@/lib/dates";
import { STATUS_ORDER, deadlineInfo, nextStatus, registeredOnTime } from "@/lib/rules";
import { StatusBadge, DeadlineBadge, WorseBadge } from "@/components/Badges";
import { DayDial } from "@/components/DayDial";
import { MetalButton } from "@/components/metal/Metal";
import { advanceStatus, reschedule, addComment, clearWorseFlag } from "../../actions";

const box = "panel space-y-3";
const inp = "field";

export default async function PatientCard({ params, searchParams }: {
  params: Promise<{ id: string }>; searchParams: Promise<{ ok?: string; err?: string }>;
}) {
  const user = await requireRole("CLINIC");
  const { id } = await params;
  const { ok, err } = await searchParams;
  // Один запрос: пациент вместе с историей, права проверяем по нему же
  const p = await prisma.patient.findUnique({
    where: { id },
    include: {
      hospital: true,
      statusChanges: { orderBy: { at: "asc" }, include: { user: { select: { login: true } } } },
      comments: { orderBy: { at: "desc" }, include: { user: { select: { login: true } } } },
      surveys: { orderBy: { at: "desc" }, take: 10 },
      flagEvents: { orderBy: { at: "desc" }, include: { user: { select: { login: true } } } },
    },
  });
  if (!p || !canViewPatient(user, p)) {
    await audit(user, "DENIED", "patient", id, { mode: "view" });
    redirect("/forbidden");
  }
  const [, { t, lang }] = await Promise.all([audit(user, "VIEW", "patient", p.id, { code: p.code }), getT()]);
  const info = deadlineInfo(p);
  const next = nextStatus(p.status);
  const defaultAppt = toAlmatyInput(almatyMoment(addDays(todayAlmaty(), 1), 10));
  const fromDischarge = almatyMoment(p.dischargeDate, 0);
  const minAppt = toAlmatyInput(fromDischarge > new Date() ? fromDischarge : new Date()); // не в прошлом
  const yn = (b: boolean) => (b ? t("common.yes") : t("common.no"));

  return (
    <div className="space-y-5">
      <Link href="/clinic" className="text-brand-800 underline underline-offset-4 font-semibold">{t("card.backToQueue")}</Link>

      {ok && <p role="status" className="rounded-2xl bg-emerald-50 border border-emerald-600 text-emerald-950 px-4 py-2.5 font-semibold">✔ {t("card.saved")}</p>}
      {err && <p role="alert" className="rounded-2xl bg-red-50 border border-red-600 text-red-900 px-4 py-2.5 font-semibold">{t(err.startsWith("err.") ? err : "err.generic")}</p>}

      <section className={box}>
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-3xl font-bold text-brand-800 mr-auto">{t("card.title", { code: p.code })}</h1>
          {p.worseFlag && <WorseBadge t={t} />}
          <StatusBadge status={p.status} t={t} />
          <DeadlineBadge info={info} onTime={registeredOnTime(p)} t={t} />
        </div>
        <div className="flex flex-wrap-reverse items-center gap-x-8 gap-y-4">
        <dl className="grid gap-x-6 gap-y-3 md:grid-cols-2 flex-1 min-w-60">
          <div><dt className="text-slate-600 text-base">{t("field.diagnosis")}</dt><dd className="font-semibold">{t("diag." + p.diagnosis)}</dd></div>
          <div><dt className="text-slate-600 text-base">{t("field.hospital")}</dt><dd className="font-semibold">{orgName(p.hospital, lang)}</dd></div>
          <div><dt className="text-slate-600 text-base">{t("field.discharge")}</dt><dd className="font-semibold">{formatDate(p.dischargeDate, lang)} · {t("common.dayN", { n: info.day })}</dd></div>
          <div><dt className="text-slate-600 text-base">{t("field.deadline")}</dt><dd className="font-semibold">{formatDate(info.deadline, lang)}</dd></div>
          <div><dt className="text-slate-600 text-base">{t("field.appointment")}</dt><dd className="font-semibold">{p.appointmentAt ? formatDateTime(p.appointmentAt, lang) : t("card.notAppointed")}</dd></div>
          <div><dt className="text-slate-600 text-base">{t("card.verified")}</dt><dd className="font-semibold">{p.doctorVerified ? "✔ " + t("common.yes") : t("card.notVerified")}</dd></div>
        </dl>
        {!info.registered && <DayDial info={info} t={t} />}
        </div>
        <div>
          <div className="text-slate-600 text-base">{t("field.recommendations")}</div>
          <p className="whitespace-pre-line">{p.recommendations}</p>
        </div>
      </section>

      {p.worseFlag && (
        <section className="panel row-alert space-y-3" data-testid="worse-panel">
          <h2 className="text-2xl font-bold text-red-900">❗ {t("card.worseTitle")}</h2>
          {p.worseFlagAt && <p className="text-red-950">{formatDateTime(p.worseFlagAt, lang)}</p>}
          <p className="text-red-950">{t("card.worseHint")}</p>
          <form action={clearWorseFlag} className="space-y-2">
            <input type="hidden" name="patientId" value={p.id} />
            <label className="block">
              <span className="block font-semibold mb-1">{t("card.flagComment")}</span>
              <textarea name="comment" required minLength={3} maxLength={1000} rows={2} className={inp} />
            </label>
            <MetalButton type="submit" tone="danger">{t("card.clearFlag")}</MetalButton>
          </form>
        </section>
      )}

      <section className={box}>
        <h2 className="text-2xl font-bold text-brand-800">{t("card.nextStep")}</h2>
        <ol className="flex flex-wrap gap-2" aria-label={t("field.status")}>
          {STATUS_ORDER.map((s, i) => {
            const reached = STATUS_ORDER.indexOf(p.status) >= i;
            return (
              <li key={s} className={"rounded-full px-4 py-1 border font-semibold " + (reached ? "bg-brand-700 text-white border-brand-700" : "bg-white/70 text-slate-700 border-slate-400")}>
                {i + 1}. {t("status." + s)}{reached ? " ✓" : ""}
              </li>
            );
          })}
        </ol>
        {next === "ACCEPTED" && (
          <form action={advanceStatus}>
            <input type="hidden" name="patientId" value={p.id} />
            <input type="hidden" name="to" value="ACCEPTED" />
            <MetalButton type="submit" data-action="accept">{t("card.accept")}</MetalButton>
          </form>
        )}
        {next === "APPOINTED" && (
          <form action={advanceStatus} className="flex flex-wrap items-end gap-3">
            <input type="hidden" name="patientId" value={p.id} />
            <input type="hidden" name="to" value="APPOINTED" />
            <label className="block">
              <span className="block font-semibold mb-1">{t("field.appointmentAt")}</span>
              <input type="datetime-local" name="appointmentAt" required min={minAppt} defaultValue={defaultAppt} className={inp} />
            </label>
            <MetalButton type="submit" data-action="appoint">{t("card.appoint")}</MetalButton>
          </form>
        )}
        {next === "REGISTERED" && (
          <div className="flex flex-wrap items-end gap-6">
            <form action={advanceStatus}>
              <input type="hidden" name="patientId" value={p.id} />
              <input type="hidden" name="to" value="REGISTERED" />
              <MetalButton type="submit" data-action="register">{t("card.register")}</MetalButton>
            </form>
            <form action={reschedule} className="flex flex-wrap items-end gap-3">
              <input type="hidden" name="patientId" value={p.id} />
              <label className="block">
                <span className="block font-semibold mb-1">{t("field.appointmentAt")}</span>
                <input type="datetime-local" name="appointmentAt" required min={minAppt}
                  defaultValue={p.appointmentAt ? toAlmatyInput(p.appointmentAt) : defaultAppt} className={inp} />
              </label>
              <MetalButton type="submit" tone="silver">{t("card.reschedule")}</MetalButton>
            </form>
          </div>
        )}
        {next === null && <p className="font-semibold text-emerald-900">✔ {t("card.done")}</p>}
      </section>

      <div className="grid gap-5 md:grid-cols-2">
        <section className={box}>
          <h2 className="text-xl font-bold text-brand-800">{t("card.comments")}</h2>
          <form action={addComment} className="space-y-2">
            <input type="hidden" name="patientId" value={p.id} />
            <textarea name="text" required minLength={3} maxLength={1000} rows={2} className={inp} aria-label={t("card.addComment")} />
            <MetalButton type="submit" tone="silver">{t("card.addComment")}</MetalButton>
          </form>
          {p.comments.length === 0 && <p className="text-slate-600">{t("card.noComments")}</p>}
          <ul className="space-y-2">
            {p.comments.map((c) => (
              <li key={c.id} className="rounded-xl bg-brand-50 px-3.5 py-2.5">
                <div className="text-base text-slate-600">{formatDateTime(c.at, lang)} · {c.user.login}</div>
                <div className="whitespace-pre-line">{c.text}</div>
              </li>
            ))}
          </ul>
        </section>

        <section className={box}>
          <h2 className="text-xl font-bold text-brand-800">{t("card.surveys")}</h2>
          {p.surveys.length === 0 && <p className="text-slate-600">{t("card.noSurveys")}</p>}
          <ul className="space-y-2">
            {p.surveys.map((s) => (
              <li key={s.id} className={"rounded-xl border px-3.5 py-2.5 " + (s.feltWorse ? "border-red-500 bg-red-50" : "border-slate-200")}>
                <div className="text-base text-slate-600">{formatDateTime(s.at, lang)}</div>
                <div>{t("q.gotMedicine")} <b>{yn(s.gotMedicine)}</b></div>
                <div>{t("q.knowsDate")} <b>{yn(s.knowsDate)}</b></div>
                <div>{t("q.feltWorse")} <b className={s.feltWorse ? "text-red-800" : ""}>{yn(s.feltWorse)}</b></div>
              </li>
            ))}
          </ul>
        </section>

        <section className={box}>
          <h2 className="text-xl font-bold text-brand-800">{t("card.history")}</h2>
          <ul className="space-y-1">
            {p.statusChanges.map((s) => (
              <li key={s.id}>{formatDateTime(s.at, lang)} — <b>{t("status." + s.toStatus)}</b>{s.user ? " · " + s.user.login : ""}</li>
            ))}
          </ul>
        </section>

        <section className={box}>
          <h2 className="text-xl font-bold text-brand-800">{t("card.flagHistory")}</h2>
          {p.flagEvents.length === 0 && <p className="text-slate-600">—</p>}
          <ul className="space-y-1">
            {p.flagEvents.map((f) => (
              <li key={f.id}>
                {formatDateTime(f.at, lang)} — <b>{t("flag." + f.action)}</b>{f.user ? " · " + f.user.login : ""}
                {f.comment && <div className="text-slate-700 pl-4">«{f.comment}»</div>}
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}
