"use client";
import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { submitProof } from "@/app/app/actions";

const MAX_FILES = 3;

/** Réduit une photo sur le téléphone (max 1600 px, JPEG) pour un envoi rapide. */
async function shrink(file: File): Promise<File> {
  try {
    const bmp = await createImageBitmap(file);
    const scale = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bmp.width * scale);
    canvas.height = Math.round(bmp.height * scale);
    canvas.getContext("2d")!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
    const blob: Blob | null = await new Promise((r) => canvas.toBlob(r, "image/jpeg", 0.82));
    return blob ? new File([blob], "preuve.jpg", { type: "image/jpeg" }) : file;
  } catch {
    return file; // format non lisible ici (ex. HEIC sur certains navigateurs) : on envoie l'original
  }
}

export default function ProofForm({ challengeId, refused, adding }: { challengeId: string; refused?: boolean; adding?: boolean }) {
  const [open, setOpen] = useState(false);
  const [sent, setSent] = useState(false);
  const [files, setFiles] = useState<File[]>([]);
  const [previews, setPreviews] = useState<string[]>([]);
  const [link, setLink] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const input = useRef<HTMLInputElement>(null);
  const router = useRouter();

  async function pick(list: FileList | null) {
    if (!list) return;
    const chosen = [...files, ...Array.from(list)].slice(0, MAX_FILES);
    setError(null);
    const small = await Promise.all(chosen.map(shrink));
    setFiles(small);
    setPreviews(small.map((f) => URL.createObjectURL(f)));
    if (input.current) input.current.value = "";
  }

  function remove(i: number) {
    setFiles(files.filter((_, k) => k !== i));
    setPreviews(previews.filter((_, k) => k !== i));
  }

  function send() {
    if (!files.length && !link.trim()) return setError("Ajoute une capture d'écran ou un lien.");
    const fd = new FormData();
    fd.set("challenge_id", challengeId);
    fd.set("link", link);
    files.forEach((f) => fd.append("files", f));
    start(async () => {
      const res = await submitProof(fd);
      if (!res.ok) return setError(res.message ?? "Envoi impossible, réessaie.");
      setOpen(false);
      setSent(true);
      router.refresh();
    });
  }

  const fileInput = <input ref={input} type="file" accept="image/*" multiple hidden onChange={(e) => { setOpen(true); pick(e.target.files); }} />;

  if (sent) {
    return (
      <div className="stack" style={{ gap: 6, alignItems: "flex-start" }}>
        <div className="notice small">✅ Bien reçu ! Tu peux en ajouter d'autres plus tard. 8BRNS valide sous 48 h, tes points arriveront ici.</div>
        <button type="button" className="btn small ghost" onClick={() => { setSent(false); setFiles([]); setPreviews([]); setLink(""); }}>➕ Ajouter une autre capture</button>
      </div>
    );
  }

  if (!open) {
    return (
      <div className="stack" style={{ gap: 6, alignItems: "flex-start" }}>
        {fileInput}
        <button type="button" className="btn small" onClick={() => input.current?.click()}>
          {adding ? "➕ Ajouter une capture" : refused ? "📸 Renvoyer une capture" : "📸 Envoyer ma capture"}
        </button>
        <button type="button" className="tiny muted" onClick={() => setOpen(true)} style={{ background: "none", border: 0, padding: 0, textDecoration: "underline", cursor: "pointer" }}>
          ou envoyer un lien
        </button>
      </div>
    );
  }

  return (
    <div className="stack" style={{ gap: 10, background: "var(--well)", borderRadius: 12, padding: 12 }}>
      {fileInput}
      {files.length < MAX_FILES && (
        <button type="button" className="btn ghost small" onClick={() => input.current?.click()}>
          {files.length ? "+ Ajouter une autre capture" : "Choisir une capture d'écran"}
        </button>
      )}
      {previews.length > 0 && (
        <div className="row" style={{ gap: 8 }}>
          {previews.map((src, i) => (
            <div key={src} style={{ position: "relative" }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={src} alt={`Capture ${i + 1}`} style={{ width: 72, height: 96, objectFit: "cover", borderRadius: 8 }} />
              <button type="button" onClick={() => remove(i)} aria-label="Retirer" style={{ position: "absolute", top: -6, right: -6, width: 24, height: 24, borderRadius: 12, border: 0, background: "var(--light)", color: "var(--on-light)", fontSize: 12 }}>✕</button>
            </div>
          ))}
        </div>
      )}
      <input value={link} onChange={(e) => setLink(e.target.value)} inputMode="url" placeholder="Ou colle le lien de ta publication (facultatif)" style={{ padding: "9px 10px" }} />
      {error && <div className="small bad">{error}</div>}
      <div className="row">
        <button type="button" className="btn ghost small" onClick={() => setOpen(false)} disabled={pending}>Annuler</button>
        <button type="button" className="btn small accent" onClick={send} disabled={pending} style={{ flex: 1 }}>
          {pending ? "Envoi en cours…" : files.length ? `Envoyer ${files.length > 1 ? `mes ${files.length} captures` : "ma capture"}` : "Envoyer"}
        </button>
      </div>
    </div>
  );
}
