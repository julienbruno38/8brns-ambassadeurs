import { readFile } from "node:fs/promises";
import { join } from "node:path";
import fontkit from "@pdf-lib/fontkit";
import {
  PDFDocument, appendBezierCurve, clip, closePath, endPath, moveTo, popGraphicsState, pushGraphicsState, rgb,
  type PDFFont, type PDFImage, type PDFPage,
} from "pdf-lib";

/** Une fiche du PDF. Les valeurs vides sont affichées « Non renseigné ». */
export type PdfPerson = {
  name: string;
  subtitle: string;
  photo: Uint8Array | null;
  stats: [label: string, value: string][];
  sections: { title: string; lines: [label: string, value: string | null | undefined][] }[];
  texts: [label: string, value: string][];
};

const W = 595.28, H = 841.89, M = 44;
const INK = rgb(0.08, 0.07, 0.06), MUTED = rgb(0.45, 0.42, 0.38), BEIGE = rgb(0.776, 0.647, 0.506), PALE = rgb(0.965, 0.945, 0.915);

type Fonts = { bold: PDFFont; text: PDFFont };

/** Retire ce que la police ne sait pas dessiner (émojis surtout). */
function clean(font: PDFFont, s: string) {
  const known = new Set(font.getCharacterSet());
  return [...s.normalize("NFC").replace(/[\u00a0\u202f\t]/g, " ")].filter((c) => c === "\n" || known.has(c.codePointAt(0)!)).join("").trim();
}

function wrap(font: PDFFont, text: string, size: number, width: number): string[] {
  const out: string[] = [];
  for (const para of clean(font, text).split(/\r?\n/)) {
    let line = "";
    for (let word of para.split(/ +/)) {
      const next = line ? `${line} ${word}` : word;
      if (font.widthOfTextAtSize(next, size) <= width) { line = next; continue; }
      if (line) out.push(line);
      // Mot plus long que la ligne (lien) : on le coupe.
      while (font.widthOfTextAtSize(word, size) > width) {
        let n = word.length - 1;
        while (n > 1 && font.widthOfTextAtSize(word.slice(0, n), size) > width) n--;
        out.push(word.slice(0, n));
        word = word.slice(n);
      }
      line = word;
    }
    out.push(line);
  }
  return out;
}

function fitSize(font: PDFFont, text: string, max: number, width: number) {
  return Math.min(max, (max * width) / Math.max(1, font.widthOfTextAtSize(text, max)));
}

/** Photo ronde, recadrée au centre ; initiales s'il n'y a pas de photo. */
function avatar(page: PDFPage, img: PDFImage | null, name: string, cx: number, cy: number, r: number, f: Fonts) {
  page.drawCircle({ x: cx, y: cy, size: r + 2.5, color: BEIGE });
  if (!img) {
    page.drawCircle({ x: cx, y: cy, size: r, color: PALE });
    const ini = clean(f.bold, name).split(/\s+/).map((p) => p[0] ?? "").slice(0, 2).join("").toUpperCase();
    const size = r * 0.75;
    page.drawText(ini, { x: cx - f.bold.widthOfTextAtSize(ini, size) / 2, y: cy - size * 0.35, size, font: f.bold, color: INK });
    return;
  }
  const k = r * 0.5523;
  const scale = (2 * r) / Math.min(img.width, img.height);
  const w = img.width * scale, h = img.height * scale;
  page.pushOperators(
    pushGraphicsState(),
    moveTo(cx + r, cy),
    appendBezierCurve(cx + r, cy + k, cx + k, cy + r, cx, cy + r),
    appendBezierCurve(cx - k, cy + r, cx - r, cy + k, cx - r, cy),
    appendBezierCurve(cx - r, cy - k, cx - k, cy - r, cx, cy - r),
    appendBezierCurve(cx + k, cy - r, cx + r, cy - k, cx + r, cy),
    closePath(), clip(), endPath(),
  );
  // Portrait : cadrage un peu plus haut que le centre, pour garder les visages.
  page.drawImage(img, { x: cx - w / 2, y: cy + r - h + (h - 2 * r) * 0.3, width: w, height: h });
  page.pushOperators(popGraphicsState());
}

