import Link from "next/link";
import { prisma } from "@/lib/db";
import { requireRole } from "@/lib/access";
import { audit } from "@/lib/audit";
import { getT, orgName } from "@/lib/i18n";
import { formatDateTime } from "@/lib/dates";
import { MetalButton, MetalSkin } from "@/components/metal/Metal";
import { NewPassword } from "./NewPassword";
import { SHARED_LOGINS } from "@/lib/email";
import { createUser, resetPassword, setEmail, toggleActive, createOrg, renameOrg } from "./actions";

const box = "panel space-y-3";
const inp = "field";
const btn2 = "btn metal-silver !min-h-10 !px-4 !py-1.5"; // в длинных списках — без WebGL
const PAGE = 50;
const ACTIONS = ["LOGIN", "LOGIN_FAILED", "LOGOUT", "VIEW", "CREATE", "UPDATE", "DENIED", "RESET_REQUEST", "RESET_CODE_FAILED", "RESET_LIMIT", "RESET_MAIL_FAILED", "PASSWORD_RESET", "INVITE_ISSUED", "INVITE_FAILED", "PATIENT_ACTIVATED"];

export default async function AdminPage({ searchParams }: {
  searchParams: Promise<{ tab?: string; ok?: string; err?: string; action?: string; user?: string; page?: string }>;
}) {
  const admin = await requireRole("ADMIN");
  const sp = await searchParams;
  const tab = sp.tab === "orgs" || sp.tab === "audit" ? sp.tab : "users";
  const [, { t, lang }] = await Promise.all([audit(admin, "VIEW", "screen", "admin-" + tab), getT()]);
  const tabs = ["users", "orgs", "audit"] as const;

  return (
    <div className="space-y-5">
      <h1 className="text-3xl font-bold text-brand-800">{t("admin.title")}</h1>
      <nav className="flex flex-wrap gap-2">
        {tabs.map((k) => (
          <Link key={k} href={"/admin?tab=" + k} aria-current={tab === k ? "page" : undefined}
            className={"btn " + (tab === k ? "metal metal-teal" : "text-brand-800 bg-white/60 hover:bg-white")}>
            {tab === k && <MetalSkin tone="teal" />}<span>{t("admin.tab." + k)}</span>
          </Link>
        ))}
      </nav>
      {sp.ok && <p role="status" className="rounded-2xl bg-emerald-50 border border-emerald-600 text-emerald-950 px-4 py-2.5 font-semibold">✔ {t("admin.ok")}</p>}
      {sp.err && <p role="alert" className="rounded-2xl bg-red-50 border border-red-600 text-red-900 px-4 py-2.5 font-semibold">{t(sp.err.startsWith("aerr.") ? sp.err : "aerr.generic")}</p>}
      {tab === "users" && <Users adminId={admin.id} t={t} lang={lang} />}
      {tab === "orgs" && <Orgs t={t} lang={lang} />}
      {tab === "audit" && <Audit t={t} lang={lang} action={sp.action} user={sp.user} page={Number(sp.page) || 0} />}
    </div>
  );
}

type TT = { t: (k: string, v?: Record<string, string | number>) => string; lang: "ru" | "kk" };

