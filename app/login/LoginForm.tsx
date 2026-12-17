"use client";
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { ElasticPassword } from "@/components/ElasticPassword";
import { MetalButton, MetalSkin } from "@/components/metal/Metal";
import type { ElasticLine } from "@/lib/elastic";
import { loginAction } from "./actions";

type T = Record<"title" | "tagline" | "login" | "password" | "submit" | "busy" | "show" | "hide" | "error" | "locked" | "net", string>;
type Phase = "idle" | "busy" | "open";

export function LoginForm({ t, initialError, children }: { t: T; initialError?: string; children?: ReactNode }) {
  const card = useRef<HTMLDivElement>(null), line = useRef<ElasticLine | null>(null);
  const [phase, setPhase] = useState<Phase>("idle");
  const [error, setError] = useState(initialError ?? "");

  // Вернулись кнопкой «назад» на застывшую анимацию — открываем форму заново
  useEffect(() => {
    const back = (e: PageTransitionEvent) => { if (e.persisted) location.reload(); };
    addEventListener("pageshow", back);
    return () => removeEventListener("pageshow", back);
  }, []);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (phase !== "idle") return;
    const form = e.currentTarget, body = new FormData(form), started = performance.now();
    setPhase("busy"); setError("");
    line.current?.pull();
    let r: { ok: boolean; to?: string; reason?: string };
    try {
      const res = await fetch("/login/enter", { method: "POST", body });
      r = res.ok ? await res.json() : { ok: false, reason: "net" };
    } catch { r = { ok: false, reason: "net" }; }
    // Даём линии натянуться, даже если сервер ответил мгновенно
    await new Promise((f) => setTimeout(f, Math.max(0, 430 - (performance.now() - started))));

    if (r.ok && r.to) {
      const to = r.to;
      setPhase("open");
      if (line.current && card.current) line.current.win(card.current, () => location.assign(to)); else location.assign(to);
      return;
    }
    const reason = r.reason ?? "net";
    if (reason === "1") line.current?.fling(); else line.current?.release();
    setError(reason);
    setPhase("idle");
    if (reason !== "net") history.replaceState(null, "", "/login?error=" + reason);
    form.querySelector<HTMLInputElement>("input[name=password]")?.focus({ preventScroll: true });
  }

  const message = !error ? "" : error === "locked" ? t.locked : error === "net" ? t.net : t.error;
  return (
    <div ref={card} data-phase={phase} className="metal metal-deep login-card w-full max-w-[29rem] mx-auto p-6 sm:p-8">
      <MetalSkin tone="deep" />
      <div className="login-body space-y-5" inert={phase === "open"}>
        <form action={loginAction} onSubmit={submit} className="space-y-4" aria-busy={phase === "busy"}>
          <div className="flex items-center gap-4">
            <span className="metal metal-silver shrink-0 grid place-items-center w-14 h-14 rounded-2xl text-xl font-bold" aria-hidden>
              <MetalSkin tone="silver" /><span>15</span>
            </span>
            <div>
              <h1 className="text-2xl font-bold">{t.title}</h1>
              <p className="text-base leading-snug text-brand-100">{t.tagline}</p>
            </div>
          </div>
          <label className="block">
            <span className="block font-semibold mb-1.5">{t.login}</span>
            <input name="login" required maxLength={64} autoComplete="username" autoCapitalize="none" spellCheck={false} className="field" />
          </label>
          <div>
            <label htmlFor="password" className="block font-semibold mb-1.5">{t.password}</label>
            <ElasticPassword id="password" name="password" required maxLength={128} autoComplete="current-password" dark show={t.show} hide={t.hide} lineRef={line}
              state={phase === "open" ? "ok" : message && phase === "idle" ? "bad" : "idle"} aria-describedby="login-message"
              onValue={() => { if (error) setError(""); }} />
            <p id="login-message" role="alert" className="min-h-7 pt-2 text-base leading-snug font-semibold text-red-300">{message}</p>
          </div>
          <MetalButton type="submit" tone="silver" size="lg" className="w-full" disabled={phase === "busy"}>
            {phase === "busy" ? t.busy : t.submit}
          </MetalButton>
        </form>
        {children}
      </div>
    </div>
  );
}
