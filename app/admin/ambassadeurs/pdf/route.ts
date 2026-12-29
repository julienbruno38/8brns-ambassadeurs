import { requireAdmin } from "@/lib/auth";
import { ambassadorsPdf, type PdfPerson } from "@/lib/ambassadorsPdf";
import { date, eur, fmt } from "@/lib/format";
import { photoUrls } from "@/lib/photos";
import { LEVEL_LABEL, type Level } from "@/lib/points";
import { SOCIALS, ageFrom } from "@/lib/socials";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

async function photoBytes(url: string | undefined) {
  if (!url) return null;
  try {
    const r = await fetch(url, { cache: "no-store" });
    return r.ok ? new Uint8Array(await r.arrayBuffer()) : null;
  } catch {
    return null;
  }
}

/** PDF de tous les ambassadeurs (actifs et en pause) : photo et infos de la fiche. La note interne n'y figure pas. */
export async function GET() {
  const { db } = await requireAdmin();
  const [{ data, error }, { data: balances, error: balError }] = await Promise.all([
    db.from("influencers").select("*").in("status", ["active", "paused"]).order("full_name"),
    db.from("influencer_balances").select("*"),
  ]);
  if (error || balError) {
    console.error("pdf ambassadeurs", (error ?? balError)!.message);
    return new Response("Impossible de lire la base, réessaie dans un instant.", { status: 500 });
  }
  const rows = data ?? [];
  const points = new Map((balances ?? []).map((b: any) => [b.influencer_id, b]));
  const urls = await photoUrls(db, rows.map((i: any) => i.id));

  const people: PdfPerson[] = await Promise.all(rows.map(async (i: any) => {
    const age = ageFrom(i.birth_date);
    const all = { instagram: i.instagram, tiktok: i.tiktok, ...(i.socials ?? {}) } as Record<string, string | null>;
    const socials = SOCIALS.filter((n) => all[n.key]).map((n) => [n.label, String(all[n.key])] as [string, string]);
    return {
      name: i.full_name,
      subtitle: [i.status === "paused" ? "En pause" : null, i.city, i.accepted_at ? `depuis le ${date(i.accepted_at)}` : null].filter(Boolean).join(" · "),
      photo: await photoBytes(urls[i.id]),
      stats: [
        ["Code promo", i.code ?? "Aucun"],
        ["Niveau", LEVEL_LABEL[i.level as Level] ?? String(i.level)],
        ["CA généré", eur(Number(i.total_sales ?? 0))],
        ["Points disponibles", fmt(points.get(i.id)?.available ?? 0)],
      ],
      sections: [
        { title: "Contact", lines: [
          ["E-mail", i.email],
          ["Téléphone", i.phone],
          ["Date de naissance", i.birth_date ? `${date(i.birth_date)}${age !== null ? ` (${age} ans)` : ""}` : null],
          ["Adresse", [i.address1, [i.zip, i.city].filter(Boolean).join(" ")].filter(Boolean).join(", ")],
          ["Point relais", i.relay_point],
        ] },
        { title: "Réseaux", lines: socials.length ? socials : [["Comptes", null]] },
        { title: "Tailles", lines: [["T-shirt oversize", i.size_tshirt], ["Haut", i.size_top], ["Bas", i.size_bottom], ["Pointure", i.size_shoes]] },
      ],
      texts: ([["Présentation", i.presentation], ["Palmarès sportif", i.palmares], ["Proposition de projet", i.project]] as [string, string | null][])
        .filter((t): t is [string, string] => Boolean(t[1])),
    };
  }));

  const pdf = await ambassadorsPdf(people, date(new Date()));
  return new Response(Buffer.from(pdf), {
    headers: { "Content-Type": "application/pdf", "Content-Disposition": 'attachment; filename="8BRNS-ambassadeurs.pdf"', "Cache-Control": "private, no-store" },
  });
}
