import { setLang } from "@/app/actions";

export function LangSwitch({ lang, label }: { lang: string; label: string }) {
  const btn = (code: string, text: string) => (
    <button
      type="submit" name="lang" value={code} aria-pressed={lang === code}
      className={"px-3 py-1 rounded-md border-2 font-semibold " +
        (lang === code ? "bg-brand-700 text-white border-brand-700" : "bg-white text-brand-800 border-brand-600 hover:bg-brand-50")}
    >{text}</button>
  );
  return (
    <form action={setLang} className="flex items-center gap-2" aria-label={label}>
      {btn("kk", "Қаз")}
      {btn("ru", "Рус")}
    </form>
  );
}
