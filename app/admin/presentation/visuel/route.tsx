import { ImageResponse } from "next/og";
import { requireAdmin } from "@/lib/auth";
import { photoUrls } from "@/lib/photos";
import { SIZES, cleanHandle, personVisual, splitName, teamVisual, toDataUri, visualAssets, type Person } from "@/lib/visuals";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** PNG d'un visuel de présentation. ?format=post|story&id=… ou ?format=team&ids=a,b,c ; &dl=1 pour télécharger. */
export async function GET(req: Request) {
  const { db } = await requireAdmin();
  const q = new URL(req.url).searchParams;
  const format = (["post", "story", "team"].includes(q.get("format") ?? "") ? q.get("format") : "post") as "post" | "story" | "team";
  const assets = await visualAssets();
  const size = SIZES[format];

  let element: React.ReactElement;
  let filename: string;
  if (format === "team") {
    const ids = (q.get("ids") ?? "").split(",").filter(Boolean).slice(0, 12);
    const { data } = await db.from("influencers").select("id, full_name").in("id", ids.length ? ids : ["00000000-0000-0000-0000-000000000000"]);
    const byId = new Map((data ?? []).map((i: any) => [i.id, i]));
    const urls = await photoUrls(db, ids);
    const people: Person[] = await Promise.all(
      ids.filter((id) => byId.has(id)).map(async (id) => ({ ...splitName(byId.get(id).full_name), photo: await toDataUri(urls[id]) })),
    );
    element = teamVisual(people, assets.wordmark, q.get("title") || "La team 8BRNS");
    filename = "8BRNS-la-team.png";
  } else {
    const id = q.get("id") ?? "";
    const { data: i } = await db.from("influencers").select("id, full_name, instagram, socials").eq("id", id).maybeSingle();
    if (!i) return new Response("Ambassadeur introuvable", { status: 404 });
    const urls = await photoUrls(db, [i.id]);
    const name = splitName(i.full_name);
    const person: Person = {
      first: q.get("first") ?? name.first,
      last: q.get("last") ?? name.last,
      tagline: q.get("tagline") ?? "",
      handle: q.get("handle") === "0" ? "" : cleanHandle(i.instagram || (i.socials as any)?.instagram),
      photo: await toDataUri(urls[i.id]),
    };
    element = personVisual(person, format, assets.wordmark, q.get("title") || "Bienvenue dans la team");
    filename = `8BRNS-${person.first}-${person.last}-${format}.png`.replace(/\s+/g, "-");
  }

  const img = new ImageResponse(element, { width: size.width, height: size.height, fonts: assets.fonts });
  const headers = new Headers(img.headers);
  headers.set("Cache-Control", "private, no-store");
  if (q.get("dl")) headers.set("Content-Disposition", `attachment; filename="${encodeURIComponent(filename)}"`);
  return new Response(img.body, { headers });
}
