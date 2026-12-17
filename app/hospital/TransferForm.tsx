"use client";
import { useActionState } from "react";
import { transferPatient, type TransferState } from "./actions";
import { MetalButton } from "@/components/metal/Metal";
import { translate, type Dict } from "@/lib/translate";
import { InviteSlip } from "./InviteSlip";
import { InviteButton } from "./InviteButton";

type Props = { dict: Dict; lang: string; clinics: { id: string; name: string }[]; today: string; minDate: string };

const input = "field";

export function TransferForm({ dict, lang, clinics, today, minDate }: Props) {
  const t = (k: string, v?: Record<string, string | number>) => translate(dict, k, v);
  const [state, action, pending] = useActionState<TransferState, FormData>(transferPatient, {});
  const v = state.values ?? {};
  return (
    <div className="panel space-y-4">
      <h2 className="text-2xl font-bold text-brand-800">{t("hosp.title")}</h2>
      {state.ok && (
        <p role="status" className="rounded-2xl bg-emerald-50 border border-emerald-600 text-emerald-950 px-4 py-2.5 font-semibold">
          ✔ {t("hosp.ok", { code: state.ok })}
        </p>
      )}
      {state.ok && state.invite && <InviteSlip invite={state.invite} t={t} lang={lang} />}
      {state.ok && !state.invite && state.patientId && (
        <div className="rounded-2xl border border-amber-600 bg-amber-50 px-4 py-3 space-y-2" data-testid="invite-missing">
          <p className="font-semibold text-amber-950">{t("inv.notCreated")}</p>
          <InviteButton patientId={state.patientId} dict={dict} lang={lang} />
        </div>
      )}
      {state.error && (
        <p role="alert" className="rounded-2xl bg-red-50 border border-red-600 text-red-900 px-4 py-2.5 font-semibold">
          {t(state.error)}
        </p>
      )}
      {/* Форма отдельно от листка: внутри листка своя форма «Выдать новый код», а формы нельзя вкладывать */}
      <form action={action} className="space-y-4" key={state.ok ?? "form"}>
      <div className="grid gap-4 md:grid-cols-2">
        <label className="block">
          <span className="block font-semibold mb-1">{t("field.code")}</span>
          <input name="code" required maxLength={20} defaultValue={v.code} placeholder="P-0123" className={input} autoComplete="off" />
          <span className="block text-base text-slate-600 mt-1">{t("hosp.codeHint")}</span>
        </label>
        <label className="block">
          <span className="block font-semibold mb-1">{t("field.diagnosis")}</span>
          <select name="diagnosis" required defaultValue={v.diagnosis ?? ""} className={input}>
            <option value="">{t("hosp.choose")}</option>
            <option value="MI">{t("diag.MI")}</option>
            <option value="STROKE">{t("diag.STROKE")}</option>
            <option value="T2DM">{t("diag.T2DM")}</option>
          </select>
        </label>
        <label className="block">
          <span className="block font-semibold mb-1">{t("field.discharge")}</span>
          <input type="date" name="dischargeDate" required min={minDate} max={today} defaultValue={v.dischargeDate ?? today} className={input} />
        </label>
        <label className="block">
          <span className="block font-semibold mb-1">{t("field.clinic")}</span>
          <select name="clinicId" required defaultValue={v.clinicId ?? ""} className={input}>
            <option value="">{t("hosp.choose")}</option>
            {clinics.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </label>
      </div>
      <label className="block">
        <span className="block font-semibold mb-1">{t("field.recommendations")}</span>
        <textarea name="recommendations" required minLength={5} maxLength={2000} rows={4} defaultValue={v.recommendations} className={input} />
      </label>
      <label className="flex items-start gap-3 rounded-2xl border border-slate-400 bg-white/70 p-3.5">
        <input type="checkbox" name="doctorVerified" required defaultChecked={v.doctorVerified === "on"} className="mt-0.5 h-6 w-6 shrink-0 accent-brand-700" />
        <span className="font-semibold">{t("hosp.verified")}</span>
      </label>
      <MetalButton type="submit" size="lg" disabled={pending} className="w-full md:w-auto">{t("hosp.submit")}</MetalButton>
      </form>
    </div>
  );
}
