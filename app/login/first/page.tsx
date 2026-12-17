import { redirect } from "next/navigation";
import { getT } from "@/lib/i18n";
import { getCurrentUser } from "@/lib/auth";
import { HOME } from "@/lib/permissions";
import { MetalButton } from "@/components/metal/Metal";
import { ResetCard } from "../forgot/ResetCard";
import { firstCodeAction } from "./actions";

export default async function FirstLoginPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const u = await getCurrentUser();
  if (u) redirect(HOME[u.role]);
  const { t } = await getT();
  const { error } = await searchParams;
  const message = error === "code" ? t("first.errCode") : error === "expired" ? t("first.errExpired") : "";
  return (
    <ResetCard title={t("first.title")} step={1} total={2} stepLabel={t("first.step1")} back={t("reset.back")}>
      <form action={firstCodeAction} className="space-y-4">
        <p className="text-base leading-snug text-brand-100">{t("first.intro")}</p>
        <label className="block">
          <span className="block font-semibold mb-1.5">{t("field.code")}</span>
          <input name="patientCode" required maxLength={20} placeholder="P-0123" autoComplete="username" autoCapitalize="characters" spellCheck={false} autoFocus className="field" />
        </label>
        <label className="block">
          <span className="block font-semibold mb-1.5">{t("first.invite")}</span>
          <input name="invite" required maxLength={12} placeholder="XXXX-XXXX" autoComplete="one-time-code" autoCapitalize="characters" spellCheck={false}
            className="field font-mono tracking-[.18em] uppercase" aria-describedby="first-message" />
        </label>
        <p id="first-message" role="alert" className="min-h-7 text-base leading-snug font-semibold text-red-300">{message}</p>
        <MetalButton type="submit" tone="silver" size="lg" className="w-full">{t("first.next")}</MetalButton>
        <p className="text-base leading-snug text-brand-100">{t("first.noPersonal")}</p>
      </form>
    </ResetCard>
  );
}