async function Users({ adminId, t, lang }: TT & { adminId: string }) {
  const [users, orgs] = await Promise.all([
    prisma.user.findMany({ orderBy: [{ role: "asc" }, { login: "asc" }], include: { organization: true } }),
    prisma.organization.findMany({ orderBy: [{ type: "asc" }, { nameRu: "asc" }] }),
  ]);
  const pw = { short: t("pw.short"), common: t("pw.common"), weak: t("pw.weak"), ok: t("pw.ok"), strong: t("pw.strong"), show: t("login.show"), hide: t("login.hide") };
  return (
    <div className="space-y-5">
      <section className={box}>
        <h2 className="text-2xl font-bold text-brand-800">{t("admin.addUser")}</h2>
        <form action={createUser} className="grid gap-3 md:grid-cols-2">
          <label><span className="block font-semibold mb-1">{t("admin.role")}</span>
            <select name="role" required className={inp}>
              {["HOSPITAL", "CLINIC", "PATIENT", "CENTER", "UNIVERSITY", "ADMIN"].map((r) => <option key={r} value={r}>{t("role." + r)}</option>)}
            </select></label>
          <label><span className="block font-semibold mb-1">{t("admin.org")}</span>
            <select name="organizationId" className={inp}>
              <option value="">—</option>
              {orgs.map((o) => <option key={o.id} value={o.id}>{t("orgType." + o.type)}: {orgName(o, lang)}</option>)}
            </select></label>
          <label><span className="block font-semibold mb-1">{t("admin.login")}</span>
            <input name="login" maxLength={32} autoComplete="off" className={inp} /></label>
          <label><span className="block font-semibold mb-1">{t("admin.patientCode")}</span>
            <input name="patientCode" maxLength={20} autoComplete="off" className={inp} /></label>
          <label className="md:col-span-2"><span className="block font-semibold mb-1">{t("admin.email")}</span>
            <input name="email" type="email" maxLength={254} autoComplete="off" className={inp} /></label>
          <div><label htmlFor="new-user-password" className="block font-semibold mb-1">{t("admin.password")}</label>
            <NewPassword id="new-user-password" t={pw} full /></div>
          <div className="md:pt-8"><MetalButton type="submit">{t("admin.create")}</MetalButton></div>
        </form>
      </section>

      <section className={box}>
        <h2 className="text-2xl font-bold text-brand-800">{t("admin.tab.users")} ({users.length})</h2>
        <ul className="divide-y divide-slate-200" data-testid="users">
          {users.map((u) => (
            <li key={u.id} data-login={u.login} className="py-3 flex flex-wrap items-center gap-x-4 gap-y-2">
              <span className="text-lg font-bold min-w-32">{u.login}</span>
              <span className="min-w-40">{t("role." + u.role)}</span>
              <span className="text-slate-700 min-w-56">{u.organization ? orgName(u.organization, lang) : "—"}</span>
              <span className={"rounded-full border-2 px-3 py-0.5 font-semibold " + (u.isActive ? "border-emerald-700 bg-emerald-50 text-emerald-950" : "border-red-700 bg-red-50 text-red-900")}>
                {u.isActive ? "✔ " + t("admin.active") : "⛔ " + t("admin.blocked")}
              </span>
              {u.id === adminId && <span className="text-slate-600">({t("admin.you")})</span>}
              {SHARED_LOGINS.has(u.login) ? (
                <span className="text-slate-600 w-full">{t("admin.sharedNoEmail")}</span>
              ) : (
                <form action={setEmail} className="flex flex-wrap gap-2 w-full" data-testid="email-form">
                  <input type="hidden" name="userId" value={u.id} />
                  <input name="email" type="email" maxLength={254} defaultValue={u.email ?? ""} placeholder={t("admin.emailPlaceholder")} aria-label={t("admin.email")}
                    autoComplete="off" className="field !w-auto flex-1 min-w-56 !py-1.5 !text-base" />
                  <button type="submit" className={btn2}>{t("admin.saveEmail")}</button>
                </form>
              )}
              <div className="flex flex-wrap gap-2 sm:ml-auto w-full sm:w-auto">
                <form action={resetPassword} className="flex flex-wrap gap-2 w-full sm:w-auto">
                  <input type="hidden" name="userId" value={u.id} />
                  <div className="w-full sm:w-60"><NewPassword t={pw} label={t("admin.newPassword")} /></div>
                  <button type="submit" className={btn2}>{t("admin.resetPw")}</button>
                </form>
                {u.id !== adminId && (
                  <form action={toggleActive}>
                    <input type="hidden" name="userId" value={u.id} />
                    <button type="submit" data-action="toggle" className={btn2}>{u.isActive ? t("admin.block") : t("admin.unblock")}</button>
                  </form>
                )}
              </div>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

async function Orgs({ t, lang }: TT) {
  const orgs = await prisma.organization.findMany({
    orderBy: [{ type: "asc" }, { nameRu: "asc" }],
    include: { _count: { select: { users: true, clinicPatients: true, hospitalPatients: true } } },
  });
  return (
    <div className="space-y-5">
      <section className={box}>
        <h2 className="text-2xl font-bold text-brand-800">{t("admin.addOrg")}</h2>
        <form action={createOrg} className="grid gap-3 md:grid-cols-4">
          <label><span className="block font-semibold mb-1">{t("admin.type")}</span>
            <select name="type" className={inp}>
              {["HOSPITAL", "CLINIC", "CENTER", "UNIVERSITY", "ADMIN"].map((x) => <option key={x} value={x}>{t("orgType." + x)}</option>)}
            </select></label>
          <label><span className="block font-semibold mb-1">{t("admin.nameRu")}</span><input name="nameRu" required minLength={3} maxLength={120} className={inp} /></label>
          <label><span className="block font-semibold mb-1">{t("admin.nameKk")}</span><input name="nameKk" required minLength={3} maxLength={120} className={inp} /></label>
          <div className="flex items-end"><MetalButton type="submit">{t("admin.create")}</MetalButton></div>
        </form>
      </section>
      <section className={box}>
        <h2 className="text-2xl font-bold text-brand-800">{t("admin.tab.orgs")} ({orgs.length})</h2>
        <ul className="divide-y divide-slate-200">
          {orgs.map((o) => (
            <li key={o.id} className="py-3 space-y-2">
              <div className="flex flex-wrap gap-x-4">
                <span className="font-bold">{t("orgType." + o.type)}</span>
                <span>{orgName(o, lang)}</span>
                <span className="text-slate-600">{t("admin.users")}: {o._count.users}</span>
                {(o.type === "CLINIC" || o.type === "HOSPITAL") && (
                  <span className="text-slate-600">{t("admin.patients")}: {o._count.clinicPatients + o._count.hospitalPatients}</span>
                )}
              </div>
              <form action={renameOrg} className="flex flex-wrap gap-2">
                <input type="hidden" name="orgId" value={o.id} />
                <input name="nameRu" defaultValue={o.nameRu} required minLength={3} maxLength={120} aria-label={t("admin.nameRu")} className="field !w-auto flex-1 min-w-48" />
                <input name="nameKk" defaultValue={o.nameKk} required minLength={3} maxLength={120} aria-label={t("admin.nameKk")} className="field !w-auto flex-1 min-w-48" />
                <button type="submit" className={btn2}>{t("admin.rename")}</button>
              </form>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

async function Audit({ t, lang, action, user, page }: TT & { action?: string; user?: string; page: number }) {
  const where = {
    ...(action && ACTIONS.includes(action) ? { action } : {}),
    ...(user ? { userLogin: { contains: user.slice(0, 32), mode: "insensitive" as const } } : {}),
  };
  const [rows, total] = await Promise.all([
    prisma.auditLog.findMany({ where, orderBy: { at: "desc" }, skip: page * PAGE, take: PAGE }),
    prisma.auditLog.count({ where }),
  ]);
  const q = (p: number) => "/admin?tab=audit&page=" + p + (action ? "&action=" + action : "") + (user ? "&user=" + encodeURIComponent(user) : "");
  return (
    <section className={box}>
      <form className="flex flex-wrap items-end gap-3" action="/admin">
        <input type="hidden" name="tab" value="audit" />
        <label><span className="block font-semibold mb-1">{t("admin.filterAction")}</span>
          <select name="action" defaultValue={action ?? ""} className={inp}>
            <option value="">{t("admin.all")}</option>
            {ACTIONS.map((a) => <option key={a} value={a}>{a}</option>)}
          </select></label>
        <label><span className="block font-semibold mb-1">{t("admin.filterUser")}</span>
          <input name="user" defaultValue={user ?? ""} className={inp} /></label>
        <MetalButton type="submit">{t("admin.filter")}</MetalButton>
        <span className="text-slate-700 ml-auto">{total}</span>
      </form>
      <div className="overflow-x-auto">
        <table className="w-full text-left text-base" data-testid="audit">
          <thead><tr className="border-b-2 border-slate-300">
            <th className="py-2 pr-3">{t("admin.when")}</th><th className="pr-3">{t("admin.who")}</th><th className="pr-3">{t("admin.what")}</th>
            <th className="pr-3">{t("admin.object")}</th><th>{t("admin.details")}</th></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} className={"border-b border-slate-200 " + (r.action === "DENIED" || r.action === "LOGIN_FAILED" ? "bg-red-50" : "")}>
                <td className="py-1 pr-3 whitespace-nowrap">{formatDateTime(r.at, lang)}</td>
                <td className="pr-3">{r.userLogin ?? "—"}{r.role ? " (" + t("role." + r.role) + ")" : ""}</td>
                <td className="pr-3 font-semibold">{r.action}</td>
                <td className="pr-3">{[r.entity, r.entityId].filter(Boolean).join(" ") || "—"}</td>
                <td className="text-slate-700 break-all">{r.details ? JSON.stringify(r.details) : ""}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="flex justify-between">
        {page > 0 ? <Link className={btn2} href={q(page - 1)}>{t("admin.prev")}</Link> : <span />}
        {(page + 1) * PAGE < total ? <Link className={btn2} href={q(page + 1)}>{t("admin.next")}</Link> : <span />}
      </div>
    </section>
  );
}
