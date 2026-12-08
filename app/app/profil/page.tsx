import { requireInfluencer } from "@/lib/auth";
import { updateProfile } from "../actions";
import MobileSetup from "@/components/MobileSetup";
import { TSHIRT_SIZES } from "@/lib/sizes";
import PhotoInput from "@/components/PhotoInput";
import { photoUrl } from "@/lib/photos";

export default async function Profil({ searchParams }: { searchParams: Promise<{ manque?: string }> }) {
  const { manque } = await searchParams;
  const { inf, db } = await requireInfluencer();
  const photo = await photoUrl(db, inf.id);
  const f = (name: string, label: string, extra: Record<string, string> = {}) => (
    <label className="field">{label}<input name={name} defaultValue={(inf as any)[name] ?? ""} {...extra} /></label>
  );
  return (
    <div className="stack">
      <h2>Mon profil</h2>
      {manque && <div className="error">Ajoute ton adresse et ton point relais pour commander.</div>}
      <form action={updateProfile} className="stack">
        <PhotoInput label="Ta photo" current={photo} />
        {f("full_name", "Nom et prénom")}
        {f("phone", "Téléphone", { type: "tel" })}
        <div className="grid2">{f("instagram", "Instagram")}{f("tiktok", "TikTok")}</div>
        <div className="grid2">{f("size_top", "Taille haut")}{f("size_bottom", "Taille bas")}</div>
        <div className="grid2">
          {f("size_shoes", "Pointure")}
          <label className="field">
            Taille T-shirt (oversize)
            <select name="size_tshirt" defaultValue={(inf as any).size_tshirt ?? ""}>
              <option value="">Choisir</option>
              {TSHIRT_SIZES.map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
          </label>
        </div>
        {f("address1", "Adresse")}
        <div className="grid2">{f("zip", "Code postal")}{f("city", "Ville")}</div>
        {f("relay_point", "Point relais préféré (nom et adresse)")}
        <button className="btn block">Enregistrer</button>
      </form>
      <MobileSetup always />
      <p className="small muted">Code promo : <b>{inf.code}</b> · e-mail : {inf.email}</p>
      <form action="/auth/deconnexion" method="post"><button className="btn ghost block">Se déconnecter</button></form>
    </div>
  );
}
