"use client";
import { useRef, useState } from "react";

/** Réduit la photo sur le téléphone (max 1440 px, JPEG) puis la place dans le champ du formulaire. */
async function shrink(file: File): Promise<File> {
  try {
    const bmp = await createImageBitmap(file);
    const scale = Math.min(1, 1440 / Math.max(bmp.width, bmp.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bmp.width * scale);
    canvas.height = Math.round(bmp.height * scale);
    canvas.getContext("2d")!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
    const blob: Blob | null = await new Promise((r) => canvas.toBlob(r, "image/jpeg", 0.85));
    return blob ? new File([blob], "photo.jpg", { type: "image/jpeg" }) : file;
  } catch {
    return file;
  }
}

export default function PhotoInput({ name = "photo", current, label }: { name?: string; current?: string | null; label: string }) {
  const input = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<string | null>(current ?? null);

  async function pick(list: FileList | null) {
    const f = list?.[0];
    if (!f || !input.current) return;
    const small = await shrink(f);
    try {
      const dt = new DataTransfer();
      dt.items.add(small);
      input.current.files = dt.files;
    } catch {
      /* navigateur ancien : on garde le fichier d'origine */
    }
    setPreview(URL.createObjectURL(small));
  }

  return (
    <div className="field">
      {label}
      <div className="row" style={{ gap: 14, alignItems: "center" }}>
        <div style={{ width: 84, height: 84, borderRadius: 42, overflow: "hidden", background: "var(--card-hi)", flex: "none", display: "grid", placeItems: "center", fontSize: 30 }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {preview ? <img src={preview} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} /> : "📸"}
        </div>
        <label className="btn ghost small" style={{ cursor: "pointer" }}>
          {preview ? "Changer la photo" : "Choisir une photo"}
          <input ref={input} type="file" name={name} accept="image/*" hidden onChange={(e) => pick(e.target.files)} />
        </label>
      </div>
    </div>
  );
}
