"use server";
import { redirect } from "next/navigation";
import { requireInfluencer } from "@/lib/auth";
import { evaluateChallenges, getSettings, normalizeCode } from "@/lib/points";
import { codeExistsInShop, createInfluencerCode, shopifyConfigured } from "@/lib/shopify";

/** L'ambassadeur accepté choisit son code promo : il est créé sur Shopify. */
export async function chooseCode(form: FormData) {
  const { inf, db } = await requireInfluencer({ allowNoCode: true });
  if (inf.code) redirect("/app");
  let code = normalizeCode(String(form.get("code") ?? ""));
  if (!code.endsWith("10")) code = normalizeCode(code + "10");
  if (code.length < 5) redirect("/bienvenue?erreur=court");

  const { data: taken } = await db.from("influencers").select("id").eq("code", code).maybeSingle();
  if (taken) redirect("/bienvenue?erreur=pris");

  let discountId: string | null = null;
  if (shopifyConfigured()) {
    let message: string | null = null;
    try {
      if (await codeExistsInShop(code)) message = "pris";
      else discountId = await createInfluencerCode(code, Number((await getSettings(db)).customer_discount), inf.full_name);
    } catch (e) {
      console.error("createInfluencerCode", e);
      message = "shopify";
    }
    if (message) redirect(`/bienvenue?erreur=${message}`);
  }

  const { error } = await db
    .from("influencers")
    .update({ code, shopify_discount_id: discountId })
    .eq("id", inf.id)
    .is("code", null);
  if (error) redirect(`/bienvenue?erreur=${error.code === "23505" ? "pris" : "shopify"}`);
  await evaluateChallenges(db, inf.id);
  redirect("/app");
}
