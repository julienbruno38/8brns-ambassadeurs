import { redirect } from "next/navigation";
import { getUser } from "@/lib/auth";
import { adminEmails } from "@/lib/admins";

export default async function Home() {
  const user = await getUser();
  if (!user) redirect("/devenir-ambassadeur");
  if (user.email && adminEmails().includes(user.email.toLowerCase())) redirect("/admin");
  redirect("/app");
}
