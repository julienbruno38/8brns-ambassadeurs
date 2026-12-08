import Link from "next/link";
import { requireInfluencer } from "@/lib/auth";
import { levelsBoard, salesBoard, withPhotos } from "@/lib/leaderboard";
import LeaderBars from "@/components/LeaderBars";

const TABS = [
  ["mois", "Ce mois"],
  ["niveaux", "Niveaux"],
  ["tout", "Depuis le début"],
] as const;

export default async function Classement({ searchParams }: { searchParams: Promise<{ periode?: string }> }) {
  const { periode } = await searchParams;
  const { inf, db } = await requireInfluencer();
  let tab: "mois" | "niveaux" | "tout" = periode === "tout" ? "tout" : periode === "niveaux" ? "niveaux" : "mois";
  let rows = tab === "niveaux" ? await levelsBoard(db, inf.id) : await salesBoard(db, inf.id, tab === "tout" ? "all" : "month");
  // Personne n'a encore vendu ce mois-ci : on montre les niveaux plutôt qu'une liste de zéros.
  const monthEmpty = !periode && rows.every((r) => r.pct === 0);
  if (monthEmpty) { tab = "niveaux"; rows = await levelsBoard(db, inf.id); }
  rows = await withPhotos(db, rows);
  const meIdx = rows.findIndex((r) => r.me);
  const me = rows[meIdx];
  const ahead = meIdx > 0 ? rows.slice(0, meIdx).reverse().find((r) => r.rank < me.rank) : undefined;
  const gap = ahead && tab !== "niveaux" ? parseInt(ahead.label) - parseInt(me.label) + 1 : 0;

  return (
    <div className="stack">
      <h2>🏆 Classement</h2>
      <div className="grid3" style={{ background: "#E8E4DC", borderRadius: 12, padding: 4, gap: 4 }}>
        {TABS.map(([k, label]) => (
          <Link key={k} href={k === "mois" ? "/app/classement" : `/app/classement?periode=${k}`} className="btn small"
            style={{ background: tab === k ? "#fff" : "transparent", color: "#111" }}>{label}</Link>
        ))}
      </div>
      {me && (
        <div className="card dark stack" style={{ gap: 4 }}>
          <div className="small muted">Ta position</div>
          <div className="display" style={{ fontSize: 28, fontWeight: 700, color: "var(--accent)" }}>
            {me.rank === 1 ? "👑 " : ""}#{me.rank} sur {rows.length}
          </div>
          <div className="small">
            {me.rank === 1 && tab !== "niveaux"
              ? "Tu es en tête, garde ta place 🔥"
              : tab === "niveaux"
                ? (me.hint ?? "Chaque vente fait avancer ta barre vers le niveau suivant 💪")
                : gap > 0
                  ? `Plus que ${gap} vente${gap > 1 ? "s" : ""} pour dépasser ${ahead!.name} 🚀`
                  : "Tu es au coude-à-coude, une vente de plus et tu passes devant 🚀"}
          </div>
        </div>
      )}
      {monthEmpty && <p className="tiny muted">Pas encore de vente ce mois-ci : la première personne qui vend prend la tête 🏁</p>}
      {tab === "mois" && <p className="tiny muted">Remise à zéro le 1er de chaque mois. Les ventes comptent à partir de leur arrivée dans l'app.</p>}
      <LeaderBars key={tab} rows={rows} levels={tab === "niveaux"} />
    </div>
  );
}
