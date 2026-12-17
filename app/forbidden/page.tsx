import Link from "next/link";
import { getT } from "@/lib/i18n";
import { getCurrentUser } from "@/lib/auth";
import { HOME } from "@/lib/permissions";

export default async function Forbidden() {
  const { t } = await getT();
  const u = await getCurrentUser();
  return (
    <div className="max-w-lg mx-auto mt-6 bg-white rounded-xl border-2 border-red-300 p-6 space-y-3">
      <h1 className="text-3xl font-bold text-red-900">⛔ {t("forbidden.title")}</h1>
      <p>{t("forbidden.text")}</p>
      <Link href={u ? HOME[u.role] : "/login"} className="inline-block rounded-md bg-brand-700 text-white font-bold px-4 py-2">
        {t("forbidden.back")}
      </Link>
    </div>
  );
}
