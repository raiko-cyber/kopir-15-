import type { Metadata, Viewport } from "next";
import "./globals.css";
import { DemoBanner } from "@/components/DemoBanner";
import { Header } from "@/components/Header";
import { getT } from "@/lib/i18n";
import { getCurrentUser } from "@/lib/auth";
import { ensureDailyDemoReset } from "@/lib/demoReset";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Көпір 15 — демо", robots: { index: false, follow: false } };
export const viewport: Viewport = { width: "device-width", initialScale: 1 };

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  await ensureDailyDemoReset();
  const { t, lang } = await getT();
  const user = await getCurrentUser();
  return (
    <html lang={lang}>
      <body className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
        <DemoBanner text={t("demo.banner")} />
        <Header user={user} />
        <main className="flex-1 w-full max-w-6xl mx-auto px-4 py-6">{children}</main>
        <footer className="border-t border-slate-200 bg-white text-slate-600 text-base text-center px-4 py-3">
          {t("disclaimer")}
        </footer>
      </body>
    </html>
  );
}