export async function ambassadorsPdf(people: PdfPerson[], today: string): Promise<Uint8Array> {
  const dir = join(process.cwd(), "assets");
  const [grotesk, inter, logoBytes] = await Promise.all([
    readFile(join(dir, "fonts/SpaceGrotesk-Bold.ttf")), readFile(join(dir, "fonts/Inter.ttf")), readFile(join(dir, "brand/wordmark.png")),
  ]);
  const doc = await PDFDocument.create();
  doc.registerFontkit(fontkit);
  doc.setTitle("Ambassadeurs 8BRNS");
  // Inter est une police variable : la réduire (subset) fait disparaître des lettres, on l’intègre entière.
  const f: Fonts = { bold: await doc.embedFont(grotesk, { subset: true }), text: await doc.embedFont(inter, { subset: false }) };
  const logo = await doc.embedPng(logoBytes);
  const images = await Promise.all(people.map(async (p) => {
    if (!p.photo) return null;
    try { return p.photo[0] === 0x89 ? await doc.embedPng(p.photo) : await doc.embedJpg(p.photo); } catch { return null; } // format non pris en charge : initiales
  }));

  const newPage = (right: string) => {
    const page = doc.addPage([W, H]);
    page.drawRectangle({ x: 0, y: H - 54, width: W, height: 54, color: INK });
    const lh = 13;
    page.drawImage(logo, { x: M, y: H - 27 - lh / 2, height: lh, width: (logo.width / logo.height) * lh });
    const t = clean(f.text, right);
    page.drawText(t, { x: W - M - f.text.widthOfTextAtSize(t, 9), y: H - 30, size: 9, font: f.text, color: BEIGE });
    return page;
  };

  // Sommaire en trombinoscope : 12 par page
  const cols = 3, perPage = 12, cw = (W - 2 * M) / cols, ch = 158;
  for (let start = 0; start === 0 || start < people.length; start += perPage) {
    const page = newPage(today);
    page.drawText("Les ambassadeurs", { x: M, y: H - 100, size: 28, font: f.bold, color: INK });
    page.drawText(`${people.length} ambassadeur${people.length > 1 ? "s" : ""}`, { x: M, y: H - 120, size: 11, font: f.text, color: MUTED });
    people.slice(start, start + perPage).forEach((p, k) => {
      const cx = M + cw * (k % cols) + cw / 2, top = H - 142 - Math.floor(k / cols) * ch;
      avatar(page, images[start + k], p.name, cx, top - 48, 44, f);
      const name = clean(f.bold, p.name), ns = fitSize(f.bold, name, 12, cw - 12);
      page.drawText(name, { x: cx - f.bold.widthOfTextAtSize(name, ns) / 2, y: top - 112, size: ns, font: f.bold, color: INK });
      const sub = clean(f.text, p.subtitle), ss = fitSize(f.text, sub, 9, cw - 12);
      page.drawText(sub, { x: cx - f.text.widthOfTextAtSize(sub, ss) / 2, y: top - 126, size: ss, font: f.text, color: MUTED });
    });
  }

  // Une fiche par ambassadeur (suite sur une autre page si les textes sont longs)
  people.forEach((p, idx) => {
    let page = newPage("Fiche ambassadeur");
    let y = H - 54 - 28;
    avatar(page, images[idx], p.name, M + 52, y - 52, 50, f);
    const tx = M + 126, name = clean(f.bold, p.name), ns = fitSize(f.bold, name, 27, W - M - tx);
    page.drawText(name, { x: tx, y: y - 50, size: ns, font: f.bold, color: INK });
    page.drawText(clean(f.text, p.subtitle), { x: tx, y: y - 70, size: 11, font: f.text, color: MUTED });
    y -= 128;

    const gap = 10, sw = (W - 2 * M - gap * (p.stats.length - 1)) / p.stats.length;
    p.stats.forEach(([label, value], k) => {
      const x = M + k * (sw + gap);
      page.drawRectangle({ x, y: y - 50, width: sw, height: 50, color: PALE });
      page.drawText(label, { x: x + 10, y: y - 17, size: 8, font: f.text, color: MUTED });
      const v = clean(f.bold, value);
      page.drawText(v, { x: x + 10, y: y - 38, size: fitSize(f.bold, v, 15, sw - 20), font: f.bold, color: INK });
    });
    y -= 76;

    const ensure = (need: number) => {
      if (y - need > 40) return;
      page = newPage(`${p.name} (suite)`);
      y = H - 54 - 34;
    };
    const heading = (t: string) => {
      ensure(48);
      page.drawRectangle({ x: M, y: y - 9, width: 3, height: 12, color: BEIGE });
      page.drawText(t, { x: M + 10, y: y - 8, size: 13, font: f.bold, color: INK });
      y -= 27;
    };
    for (const s of p.sections) {
      heading(s.title);
      for (const [label, value] of s.lines) {
        const v = clean(f.text, value ?? "");
        const rows = wrap(f.text, v || "Non renseigné", 10, W - 2 * M - 150);
        ensure(rows.length * 14 + 4);
        page.drawText(label, { x: M, y: y - 8, size: 10, font: f.text, color: MUTED });
        for (const r of rows) { page.drawText(r, { x: M + 150, y: y - 8, size: 10, font: f.text, color: v ? INK : MUTED }); y -= 14; }
        y -= 3;
      }
      y -= 13;
    }
    for (const [label, value] of p.texts) {
      if (!clean(f.text, value)) continue;
      heading(label);
      for (const r of wrap(f.text, value, 10, W - 2 * M)) { ensure(15); page.drawText(r, { x: M, y: y - 8, size: 10, font: f.text, color: INK }); y -= 15; }
      y -= 13;
    }
  });

  const pages = doc.getPages();
  pages.forEach((pg, k) => {
    const t = `${k + 1} / ${pages.length}`;
    pg.drawText(t, { x: W - M - f.text.widthOfTextAtSize(t, 8), y: 22, size: 8, font: f.text, color: MUTED });
    pg.drawText("Document interne, données personnelles", { x: M, y: 22, size: 8, font: f.text, color: MUTED });
  });
  return doc.save();
}
