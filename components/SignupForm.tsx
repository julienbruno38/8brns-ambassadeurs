"use client";
import { useEffect, useState } from "react";
import { submitApplication } from "@/app/devenir-ambassadeur/actions";

export default function SignupForm(props: { token?: string; parrain?: string; name?: string; instagram?: string; discount: number }) {
  const [code, setCode] = useState("");
  const [status, setStatus] = useState<{ ok: boolean; message: string } | null>(null);
  const shown = code || "TONCODE";

  useEffect(() => {
    if (code.length < 4) { setStatus(code ? { ok: false, message: "4 caractères minimum" } : null); return; }
    const t = setTimeout(async () => {
      const r = await fetch(`/api/code-dispo?code=${encodeURIComponent(code)}`);
      setStatus(await r.json());
    }, 350);
    return () => clearTimeout(t);
  }, [code]);

  return (
    <form action={submitApplication} className="stack">
      <input type="hidden" name="token" value={props.token ?? ""} />
      <input type="hidden" name="parrain" value={props.parrain ?? ""} />
      <label className="field">Nom et prénom<input name="full_name" required defaultValue={props.name} autoComplete="name" /></label>
      <label className="field">E-mail<input name="email" type="email" required autoComplete="email" /></label>
      <label className="field">Téléphone<input name="phone" type="tel" autoComplete="tel" /></label>
      <label className="field">Compte Instagram<input name="instagram" placeholder="@" defaultValue={props.instagram} /></label>
      <label className="field">Compte TikTok (facultatif)<input name="tiktok" placeholder="@" /></label>
      <div className="grid2">
        <label className="field">Abonnés<input name="followers" inputMode="numeric" /></label>
        <label className="field">Taille haut<input name="size_top" /></label>
        <label className="field">Taille bas<input name="size_bottom" /></label>
        <label className="field">Pointure<input name="size_shoes" /></label>
      </div>
      <h2 style={{ marginTop: 10 }}>Choisis ton code promo</h2>
      <p className="muted small">Tes abonnés auront -{props.discount} % avec ce code. Lettres et chiffres, 4 à 15 caractères.</p>
      <label className="field">
        Ton code
        <input
          name="code"
          required
          value={code}
          onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 15))}
          placeholder="LEA10"
          style={{ fontFamily: "Space Grotesk", fontSize: 24, letterSpacing: 2, border: "2px solid #111" }}
        />
      </label>
      {status && <div className={status.ok ? "ok small" : "bad small"} style={{ fontWeight: 600 }}>{status.message}</div>}
      <div className="card dark stack" style={{ gap: 6 }}>
        <div className="tiny muted">APERÇU DANS TA BIO</div>
        <div>-{props.discount} % sur 8BRNS avec le code <b style={{ color: "var(--accent)" }}>{shown}</b></div>
      </div>
      <label className="row small"><input type="checkbox" name="consent" required /> J'accepte que 8BRNS utilise ces informations pour gérer le programme ambassadeur.</label>
      <button className="btn block" disabled={!status?.ok}>Envoyer ma candidature</button>
    </form>
  );
}
