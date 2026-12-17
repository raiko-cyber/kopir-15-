import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getT } from "@/lib/i18n";
import { MetalButton } from "@/components/metal/Metal";
import { NewPassword } from "@/app/admin/NewPassword";
import { inviteTokenValid } from "@/lib/patientInvite";
import { ResetCard } from "../../forgot/ResetCard";
import { firstPasswordAction } from "../actions";

export default async function FirstPasswordPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const code = await inviteTokenValid((await cookies()).get("k15_first_token")?.value);
  if (!code) redirect("/login/first?error=expired");
  const { t } = await getT();
  const { error } = await searchParams;
  const pw = { short: t("pw.short"), common: t("pw.common"), weak: t("pw.weak"), ok: t("pw.ok"), strong: t("pw.strong"), show: t("login.show"), hide: t("login.hide") };
  return (
    <ResetCard title={t("first.title")} step={2} total={2} stepLabel={t("first.step2")} back={t("reset.back")}>
      <form action={firstPasswordAction} className="space-y-4">
        <p className="text-base leading-snug text-brand-100">{t("first.loginIs", { code })}</p>
        <div>
          <label htmlFor="new-password" className="block font-semibold mb-1.5">{t("reset.newPassword")}</label>
          <NewPassword id="new-password" t={pw} full dark />
        </div>
        <label className="block">
          <span className="block font-semibold mb-1.5">{t("first.email")}</span>
          <input name="email" type="email" maxLength={254} autoComplete="email" autoCapitalize="none" spellCheck={false} className="field" />
          <span className="block text-base leading-snug text-brand-100 mt-1">{t("first.emailHint")}</span>
        </label>
        {error && <p role="alert" className="text-base leading-snug font-semibold text-red-300">{t(error === "email" ? "first.errEmail" : "reset.errWeak")}</p>}
        <MetalButton type="submit" tone="silver" size="lg" className="w-full">{t("first.create")}</MetalButton>
      </form>
    </ResetCard>
  );
}
