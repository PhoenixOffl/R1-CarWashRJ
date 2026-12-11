import { redirect } from "next/navigation";
import { requireSession } from "@/lib/auth/session";

export default async function LoyaltyPage() {
  await requireSession();
  redirect("/loyalty/customer");
}
