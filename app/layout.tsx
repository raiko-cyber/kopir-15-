import { preload } from "react-dom";
import type { Metadata, Viewport } from "next";
import "./globals.css";
import { DemoBanner } from "@/components/DemoBanner";
import { Header } from "@/components/Header";
import { MetalRuntime } from "@/components/metal/MetalRuntime";
import { getT } from "@/lib/i18n";
import { getCurrentUser } from "@/lib/auth";
import { ensureDailyDemoReset } from "@/lib/demoReset";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Bridge 15 — демо", robots: { index: false, follow: false } };
export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#134653" };

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  preload("/scene-deep.webp", { as: "image" }); // в этом фоне отражается металл на всех страницах
  await ensureDailyDemoReset();
  const [{ t, lang }, user] = await Promise.all([getT(), getCurrentUser()]);
  return (
    <html lang={lang}>
      <body className="min-h-screen text-slate-900 flex flex-col">
        <div className="scene" aria-hidden />
        <DemoBanner text={t("demo.banner")} />
        <Header user={user} />
        <main className="flex-1 w-full max-w-6xl mx-auto px-4 py-6">{children}</main>
        <footer className="text-slate-700 text-base text-center px-4 pt-3 pb-5">
          {t("disclaimer")}
        </footer>
        <MetalRuntime />
      </body>
    </html>
  );
}
