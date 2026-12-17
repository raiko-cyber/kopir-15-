import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { HOME } from "@/lib/permissions";

export default async function Home() {
  const u = await getCurrentUser();
  redirect(u ? HOME[u.role] : "/login");
}
