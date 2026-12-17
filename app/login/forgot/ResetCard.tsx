import Link from "next/link";
import type { ReactNode } from "react";
import { MetalSkin } from "@/components/metal/Metal";

/** Карточка восстановления пароля в стиле страницы входа */
export function ResetCard({ title, step, total = 3, stepLabel, back, children }: { title: string; step: number; total?: number; stepLabel: string; back: string; children: ReactNode }) {
  return (
    <>
      <div className="scene scene-deep" aria-hidden />
      <div className="py-2 lg:py-8">
        <div className="metal metal-deep login-card w-full max-w-[29rem] mx-auto p-6 sm:p-8" data-testid="reset-card">
          <MetalSkin tone="deep" />
          <div className="space-y-5">
            <div className="flex items-center gap-4">
              <span className="metal metal-silver shrink-0 grid place-items-center w-14 h-14 rounded-2xl text-xl font-bold" aria-hidden>
                <MetalSkin tone="silver" /><span>{step}/{total}</span>
              </span>
              <div>
                <h1 className="text-2xl font-bold">{title}</h1>
                <p className="text-base leading-snug text-brand-100">{stepLabel}</p>
              </div>
            </div>
            {children}
            <p className="text-base"><Link href="/login" className="underline underline-offset-4 text-brand-100 hover:text-white">{back}</Link></p>
          </div>
        </div>
      </div>
    </>
  );
}
