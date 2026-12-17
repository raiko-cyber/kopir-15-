"use client";
import { useImperativeHandle, useLayoutEffect, useRef, useState, type InputHTMLAttributes, type Ref } from "react";
import { ElasticLine } from "@/lib/elastic";

type Props = Omit<InputHTMLAttributes<HTMLInputElement>, "type"> & {
  /** Цвет линии */
  state?: "idle" | "bad" | "ok";
  dark?: boolean;
  show?: string; hide?: string;
  lineRef?: Ref<ElasticLine>;
  onValue?: (v: string, line: ElasticLine) => void;
};

const COLORS = {
  dark: { idle: "text-[#a9d2dc]", bad: "text-red-400", ok: "text-emerald-400" },
  light: { idle: "text-brand-600", bad: "text-red-600", ok: "text-emerald-600" },
};

/** Поле пароля с упругой линией и кнопкой «показать» */
export function ElasticPassword({ state = "idle", dark, show, hide, lineRef, onValue, className = "", ...rest }: Props) {
  const host = useRef<HTMLDivElement>(null), input = useRef<HTMLInputElement>(null), path = useRef<SVGPathElement>(null), ends = useRef<SVGPathElement>(null);
  const line = useRef<ElasticLine | null>(null);
  const [open, setOpen] = useState(false);

  useLayoutEffect(() => {
    const l = new ElasticLine(host.current!, input.current!, path.current!, ends.current!);
    line.current = l;
    return () => { l.destroy(); line.current = null; };
  }, []);
  useImperativeHandle(lineRef, () => line.current!, []);

  return (
    <div ref={host} className={"elastic " + (dark ? "text-white" : "text-slate-900")}>
      <input {...rest} ref={input} type={open ? "text" : "password"} className={"field " + (show ? "pr-12 " : "") + className}
        onInput={(e) => { line.current?.pluck(); if (line.current) onValue?.(e.currentTarget.value, line.current); }} />
      <svg className={"elastic-line " + COLORS[dark ? "dark" : "light"][state]} aria-hidden><path ref={ends} className="ends" /><path ref={path} /></svg>
      {show && (
        <button type="button" className="elastic-eye hover:bg-white/10" aria-label={open ? hide : show} aria-pressed={open}
          onClick={() => { setOpen(!open); input.current?.focus(); }}>
          <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z" /><circle cx="12" cy="12" r="2.8" />
            {!open && <path d="M4 20 20 4" />}
          </svg>
        </button>
      )}
    </div>
  );
}
