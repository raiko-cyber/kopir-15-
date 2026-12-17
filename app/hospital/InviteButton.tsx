"use client";
import { useActionState } from "react";
import { newInvite, type InviteState } from "./actions";
import { InviteSlip } from "./InviteSlip";
import { translate, type Dict } from "@/lib/translate";

export function InviteButton({ patientId, dict, lang }: { patientId: string; dict: Dict; lang: string }) {
  const t = (k: string, v?: Record<string, string | number>) => translate(dict, k, v);
  const [state, action, pending] = useActionState<InviteState, FormData>(newInvite, {});
  return (
    <div className="w-full space-y-2">
      <form action={action}>
        <input type="hidden" name="patientId" value={patientId} />
        <button type="submit" disabled={pending} data-action="new-invite" className="btn metal-silver !min-h-10 !px-4 !py-1.5">{t("inv.new")}</button>
      </form>
      {state.error && <p role="alert" className="text-red-900 font-semibold">{t(state.error)}</p>}
      {state.invite && <InviteSlip invite={state.invite} t={t} lang={lang} />}
    </div>
  );
}
