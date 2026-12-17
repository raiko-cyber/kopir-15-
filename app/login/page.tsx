import { redirect } from "next/navigation";
import { getT } from "@/lib/i18n";
import { getCurrentUser } from "@/lib/auth";
import { HOME } from "@/lib/permissions";
import { loginAction, demoLoginAction } from "./actions";

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const u = await getCurrentUser();
  if (u) redirect(HOME[u.role]);
  const { t } = await getT();
  const { error } = await searchParams;
  const demo = process.env.DEMO_LOGIN !== "false";
  const steps = [t("login.step1"), t("login.step2"), t("login.step3")];
  return (
    <div className="glass-scene rounded-3xl px-4 py-10 sm:px-8 sm:py-14">
      <div aria-hidden className="glass-blob w-80 h-80 bg-brand-600/50 -top-16 -left-16" />
      <div aria-hidden className="glass-blob w-96 h-96 bg-cyan-300/60 -bottom-24 -right-10" />
      <div aria-hidden className="glass-blob w-64 h-64 bg-white/80 top-1/3 left-1/2" />

      <div className="glass rounded-[2rem] p-3 sm:p-4 max-w-5xl mx-auto grid md:grid-cols-2 gap-3 sm:gap-4">
        <div className="rounded-[1.5rem] p-6 sm:p-8 space-y-4">
        <form action={loginAction} className="space-y-4">
          <h1 className="text-3xl font-bold text-brand-800">{t("login.title")}</h1>
          <p className="text-slate-700">{t("app.tagline")}</p>
          {error && (
            <p role="alert" className="rounded-xl bg-red-50/90 border-2 border-red-300 text-red-900 px-3 py-2 font-semibold">
              {error === "locked" ? t("login.locked") : t("login.error")}
            </p>
          )}
          <label className="block">
            <span className="block font-semibold mb-1 text-slate-800">{t("login.login")}</span>
            <input name="login" required autoComplete="username"
              className="glass-input w-full rounded-xl px-4 py-2.5 text-lg outline-none" />
          </label>
          <label className="block">
            <span className="block font-semibold mb-1 text-slate-800">{t("login.password")}</span>
            <input name="password" type="password" required autoComplete="current-password"
              className="glass-input w-full rounded-xl px-4 py-2.5 text-lg outline-none" />
          </label>
          <button type="submit"
            className="w-full rounded-xl bg-brand-800 hover:bg-brand-700 text-white font-bold py-3 text-lg shadow-lg shadow-brand-800/30 transition-colors">
            {t("login.submit")}
          </button>
        </form>
          {demo && (
            <form action={demoLoginAction} className="space-y-2" data-testid="demo-login">
              <div className="flex items-center gap-3 text-slate-600 text-base">
                <span className="h-px flex-1 bg-brand-800/20" />{t("login.demoTitle")}<span className="h-px flex-1 bg-brand-800/20" />
              </div>
              <div className="grid sm:grid-cols-2 gap-2">
                <button type="submit" name="demo" value="hospital"
                  className="glass-input rounded-xl px-3 py-2.5 font-semibold text-brand-800 hover:bg-white">
                  {t("login.demoHospital")}
                </button>
                <button type="submit" name="demo" value="clinic"
                  className="glass-input rounded-xl px-3 py-2.5 font-semibold text-brand-800 hover:bg-white">
                  {t("login.demoClinic")}
                </button>
              </div>
            </form>
          )}
          <p className="text-base text-slate-700">{t("login.forgot")}</p>
        </div>

        <aside className="glass-dark rounded-[1.5rem] p-6 sm:p-8 text-white flex flex-col">
          <div className="flex items-center gap-2 font-semibold">
            <span className="inline-flex w-9 h-9 items-center justify-center rounded-full bg-white/20 border border-white/40 text-sm">15</span>
            {t("app.name")}
          </div>
          <div className="mt-auto pt-10">
            <h2 className="text-3xl font-bold leading-tight">{t("login.welcome")}</h2>
            <p className="mt-2 text-white/85">{t("login.welcomeText")}</p>
            <ol className="mt-6 grid grid-cols-1 sm:grid-cols-3 gap-3">
              {steps.map((s, i) => (
                <li key={i}
                  className={"glass-lift rounded-2xl p-3 border " +
                    (i === 0 ? "bg-white text-brand-800 border-white" : "bg-white/10 border-white/35 text-white")}>
                  <span className={"inline-flex w-7 h-7 items-center justify-center rounded-full text-sm font-bold " +
                    (i === 0 ? "bg-brand-800 text-white" : "bg-white/20")}>{i + 1}</span>
                  <p className="mt-2 text-base font-semibold leading-snug">{s}</p>
                </li>
              ))}
            </ol>
          </div>
        </aside>
      </div>
    </div>
  );
}
