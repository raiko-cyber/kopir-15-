import Link from "next/link";
import { logout } from "@/app/actions";
import { LangSwitch } from "./LangSwitch";
import { MetalButton, MetalSkin } from "./metal/Metal";
import { HOME } from "@/lib/permissions";
import { getT, orgName } from "@/lib/i18n";
import type { CurrentUser } from "@/lib/auth";

export async function Header({ user }: { user: CurrentUser | null }) {
  const { t, lang } = await getT();
  return (
    <header className="sm:sticky sm:top-3 z-30 w-full max-w-6xl mx-auto px-4 pt-3 sm:pt-0 sm:mt-3">
      <div className="metal metal-deep rounded-[1.75rem] px-5 py-3.5 flex flex-wrap items-center gap-x-4 gap-y-2 justify-between" style={{ "--bevel": 18 } as React.CSSProperties}>
        <MetalSkin tone="deep" />
        <Link href={user ? HOME[user.role] : "/login"} className="text-2xl font-bold tracking-tight leading-none rounded-lg">
          {t("app.name")}
          {!user && <span className="block mt-1 text-base font-medium tracking-normal leading-none text-brand-100">{t("app.localName")}</span>}
        </Link>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          {user && (
            <div className="text-base leading-snug">
              <span className="font-semibold">{t("role." + user.role)}</span>
              <span className="text-brand-100">
                {user.organization && <>, {orgName(user.organization, lang)}</>} ({user.login})
              </span>
            </div>
          )}
          <LangSwitch lang={lang} label={t("lang.label")} />
          {user && (
            <form action={logout}>
              <MetalButton tone="silver" className="!min-h-9 !px-4 !py-1">{t("nav.logout")}</MetalButton>
            </form>
          )}
        </div>
      </div>
    </header>
  );
}
