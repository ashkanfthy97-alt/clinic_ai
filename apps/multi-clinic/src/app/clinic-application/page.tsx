import { redirect } from "next/navigation";
import { getPageUser } from "@/lib/auth/page-user";
export const dynamic = "force-dynamic";
export default async function ApplicationPage() {
  const user = await getPageUser();
  redirect(user ? "/workspace/doctor" : "/register");
}
