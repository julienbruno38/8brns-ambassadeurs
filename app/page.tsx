import { redirect } from "next/navigation";
import { getUser, adminEmails } from "@/lib/auth";

export default async function Home() {
  const user = await getUser();
  if (!user) redirect("/devenir-ambassadeur");
  if (user.email && adminEmails().includes(user.email.toLowerCase())) redirect("/admin");
  redirect("/app");
}
