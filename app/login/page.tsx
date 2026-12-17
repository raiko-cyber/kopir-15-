import Link from "next/link";
import { redirect } from "next/navigation";
import { getT } from "@/lib/i18n";
import { getCurrentUser } from "@/lib/auth";
import { HOME } from "@/lib/permissions";
import { MetalButton, MetalSkin } from "@/components/metal/Metal";
import { demoLoginAction } from "./actions";
import { LoginForm } from "./LoginForm";

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ error?: string; reset?: string }> }) {
  const u = await getCurrentUser();
  if (u) redirect(HOME[u.role]);
  const { t, lang } = await getT();
  const { error, reset } = await searchParams;
  const demo = process.env.DEMO_LOGIN !== "false";
  const steps = [t("login.step1"), t("login.step2"), t("login.step3")];
  return (
    <>
      <div className="scene scene-deep" aria-hidden />
      <div className="grid gap-10 lg:grid-cols-[1fr_29rem] lg:gap-14 items-center py-2 lg:py-8">
        <div className="min-w-0">
          <LoginForm
            key={lang}
            initialError={error === "locked" ? "locked" : error ? "1" : undefined}
            t={{
              title: t("login.title"), tagline: t("app.tagline"), login: t("login.login"), password: t("login.password"),
              submit: t("login.submit"), busy: t("login.busy"), show: t("login.show"), hide: t("login.hide"),
              error: t("login.error"), locked: t("login.locked"), net: t("login.net"),
            }}
          >
            {reset === "1" && (
              <p role="status" className="rounded-2xl bg-emerald-400/15 border border-emerald-300/50 px-4 py-2.5 font-semibold text-emerald-100">✔ {t("reset.done")}</p>
            )}
            {demo && (
              <form action={demoLoginAction} className="space-y-3" data-testid="demo-login">
                <div className="flex items-center gap-3 text-brand-100 text-base">
                  <span className="h-px flex-1 bg-white/20" />{t("login.demoTitle")}<span className="h-px flex-1 bg-white/20" />
                </div>
                <div className="grid sm:grid-cols-2 gap-2.5">
                  <MetalButton type="submit" name="demo" value="hospital" tone="teal" className="!px-3">{t("login.demoHospital")}</MetalButton>
                  <MetalButton type="submit" name="demo" value="clinic" tone="teal" className="!px-3">{t("login.demoClinic")}</MetalButton>
                </div>
              </form>
            )}
            <p className="text-base leading-snug flex flex-wrap gap-x-5 gap-y-2">
              <Link href="/login/forgot" className="font-semibold underline underline-offset-4 text-white hover:text-brand-100">{t("login.forgot")}</Link>
              <Link href="/login/first" className="font-semibold underline underline-offset-4 text-white hover:text-brand-100">{t("login.firstTime")}</Link>
            </p>
          </LoginForm>
        </div>

        <section className="text-white lg:order-first max-w-xl">
          <h2 className="text-4xl sm:text-[3.1rem] font-bold !leading-[1.04] !tracking-[-.035em]">{t("login.welcome")}</h2>
          <p className="mt-4 text-lg text-brand-100 max-w-md">{t("login.welcomeText")}</p>
          <ol className="mt-8">
            {steps.map((s, i) => (
              <li key={i} className="relative flex items-center gap-4 pb-6 last:pb-0">
                {i < steps.length - 1 && <span aria-hidden className="absolute left-[1.3rem] top-10 bottom-0 w-0.5 -translate-x-1/2 bg-white/30" />}
                <span className="metal metal-silver shrink-0 grid place-items-center w-[2.6rem] h-[2.6rem] rounded-full font-bold">
                  <MetalSkin tone="silver" /><span>{i + 1}</span>
                </span>
                <span className="text-lg font-semibold leading-snug">{s}</span>
              </li>
            ))}
          </ol>
        </section>
      </div>
    </>
  );
}
