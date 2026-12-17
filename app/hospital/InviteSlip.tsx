"use client";
import { useEffect, useRef, useState } from "react";
import type { Issued } from "@/lib/patientInvite";

type T = (k: string, v?: Record<string, string | number>) => string;

/** Листок для пациента: код показывается один раз, его можно распечатать. ФИО, ИИН и диагноза на листке нет. */
export function InviteSlip({ invite, t, lang }: { invite: Issued; t: T; lang: string }) {
  const box = useRef<HTMLDivElement>(null);
  const expires = new Intl.DateTimeFormat(lang === "kk" ? "kk-KZ" : "ru-RU", { timeZone: "Asia/Almaty", day: "2-digit", month: "2-digit", year: "numeric" }).format(new Date(invite.expires));
  const [site, setSite] = useState("");
  useEffect(() => setSite(window.location.origin), []);
  function print() {
    box.current?.classList.add("printing");
    window.print();
    box.current?.classList.remove("printing");
  }
  return (
    <div ref={box} className="print-slip rounded-2xl border-2 border-dashed border-brand-600 bg-white px-4 py-3.5 space-y-2" data-testid="invite-slip">
      <p className="font-bold text-lg text-brand-800">{t("inv.slipTitle")}</p>
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 items-baseline">
        <dt className="text-slate-700">{t("inv.site")}</dt><dd className="font-semibold break-all">{site}/login/first</dd>
        <dt className="text-slate-700">{t("field.code")}</dt><dd className="font-semibold">{invite.patientCode}</dd>
        <dt className="text-slate-700">{t("inv.code")}</dt><dd className="text-2xl font-bold tracking-[.18em] font-mono" data-testid="invite-code">{invite.code}</dd>
        <dt className="text-slate-700">{t("inv.until")}</dt><dd className="font-semibold">{expires}</dd>
      </dl>
      <p className="text-base text-slate-700">{t("inv.slipNote")}</p>
      <p className="no-print text-base font-semibold text-brand-800">{t("inv.once")}</p>
      <button type="button" onClick={print} className="no-print btn metal-silver !min-h-10 !px-4 !py-1.5">{t("inv.print")}</button>
    </div>
  );
}
