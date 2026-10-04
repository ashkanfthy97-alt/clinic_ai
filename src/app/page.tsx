import { redirect } from "next/navigation";

/** Entry point → the shell (middleware sends cookieless users to /login). */
export default function Home() {
  redirect("/dashboard");
}
