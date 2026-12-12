/* Visuels « présentation ambassadeur » pour les réseaux (rendus en PNG avec next/og).
   Pas de code promo, pas d'euros : photo, prénom, nom, une phrase, le compte. */
import { readFile } from "node:fs/promises";
import { join } from "node:path";

export const LIME = "#B6F23C";
export type VisualFormat = "post" | "story" | "team";
export const SIZES: Record<VisualFormat, { width: number; height: number; label: string }> = {
  post: { width: 1080, height: 1350, label: "Post Instagram (4:5)" },
  story: { width: 1080, height: 1920, label: "Story (9:16)" },
  team: { width: 1080, height: 1350, label: "Post « La team »" },
};

export type Person = { first: string; last: string; tagline?: string; handle?: string; photo: string | null };

let assetsCache: Promise<{ fonts: { name: string; data: Buffer; weight: 400 | 700; style: "normal" }[]; wordmark: string }> | null = null;
export function visualAssets() {
  assetsCache ??= (async () => {
    const dir = join(process.cwd(), "assets");
    const [grotesk, inter, logo] = await Promise.all([
      readFile(join(dir, "fonts/SpaceGrotesk-Bold.ttf")),
      readFile(join(dir, "fonts/Inter.ttf")),
      readFile(join(dir, "brand/wordmark.png")),
    ]);
    return {
      fonts: [
        { name: "Grotesk", data: grotesk, weight: 700 as const, style: "normal" as const },
        { name: "Inter", data: inter, weight: 400 as const, style: "normal" as const },
      ],
      wordmark: `data:image/png;base64,${logo.toString("base64")}`,
    };
  })();
  return assetsCache;
}

/** Télécharge une image et la renvoie en data URI (satori n'aime pas les liens signés). */
export async function toDataUri(url: string | null | undefined) {
  if (!url) return null;
  try {
    const r = await fetch(url, { cache: "no-store" });
    if (!r.ok) return null;
    const type = r.headers.get("content-type") ?? "image/jpeg";
    return `data:${type};base64,${Buffer.from(await r.arrayBuffer()).toString("base64")}`;
  } catch {
    return null;
  }
}

export function splitName(full: string) {
  const parts = full.trim().split(/\s+/);
  return { first: parts[0] ?? "", last: parts.slice(1).join(" ") };
}

export function cleanHandle(v: string | null | undefined) {
  if (!v) return "";
  const s = v.trim().replace(/\/+$/, "");
  const m = s.match(/instagram\.com\/([\w.]+)/i);
  const h = m ? m[1] : s.replace(/^@/, "");
  return /^[\w.]+$/.test(h) ? `@${h}` : "";
}

const fit = (text: string, max: number, width: number) => Math.round(Math.min(max, width / Math.max(1, text.length * 0.62)));

