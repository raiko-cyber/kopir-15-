"use client";
import { useEffect, useRef, useState } from "react";
import type { Issued } from "@/lib/patientInvite";
import { qrPath } from "@/lib/qr";

type T = (k: string, v?: Record<string, string | number>) => string;

/** Листок для пациента: код показывается один раз, его можно распечатать. ФИО, ИИН и диагноза на листке нет. */
export function InviteSlip({ invite, t, lang }: { invite: Issued; t: T; lang: string }) {
  const box = useRef<HTMLDivElement>(null);
  const expires = new Intl.DateTimeFormat(lang === "kk" ? "kk-KZ" : "ru-RU", { timeZone: "Asia/Almaty", day: "2-digit", month: "2-digit", year: "numeric" }).format(new Date(invite.expires));
  const [site, setSite] = useState("");
  useEffect(() => setSite(window.location.origin), []);
  // В QR только адрес страницы первого входа. Кода входа в нём нет.
  const url = site ? site + "/login/first" : "";
  const qr = url ? qrPath(url) : null;
  // Печатаем копию листка, остальную страницу прячем (см. @media print). На телефоне window.print() не ждёт
  // окончания печати, поэтому копию убираем по событию afterprint, а не сразу.
  const copy = useRef<HTMLElement | null>(null);
  const clear = () => { copy.current?.remove(); copy.current = null; };
  useEffect(() => { addEventListener("afterprint", clear); return () => { removeEventListener("afterprint", clear); clear(); }; }, []);
  function print() {
    clear();
    const c = box.current!.cloneNode(true) as HTMLElement;
    c.classList.add("print-copy");
    c.setAttribute("aria-hidden", "true");
    c.removeAttribute("data-testid");
    document.body.append(c);
    copy.current = c;
    window.print();
  }
  return (
    <div ref={box} className="print-slip rounded-2xl border-2 border-dashed border-brand-600 bg-white px-5 py-4 space-y-3 text-xl leading-snug" data-testid="invite-slip">
      <p className="font-bold text-2xl text-brand-800">{t("inv.slipTitle")}</p>
      <div className="slip-body flex flex-wrap items-start gap-x-5 gap-y-3">
      <dl className="grid sm:grid-cols-[auto_1fr] gap-x-4 sm:gap-y-2 items-baseline flex-1 min-w-0 sm:min-w-[15rem]">
        <dt className="text-slate-700">{t("inv.site")}</dt><dd className="font-semibold break-all">{site}/login/first</dd>
        <dt className="text-slate-700">{t("field.code")}</dt><dd className="text-2xl font-bold">{invite.patientCode}</dd>
        <dt className="text-slate-700">{t("inv.code")}</dt><dd className="text-3xl sm:text-4xl font-bold tracking-[.15em] font-mono whitespace-nowrap" data-testid="invite-code">{invite.code}</dd>
        <dt className="text-slate-700">{t("inv.until")}</dt><dd className="font-semibold">{expires}</dd>
      </dl>
      {qr && (
        <figure className="text-center" data-testid="invite-qr" data-url={url}>
          <svg viewBox={"0 0 " + qr.n + " " + qr.n} width="168" height="168" role="img" aria-label={t("inv.qrAlt")} shapeRendering="crispEdges">
            <rect width={qr.n} height={qr.n} fill="#fff" />
            <path d={qr.d} fill="#000" />
          </svg>
          <figcaption className="text-base text-slate-700 max-w-[168px]">{t("inv.qrNote")}</figcaption>
        </figure>
      )}
      </div>
      <p className="text-slate-800">{t("inv.slipNote")}</p>
      <p className="no-print text-lg font-semibold text-brand-800">{t("inv.once")}</p>
      <button type="button" onClick={print} className="no-print btn metal-silver !min-h-10 !px-4 !py-1.5">{t("inv.print")}</button>
    </div>
  );
}
