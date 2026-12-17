import { cookies } from "next/headers";
import ru from "@/messages/ru.json";
import kk from "@/messages/kk.json";
import { translate, type Dict, type TFn } from "./translate";

export type Lang = "ru" | "kk";
export type { Dict, TFn };
export const DICTS: Record<Lang, Dict> = { ru, kk };

export async function getLang(): Promise<Lang> {
  const v = (await cookies()).get("lang")?.value;
  return v === "kk" ? "kk" : "ru";
}

export async function getT() {
  const lang = await getLang();
  const dict = DICTS[lang];
  const t: TFn = (key, vars) => translate(dict, key, vars);
  return { lang, dict, t };
}

export function orgName(o: { nameRu: string; nameKk: string } | null | undefined, lang: Lang) {
  if (!o) return "";
  return lang === "kk" ? o.nameKk : o.nameRu;
}
