"use client";
import { useActionState } from "react";
import { transferPatient, type TransferState } from "./actions";
import { translate, type Dict } from "@/lib/translate";

type Props = { dict: Dict; clinics: { id: string; name: string }[]; today: string; minDate: string };

const input = "w-full rounded-md border-2 border-slate-400 bg-white px-3 py-2 text-lg";

export function TransferForm({ dict, clinics, today, minDate }: Props) {
  const t = (k: string, v?: Record<string, string | number>) => translate(dict, k, v);
  const [state, action, pending] = useActionState<TransferState, FormData>(transferPatient, {});
  const v = state.values ?? {};
  return (
    <form action={action} className="bg-white rounded-xl border border-slate-200 shadow-sm p-5 space-y-4" key={state.ok ?? "form"}>
      <h2 className="text-2xl font-bold text-brand-800">{t("hosp.title")}</h2>
      {state.ok && (
        <p role="status" className="rounded-md bg-emerald-50 border-2 border-emerald-600 text-emerald-950 px-3 py-2 font-semibold">
          ✔ {t("hosp.ok", { code: state.ok })}
        </p>
      )}
      {state.error && (
        <p role="alert" className="rounded-md bg-red-50 border-2 border-red-600 text-red-900 px-3 py-2 font-semibold">
          {t(state.error)}
        </p>
      )}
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
      <label className="flex items-start gap-3 rounded-md border-2 border-slate-300 p-3">
        <input type="checkbox" name="doctorVerified" required defaultChecked={v.doctorVerified === "on"} className="mt-1 h-6 w-6 accent-brand-700" />
        <span className="font-semibold">{t("hosp.verified")}</span>
      </label>
      <button type="submit" disabled={pending}
        className="w-full md:w-auto rounded-md bg-brand-700 hover:bg-brand-800 disabled:opacity-60 text-white font-bold px-6 py-3 text-lg">
        {t("hosp.submit")}
      </button>
    </form>
  );
}
