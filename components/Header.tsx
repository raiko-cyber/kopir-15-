import Link from "next/link";
import { logout } from "@/app/actions";
import { LangSwitch } from "./LangSwitch";
import { HOME } from "@/lib/permissions";
import { getT, orgName } from "@/lib/i18n";
import type { CurrentUser } from "@/lib/auth";

export async function Header({ user }: { user: CurrentUser | null }) {
  const { t, lang } = await getT();
  return (
    <header className="bg-white border-b border-slate-200">
      <div className="max-w-6xl mx-auto px-4 py-3 flex flex-wrap items-center gap-3 justify-between">
        <Link href={user ? HOME[user.role] : "/login"} className="text-2xl font-bold text-brand-800">
          {t("app.name")}
        </Link>
        <div className="flex flex-wrap items-center gap-3">
          {user && (
            <div className="text-base text-slate-700">
              <span className="font-semibold">{t("role." + user.role)}</span>
              {user.organization && <> · {orgName(user.organization, lang)}</>}
              <span className="text-slate-500"> · {user.login}</span>
            </div>
          )}
          <LangSwitch lang={lang} label={t("lang.label")} />
          {user && (
            <form action={logout}>
              <button className="px-3 py-1 rounded-md border-2 border-slate-400 bg-white hover:bg-slate-100 font-semibold">
                {t("nav.logout")}
              </button>
            </form>
          )}
        </div>
      </div>
    </header>
  );
}
