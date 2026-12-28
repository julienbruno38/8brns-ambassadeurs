import { redirect } from "next/navigation";
import { getUser } from "@/lib/auth";
import { adminEmails } from "@/lib/admins";

export default async function Home() {
  const user = await getUser();
  // Pas connecté : écran de connexion (lien « Candidater » dessous). Avant, on tombait sur la candidature, même déjà ambassadeur.
  if (!user) redirect("/connexion");
  if (user.email && adminEmails().includes(user.email.toLowerCase())) redirect("/admin");
  redirect("/app");
}
