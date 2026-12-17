import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import Link from "next/link";
import { getT } from "@/lib/i18n";
import { MetalButton } from "@/components/metal/Metal";
import { CODE_TTL_MIN, MAX_ATTEMPTS, RESEND_SEC } from "@/lib/passwordReset";
import { ResetCard } from "../ResetCard";
import { ResendButton } from "./ResendButton";
import { resendCodeAction, verifyCodeAction } from "../actions";

export default async function CodePage({ searchParams }: { searchParams: Promise<{ error?: string; sent?: string }> }) {
  const jar = await cookies();
  const email = jar.get("k15_reset_email")?.value;
  if (!email) redirect("/login/forgot");
  const sentAt = Number(jar.get("k15_reset_sent")?.value) || 0;
  const wait = Math.max(0, Math.ceil((sentAt + RESEND_SEC * 1000 - Date.now()) / 1000));
  const { t } = await getT();
  const { error } = await searchParams;
  return (
    <ResetCard title={t("reset.title")} step={2} stepLabel={t("reset.step2")} back={t("reset.back")}>
      <p role="status" data-testid="reset-sent" className="rounded-2xl bg-white/10 px-4 py-3 text-base leading-snug">
        <b>{t("reset.sent")}</b><br />
        <span className="text-brand-100">{t("reset.sentTo", { email })} {t("reset.ttl", { n: CODE_TTL_MIN })}</span>
      </p>
      <form action={verifyCodeAction} className="space-y-4">
        <label className="block">
          <span className="block font-semibold mb-1.5">{t("reset.code")}</span>
          <input name="code" required inputMode="numeric" pattern="[0-9]{6}" minLength={6} maxLength={6} autoComplete="one-time-code" autoFocus
            className="field text-center !text-2xl tracking-[.5em] font-semibold" aria-describedby="code-message" />
        </label>
        <p id="code-message" role="alert" className="min-h-7 text-base leading-snug font-semibold text-red-300">
          {error === "code" ? t("reset.errCode", { n: MAX_ATTEMPTS }) : ""}
        </p>
        <MetalButton type="submit" tone="silver" size="lg" className="w-full">{t("reset.check")}</MetalButton>
      </form>
      <form action={resendCodeAction} className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <ResendButton wait={wait} label={t("reset.resend")} waitLabel={t("reset.resendIn")} />
        <Link href="/login/forgot" className="underline underline-offset-4 text-brand-100 hover:text-white">{t("reset.otherEmail")}</Link>
      </form>
    </ResetCard>
  );
}