/** Visuel individuel : post 4:5 ou story 9:16. */
export function personVisual(p: Person, format: "post" | "story", wordmark: string, title: string) {
  const { width, height } = SIZES[format];
  const story = format === "story";
  const first = p.first.toUpperCase();
  const last = p.last.toUpperCase();
  const nameSize = Math.min(fit(first, story ? 170 : 150, 940), last ? fit(last, story ? 170 : 150, 940) : 999);
  return (
    <div style={{ width, height, display: "flex", position: "relative", background: "#0b0b0b", fontFamily: "Inter" }}>
      {p.photo ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={p.photo} width={width} height={height} style={{ position: "absolute", top: 0, left: 0, width, height, objectFit: "cover" }} />
      ) : null}
      <div style={{ position: "absolute", top: 0, left: 0, width, height, display: "flex", backgroundImage: "linear-gradient(180deg, rgba(0,0,0,0.55) 0%, rgba(0,0,0,0) 22%, rgba(0,0,0,0) 45%, rgba(0,0,0,0.88) 78%, rgba(0,0,0,0.97) 100%)" }} />
      <div style={{ position: "absolute", top: story ? 150 : 64, left: 70, right: 70, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={wordmark} width={300} height={39} />
        <div style={{ display: "flex", border: `3px solid ${LIME}`, color: LIME, borderRadius: 999, padding: "10px 26px", fontFamily: "Grotesk", fontSize: 28, letterSpacing: 3 }}>TEAM 8BRNS</div>
      </div>
      <div style={{ position: "absolute", left: 70, right: 70, bottom: story ? 330 : 90, display: "flex", flexDirection: "column" }}>
        <div style={{ display: "flex", alignItems: "center", marginBottom: 22 }}>
          <div style={{ width: 60, height: 8, background: LIME, marginRight: 20 }} />
          <div style={{ color: LIME, fontFamily: "Grotesk", fontSize: 36, letterSpacing: 4 }}>{title.toUpperCase()}</div>
        </div>
        <div style={{ color: "#fff", fontFamily: "Grotesk", fontSize: nameSize, lineHeight: 0.95 }}>{first}</div>
        {last ? <div style={{ color: LIME, fontFamily: "Grotesk", fontSize: nameSize, lineHeight: 0.95 }}>{last}</div> : null}
        {p.tagline ? <div style={{ color: "#fff", fontSize: 40, marginTop: 30, lineHeight: 1.3 }}>{p.tagline}</div> : null}
        {p.handle ? <div style={{ color: "rgba(255,255,255,0.75)", fontSize: 36, marginTop: 18 }}>{p.handle}</div> : null}
      </div>
    </div>
  );
}

/** Visuel de groupe « La team 8BRNS » : visages + prénom nom. */
export function teamVisual(people: Person[], wordmark: string, title: string) {
  const { width, height } = SIZES.team;
  const list = people.slice(0, 12);
  const cols = list.length <= 4 ? 2 : list.length <= 9 ? 3 : 4;
  const gap = 24;
  const cell = Math.floor((width - 140 - gap * (cols - 1)) / cols);
  return (
    <div style={{ width, height, display: "flex", flexDirection: "column", background: "#0b0b0b", padding: "64px 70px", fontFamily: "Inter" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={wordmark} width={260} height={34} />
        <div style={{ color: "rgba(255,255,255,0.6)", fontSize: 26, letterSpacing: 2 }}>ATHLÈTES · COACHS · ACTEURS DU SPORT</div>
      </div>
      <div style={{ display: "flex", alignItems: "center", marginTop: 44 }}>
        <div style={{ width: 60, height: 8, background: LIME, marginRight: 20 }} />
        <div style={{ color: "#fff", fontFamily: "Grotesk", fontSize: 76, lineHeight: 1 }}>{title.toUpperCase()}</div>
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", marginTop: 40, gap }}>
        {list.map((p, k) => (
          <div key={k} style={{ display: "flex", flexDirection: "column", width: cell }}>
            <div style={{ display: "flex", width: cell, height: Math.round(cell * 1.1), borderRadius: 18, overflow: "hidden", background: "#222", border: `3px solid ${LIME}` }}>
              {p.photo ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={p.photo} width={cell} height={Math.round(cell * 1.1)} style={{ width: cell, height: Math.round(cell * 1.1), objectFit: "cover" }} />
              ) : null}
            </div>
            <div style={{ color: "#fff", fontFamily: "Grotesk", fontSize: cols >= 4 ? 24 : 30, marginTop: 12 }}>{p.first}</div>
            <div style={{ color: LIME, fontFamily: "Grotesk", fontSize: cols >= 4 ? 24 : 30 }}>{p.last.toUpperCase()}</div>
          </div>
        ))}
      </div>
      <div style={{ display: "flex", marginTop: "auto", justifyContent: "space-between", alignItems: "center", color: "rgba(255,255,255,0.6)", fontSize: 26 }}>
        <div style={{ display: "flex" }}>Fiers de notre team</div>
        <div style={{ display: "flex", color: LIME, fontFamily: "Grotesk" }}>8BORNES.COM</div>
      </div>
    </div>
  );
}
