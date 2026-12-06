import { redirect } from "next/navigation";

// Le parrainage a été retiré de l'app.
export default function Parrainage() {
  redirect("/app");
}
