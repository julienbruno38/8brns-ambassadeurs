"use client";
import { useEffect, useState } from "react";
import { chooseCode } from "./actions";

const SUFFIX = "10";

export default function CodePicker({ discount }: { discount: number }) {
  const [prefix, setPrefix] = useState("");
  const code = prefix ? prefix + SUFFIX : "";
  const [status, setStatus] = useState<{ ok: boolean; message: string } | null>(null);

  useEffect(() => {
    if (prefix.length < 3) { setStatus(prefix ? { ok: false, message: "3 lettres minimum avant le 10" } : null); return; }
    const t = setTimeout(async () => {
      const r = await fetch(`/api/code-dispo?code=${encodeURIComponent(code)}`);
      setStatus(await r.json());
    }, 350);
    return () => clearTimeout(t);
  }, [code, prefix]);

  return (
    <form action={chooseCode} className="stack">
      <label className="field">
        Ton code
        <span className="row" style={{ gap: 0, alignItems: "stretch" }}>
          <input
            value={prefix}
            onChange={(e) => setPrefix(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 13))}
            placeholder="LEA"
            autoCapitalize="characters"
            aria-label="Début de ton code"
            style={{ flex: 1, fontFamily: "Space Grotesk", fontSize: 24, letterSpacing: 2, border: "2px solid #111", borderRight: 0, borderRadius: "10px 0 0 10px" }}
          />
          <span style={{ display: "grid", placeItems: "center", padding: "0 14px", background: "#111", color: "var(--accent)", fontFamily: "Space Grotesk", fontSize: 24, fontWeight: 700, borderRadius: "0 10px 10px 0" }}>{SUFFIX}</span>
        </span>
        <span className="tiny muted">Tape ton prénom ou ton pseudo, le 10 est ajouté automatiquement.</span>
      </label>
      <input type="hidden" name="code" value={code} />
      {status && <div className={status.ok ? "ok small" : "bad small"} style={{ fontWeight: 600 }}>{status.message}</div>}
      <div className="card dark stack" style={{ gap: 6 }}>
        <div className="tiny muted">APERÇU DANS TA BIO</div>
        <div>-{discount} % sur 8BRNS avec le code <b style={{ color: "var(--accent)" }}>{code || "TONCODE"}</b></div>
      </div>
      <button className="btn block" disabled={!status?.ok}>Valider mon code</button>
      <p className="tiny muted">Attention, le code ne pourra plus être changé ensuite.</p>
    </form>
  );
}
