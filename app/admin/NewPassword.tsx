"use client";
import { useEffect, useRef, useState } from "react";
import { ElasticPassword } from "@/components/ElasticPassword";
import { SAG, passwordLevel, type PasswordLevel } from "@/lib/passwordStrength";
import type { ElasticLine } from "@/lib/elastic";

type T = Record<PasswordLevel | "show" | "hide", string>;

/** Новый пароль: линия провисает под слабым и выпрямляется под надёжным. Самые простые пароли выкидывает. */
export function NewPassword({ t, id, label, full, dark }: { t: T; id?: string; label?: string; full?: boolean; dark?: boolean }) {
  const box = useRef<HTMLDivElement>(null), line = useRef<ElasticLine | null>(null);
  const [level, setLevel] = useState<PasswordLevel | null>(null);

  useEffect(() => {
    const form = box.current?.closest("form");
    if (!form) return;
    const onSubmit = (e: SubmitEvent) => {
      const input = box.current!.querySelector("input")!;
      if (passwordLevel(input.value) !== "common") return;
      e.preventDefault(); e.stopPropagation();
      line.current?.pull();
      setTimeout(() => { line.current?.fling(); input.focus(); }, 280);
    };
    const onReset = () => { setLevel(null); line.current?.load(0); };
    form.addEventListener("submit", onSubmit, true);
    form.addEventListener("reset", onReset);
    return () => { form.removeEventListener("submit", onSubmit, true); form.removeEventListener("reset", onReset); };
  }, []);

  const bad = level === "short" || level === "common" || level === "weak";
  return (
    <div ref={box}>
      <ElasticPassword id={id} name="password" required minLength={8} maxLength={128} autoComplete="new-password" aria-label={label} placeholder={label}
        lineRef={line} dark={dark} show={full ? t.show : undefined} hide={t.hide} className={full ? "" : "!py-1.5 !text-base"}
        state={!level ? "idle" : bad ? "bad" : "ok"}
        onValue={(v, l) => { const x = v ? passwordLevel(v) : null; setLevel(x); l.load(x ? SAG[x] : 0); }} />
      <p aria-live="polite" className={"text-base leading-snug pt-2 " + (full ? "min-h-8 " : "empty:hidden ") + (dark ? (bad ? "text-red-300 font-semibold" : "text-emerald-300 font-semibold") : bad ? "text-red-800" : "text-emerald-800")}>{level && t[level]}</p>
    </div>
  );
}
