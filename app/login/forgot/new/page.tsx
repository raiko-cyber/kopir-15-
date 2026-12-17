import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getT } from "@/lib/i18n";
import { MetalButton } from "@/components/metal/Metal";
import { NewPassword } from "@/app/admin/NewPassword";
import { resetTokenValid } from "@/lib/passwordReset";
import { ResetCard } from "../ResetCard";
import { setPasswordAction } from "../actions";

export default async function NewPasswordPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  if (!(await resetTokenValid((await cookies()).get("k15_reset_token")?.value))) redirect("/login/forgot?error=expired");
  const { t } = await getT();
  const { error } = await searchParams;
  const pw = { short: t("pw.short"), common: t("pw.common"), weak: t("pw.weak"), ok: t("pw.ok"), strong: t("pw.strong"), show: t("login.show"), hide: t("login.hide") };
  return (
    <ResetCard title={t("reset.title")} step={3} stepLabel={t("reset.step3")} back={t("reset.back")}>
      <form action={setPasswordAction} className="space-y-4">
        <div>
          <label htmlFor="new-password" className="block font-semibold mb-1.5">{t("reset.newPassword")}</label>
          <NewPassword id="new-password" t={pw} full dark />
        </div>
        {error === "weak" && <p role="alert" className="text-base leading-snug font-semibold text-red-300">{t("reset.errWeak")}</p>}
        <p className="text-base leading-snug text-brand-100">{t("reset.sessionsNote")}</p>
        <MetalButton type="submit" tone="silver" size="lg" className="w-full">{t("reset.save")}</MetalButton>
      </form>
    </ResetCard>
  );
}
