"use client";
// Страница ошибки. Это клиентский компонент, поэтому язык берём из cookie в браузере.
import { useEffect, useState } from "react";
import ru from "@/messages/ru.json";
import kk from "@/messages/kk.json";

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const [d, setD] = useState<Record<string, string>>(ru);
  useEffect(() => {
    if (/(?:^|;\s*)lang=kk/.test(document.cookie)) setD(kk);
    console.error(error);
  }, [error]);
  return (
    <div className="max-w-lg mx-auto mt-6 panel !p-7 space-y-4" role="alert" data-testid="error-page">
      <h1 className="text-3xl font-bold text-brand-800">{d["errp.title"]}</h1>
      <p>{d["errp.text"]}</p>
      {error.digest && <p className="text-base text-slate-600">{d["errp.code"]}: {error.digest}</p>}
      <div className="flex flex-wrap gap-3">
        <button type="button" onClick={reset} className="btn metal-silver">{d["errp.retry"]}</button>
        <a href="/" className="btn text-brand-800 bg-white/60 hover:bg-white">{d["errp.home"]}</a>
      </div>
    </div>
  );
}
