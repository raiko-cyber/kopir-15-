import Link from "next/link";
import { MetalSkin } from "@/components/metal/Metal";
import { getT } from "@/lib/i18n";
import { getCurrentUser } from "@/lib/auth";
import { HOME } from "@/lib/permissions";

export default async function NotFound() {
  const [{ t }, u] = await Promise.all([getT(), getCurrentUser()]);
  return (
    <div className="max-w-lg mx-auto mt-6 panel !p-7 space-y-4" data-testid="not-found">
      <p className="text-6xl font-bold text-brand-700 tracking-tight">404</p>
      <h1 className="text-3xl font-bold text-brand-800">{t("nf.title")}</h1>
      <p>{t("nf.text")}</p>
      <Link href={u ? HOME[u.role] : "/login"} className="metal metal-teal btn">
        <MetalSkin tone="teal" /><span>{u ? t("forbidden.back") : t("nf.toLogin")}</span>
      </Link>
    </div>
  );
}
