"use client";
// Сбой до отрисовки страницы (например, недоступна база): обычная страница ошибки тут не сработает,
// поэтому разметка и стили свои, без базы и без общих файлов.
import { useEffect, useState } from "react";
import ru from "@/messages/ru.json";
import kk from "@/messages/kk.json";

const btn = { display: "inline-block", padding: ".65rem 1.4rem", borderRadius: 999, border: 0, font: "inherit", fontWeight: 650, cursor: "pointer", textDecoration: "none" } as const;

export default function GlobalError({ error }: { error: Error & { digest?: string } }) {
  const [kz, setKz] = useState(false);
  useEffect(() => { setKz(/(?:^|;\s*)lang=kk/.test(document.cookie)); console.error(error); }, [error]);
  const d: Record<string, string> = kz ? kk : ru;
  return (
    <html lang={kz ? "kk" : "ru"}>
      <head><title>Bridge 15</title><meta name="viewport" content="width=device-width, initial-scale=1" /></head>
      <body style={{ margin: 0, minHeight: "100vh", display: "grid", placeItems: "center", padding: "1rem", boxSizing: "border-box", font: "18px/1.5 system-ui, 'Segoe UI', Roboto, Arial, sans-serif", color: "#fff", background: "#134653 url(/scene-deep.webp) center / cover" }}>
        <main role="alert" data-testid="global-error" style={{ maxWidth: "30rem", background: "rgba(7,34,41,.82)", borderRadius: "1.75rem", padding: "2rem" }}>
          <p style={{ margin: 0, fontWeight: 700 }}>{d["app.name"]}</p>
          <h1 style={{ margin: ".4rem 0 .6rem", fontSize: "1.8rem", lineHeight: 1.15 }}>{d["errp.title"]}</h1>
          <p style={{ margin: "0 0 1.2rem" }}>{d["errp.text"]}</p>
          <button type="button" onClick={() => location.reload()} style={{ ...btn, background: "#eef6f8", color: "#134653" }}>{d["errp.retry"]}</button>
          {error.digest && <p style={{ margin: "1.2rem 0 0", color: "#d5e9ee" }}>{d["errp.code"]}: {error.digest}</p>}
        </main>
      </body>
    </html>
  );
}
