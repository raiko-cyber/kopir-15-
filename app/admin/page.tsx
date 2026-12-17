import Link from "next/link";
import { prisma } from "@/lib/db";
import { requireRole } from "@/lib/access";
import { audit } from "@/lib/audit";
import { getT, orgName } from "@/lib/i18n";
import { formatDateTime } from "@/lib/dates";
import { createUser, resetPassword, toggleActive, createOrg, renameOrg } from "./actions";

const box = "bg-white rounded-xl border border-slate-200 p-4 space-y-3";
const inp = "rounded-md border-2 border-slate-400 bg-white px-3 py-2 text-lg w-full";
const btn = "rounded-md bg-brand-700 hover:bg-brand-800 text-white font-bold px-4 py-2";
const btn2 = "rounded-md border-2 border-brand-700 text-brand-800 bg-white hover:bg-brand-50 font-bold px-4 py-2";
const PAGE = 50;
const ACTIONS = ["LOGIN", "LOGIN_FAILED", "LOGOUT", "VIEW", "CREATE", "UPDATE", "DENIED"];

export default async function AdminPage({ searchParams }: {
  searchParams: Promise<{ tab?: string; ok?: string; err?: string; action?: string; user?: string; page?: string }>;
}) {
  const admin = await requireRole("ADMIN");
  const sp = await searchParams;
  const tab = sp.tab === "orgs" || sp.tab === "audit" ? sp.tab : "users";
  await audit(admin, "VIEW", "screen", "admin-" + tab);
  const { t, lang } = await getT();
  const tabs = ["users", "orgs", "audit"] as const;

  return (
    <div className="space-y-5">
      <h1 className="text-3xl font-bold text-brand-800">{t("admin.title")}</h1>
      <nav className="flex flex-wrap gap-2">
        {tabs.map((k) => (
          <Link key={k} href={"/admin?tab=" + k} aria-current={tab === k ? "page" : undefined}
            className={"rounded-md px-4 py-2 font-semibold border-2 " + (tab === k ? "bg-brand-700 text-white border-brand-700" : "bg-white text-brand-800 border-brand-600")}>
            {t("admin.tab." + k)}
          </Link>
        ))}
      </nav>
      {sp.ok && <p role="status" className="rounded-md bg-emerald-50 border-2 border-emerald-600 px-3 py-2 font-semibold">✔ {t("admin.ok")}</p>}
      {sp.err && <p role="alert" className="rounded-md bg-red-50 border-2 border-red-600 text-red-900 px-3 py-2 font-semibold">{t(sp.err.startsWith("aerr.") ? sp.err : "aerr.generic")}</p>}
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
          <label><span className="block font-semibold mb-1">{t("admin.password")}</span>
            <input name="password" type="password" required minLength={8} autoComplete="new-password" className={inp} /></label>
          <div className="flex items-end"><button type="submit" className={btn}>{t("admin.create")}</button></div>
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
              <div className="flex flex-wrap gap-2 sm:ml-auto w-full sm:w-auto">
                <form action={resetPassword} className="flex flex-wrap gap-2 w-full sm:w-auto">
                  <input type="hidden" name="userId" value={u.id} />
                  <input name="password" type="password" required minLength={8} placeholder={t("admin.newPassword")} aria-label={t("admin.newPassword")}
                    autoComplete="new-password" className="rounded-md border-2 border-slate-400 px-2 py-1 w-full sm:w-56" />
                  <button type="submit" className={btn2}>{t("admin.resetPw")}</button>
                </form>
                {u.id !== adminId && (
                  <form action={toggleActive}>
                    <input type="hidden" name="userId" value={u.id} />
                    <button type="submit" className={btn2}>{u.isActive ? t("admin.block") : t("admin.unblock")}</button>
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
          <div className="flex items-end"><button type="submit" className={btn}>{t("admin.create")}</button></div>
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
                <input name="nameRu" defaultValue={o.nameRu} required minLength={3} maxLength={120} aria-label={t("admin.nameRu")} className="rounded-md border-2 border-slate-300 px-2 py-1 flex-1 min-w-48" />
                <input name="nameKk" defaultValue={o.nameKk} required minLength={3} maxLength={120} aria-label={t("admin.nameKk")} className="rounded-md border-2 border-slate-300 px-2 py-1 flex-1 min-w-48" />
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
        <button type="submit" className={btn}>{t("admin.filter")}</button>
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
