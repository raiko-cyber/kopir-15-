import Link from "next/link";
import { MetalSkin } from "@/components/metal/Metal";
import { getT } from "@/lib/i18n";
import { getCurrentUser } from "@/lib/auth";
import { HOME } from "@/lib/permissions";

export default async function Forbidden() {
  const { t } = await getT();
  const u = await getCurrentUser();
  return (
    <div className="max-w-lg mx-auto mt-6 panel !p-7 space-y-4">
      <h1 className="text-3xl font-bold text-red-900">⛔ {t("forbidden.title")}</h1>
      <p>{t("forbidden.text")}</p>
      <Link href={u ? HOME[u.role] : "/login"} className="metal metal-teal btn">
        <MetalSkin tone="teal" /><span>{t("forbidden.back")}</span>
      </Link>
    </div>
  );
}
