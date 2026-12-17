import { setLang } from "@/app/actions";
import { MetalSkin } from "./metal/Metal";

export function LangSwitch({ lang, label }: { lang: string; label: string }) {
  const btn = (code: string, text: string) => {
    const on = lang === code;
    return (
      <button
        key={code + on} type="submit" name="lang" value={code} aria-pressed={on}
        className={"rounded-full px-3.5 py-1 font-semibold cursor-pointer " + (on ? "metal metal-silver" : "text-white hover:bg-white/15")}
        style={{ "--bevel": 9 } as React.CSSProperties}
      >{on && <MetalSkin tone="silver" />}<span>{text}</span></button>
    );
  };
  return (
    <form action={setLang} className="flex items-center gap-1 rounded-full p-1 bg-black/30 shadow-[inset_0_2px_5px_rgba(0,0,0,.45),0_1px_0_rgba(255,255,255,.14)]" aria-label={label}>
      {btn("kk", "Қаз")}
      {btn("ru", "Рус")}
    </form>
  );
}
