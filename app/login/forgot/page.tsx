import { redirect } from "next/navigation";
import { getT } from "@/lib/i18n";
import { getCurrentUser } from "@/lib/auth";
import { HOME } from "@/lib/permissions";
import { MetalButton } from "@/components/metal/Metal";
import { ResetCard } from "./ResetCard";
import { requestCodeAction } from "./actions";

export default async function ForgotPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const u = await getCurrentUser();
  if (u) redirect(HOME[u.role]);
  const { t } = await getT();
  const { error } = await searchParams;
  const message = error === "email" ? t("reset.errEmail") : error === "expired" ? t("reset.errExpired") : "";
  return (
    <ResetCard title={t("reset.title")} step={1} stepLabel={t("reset.step1")} back={t("reset.back")}>
      <form action={requestCodeAction} className="space-y-4">
        <p className="text-base leading-snug text-brand-100">{t("reset.intro")}</p>
        <label className="block">
          <span className="block font-semibold mb-1.5">{t("reset.email")}</span>
          <input name="email" type="email" required maxLength={254} autoComplete="email" autoCapitalize="none" spellCheck={false} autoFocus
            className="field" aria-describedby="reset-message" />
        </label>
        <p id="reset-message" role="alert" className="min-h-7 text-base leading-snug font-semibold text-red-300">{message}</p>
        <MetalButton type="submit" tone="silver" size="lg" className="w-full">{t("reset.send")}</MetalButton>
        <p className="text-base leading-snug text-brand-100">{t("reset.sharedNote")}</p>
      </form>
    </ResetCard>
  );
}
