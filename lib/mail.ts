import "server-only";
import type { Settings } from "@/lib/points";
import { welcomeParts } from "@/lib/welcome";

/** Envoi d'e-mails via l'API Brevo (clé BREVO_API_KEY). Sans clé, rien n'est envoyé. */
export const mailConfigured = () => Boolean(process.env.BREVO_API_KEY);

const SENDER = { name: "8BRNS Ambassadeurs", email: process.env.MAIL_FROM || "ambassadeurs@8bornes.com" };
const replyTo = () => {
  const r = process.env.MAIL_REPLY_TO || (process.env.ADMIN_EMAILS ?? "").split(",")[0]?.trim();
  return r ? { email: r } : undefined;
};

export async function sendMail(to: { email: string; name?: string }, subject: string, html: string) {
  if (!mailConfigured()) return false;
  const res = await fetch("https://api.brevo.com/v3/smtp/email", {
    method: "POST",
    headers: { "api-key": process.env.BREVO_API_KEY!.trim(), "content-type": "application/json", accept: "application/json" },
    body: JSON.stringify({ sender: SENDER, to: [to], replyTo: replyTo(), subject, htmlContent: html }),
  });
  if (!res.ok) console.error("Brevo", res.status, await res.text());
  return res.ok;
}

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
const site = () => process.env.NEXT_PUBLIC_SITE_URL || "https://8brns-ambassadeurs.vercel.app";
const shop = () => process.env.NEXT_PUBLIC_SHOP_URL || "https://8bornes.com";
const ACCENT = "#C6A581";

function layout(inner: string) {
  return `<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"></head>
<body style="margin:0;padding:0;background:#0b0b0b">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#0b0b0b"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#141414;border-radius:18px;font-family:Arial,Helvetica,sans-serif;color:#f4f2ee">
<tr><td style="padding:30px 30px 6px"><img src="${site()}/icon-192.png" width="52" height="52" alt="8BRNS" style="border-radius:12px;display:block"></td></tr>
${inner}
<tr><td style="padding:24px 30px 30px;font-size:12px;line-height:1.5;color:#8c877e;border-top:1px solid #262626">
8BRNS · Programme ambassadeurs · <a href="${shop()}" style="color:#8c877e">8bornes.com</a><br>Une question ? Réponds simplement à cet e-mail.</td></tr>
</table></td></tr></table></body></html>`;
}

const h = (t: string) => `<tr><td style="padding:26px 30px 8px;font-size:13px;letter-spacing:3px;text-transform:uppercase;color:${ACCENT};font-weight:bold">${t}</td></tr>`;
const p = (t: string) => `<tr><td style="padding:4px 30px;font-size:15px;line-height:1.6;color:#d9d4cb">${t}</td></tr>`;
const li = (items: string[]) =>
  `<tr><td style="padding:4px 30px"><table role="presentation" cellpadding="0" cellspacing="0" width="100%">${items
    .map((i) => `<tr><td valign="top" style="width:22px;color:${ACCENT};font-size:15px;line-height:1.6">•</td><td style="font-size:15px;line-height:1.6;color:#d9d4cb;padding-bottom:6px">${i}</td></tr>`)
    .join("")}</table></td></tr>`;
const button = (label: string, href: string) =>
  `<tr><td style="padding:18px 30px 6px"><a href="${href}" style="display:inline-block;background:${ACCENT};color:#111;text-decoration:none;font-weight:bold;font-size:16px;padding:14px 26px;border-radius:12px">${label}</a></td></tr>`;

const gift = (icon: string, title: string, text: string) =>
  `<tr><td style="padding:6px 30px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#1d1a16;border:1px solid #3a3128;border-radius:14px"><tr>
<td valign="top" style="width:56px;padding:16px 0 16px 16px;font-size:30px;line-height:1">${icon}</td>
<td style="padding:14px 16px 14px 8px"><div style="font-size:17px;font-weight:bold;color:${ACCENT}">${title}</div><div style="font-size:14px;line-height:1.5;color:#d9d4cb;margin-top:4px">${text}</div></td></tr></table></td></tr>`;

export function welcomeEmail(opts: { fullName: string; email: string; code: string; welcome: boolean; tshirt?: boolean; s: Settings }) {
  const { s } = opts;
  const first = esc(opts.fullName.split(" ")[0] || opts.fullName);
  const code = esc(opts.code);
  const login = `${site()}/connexion?email=${encodeURIComponent(opts.email)}`;
  const { now, nowEur, laterEur } = welcomeParts(s);
  const inner = `
<tr><td style="padding:18px 30px 4px;font-size:28px;line-height:1.2;font-weight:bold">Bienvenue dans la team, ${first} 🖤</td></tr>
${p("Ta candidature est acceptée : tu fais maintenant partie des ambassadeurs 8BRNS. On est vraiment contents de t'avoir avec nous. Voici tout ce qu'il faut savoir pour bien démarrer.")}

${h("Ton code perso")}
<tr><td style="padding:6px 30px"><div style="border:2px solid ${ACCENT};border-radius:14px;padding:16px;text-align:center;font-size:30px;font-weight:bold;letter-spacing:3px;color:${ACCENT}">${code}</div></td></tr>
${p(`Avec ce code, ta communauté profite de <b>−${s.customer_discount} %</b> sur tout le site <a href="${shop()}" style="color:${ACCENT}">8bornes.com</a>. Partage-le en story, en bio, en légende : chaque commande passée avec ton code compte pour toi.`)}

${opts.welcome || opts.tshirt || laterEur ? `${h([opts.welcome, opts.tshirt, laterEur].filter(Boolean).length > 1 ? "Tes cadeaux de bienvenue" : "Ton cadeau de bienvenue")}${opts.welcome ? gift("🎁", `${nowEur} € offerts en points`, `${now} points déjà crédités sur ton compte, pour choisir ta première tenue 8BRNS.`) : ""}${laterEur ? gift("⚡", `${laterEur} € ${opts.welcome ? "de plus " : ""}à ta première vente`, "Débloqués tout de suite, dès la première commande d'un client avec ton code.") : ""}${opts.tshirt ? gift("👕", "Ton T-shirt floqué à ton nom", "Une pièce unique, rien que pour toi, pour porter fièrement les couleurs de la team. Indique ta taille de T-shirt (coupe oversize) dans ton profil de l'app, et on s'occupe du reste.") : ""}` : ""}

${h("Comment tu gagnes des tenues")}
${li([
  `Chaque commande passée avec ton code te rapporte des points : <b>${s.rate_bronze} %</b> du montant au niveau Bronze, <b>${s.rate_argent} %</b> en Argent, <b>${s.rate_or} %</b> en Or.`,
  `<b>${s.points_per_euro} points = 1 €</b> à dépenser sur le site, avec la livraison offerte en point relais.`,
  `Les points d'une vente sont débloqués ${s.pending_days} jours après la commande (le temps des retours éventuels).`,
  `Pour utiliser tes points, va dans l'onglet « Boutique » de l'app : tu choisis tes articles et la commande part directement, comme une commande normale du site.`,
  `Des défis réguliers te rapportent des points bonus.`,
])}

${h("Ton appli ambassadeur")}
${p("Tout se passe dans ton espace, sur ton téléphone :")}
${li([
  "tes ventes et tes points en direct ;",
  "les défis du moment et le classement de la team ;",
  "l'agenda des compét : ajoute celles où tu participes, encourage les autres ;",
  "les événements que la marque soutient (inscription, hôtel ou points selon l'événement).",
])}

${h("Pour te connecter")}
${p(`Va sur <a href="${site()}" style="color:${ACCENT}">${site().replace(/^https?:\/\//, "")}</a> et entre ton adresse e-mail (<b>${esc(opts.email)}</b>). Tu reçois un code par e-mail à taper dans l'app. Pas de mot de passe à retenir.`)}
${button("Accéder à mon espace", login)}

${h("Installe-la sur ton téléphone")}
${li([
  "<b>iPhone</b> : ouvre le lien dans Safari, touche le bouton Partager puis « Sur l'écran d'accueil ».",
  "<b>Android</b> : ouvre le lien dans Chrome, menu ⋮ puis « Installer l'application ».",
  "Accepte les notifications pour être prévenu à chaque vente et à chaque nouveau défi.",
])}

${h("Tes premiers pas")}
${li([
  "Connecte-toi et complète ton profil.",
  "Partage ton code avec ta communauté.",
  "Lance-toi sur un premier défi.",
  "Ajoute tes prochaines compét dans l'agenda de la team.",
])}
${p("<br>À très vite sur les compét et sur les réseaux 💪<br><b>Julien</b><br><span style=\"color:#8c877e\">8BRNS</span>")}`;
  return { subject: `Bienvenue dans la team 8BRNS, ${opts.fullName.split(" ")[0]} 🖤`, html: layout(inner) };
}

export function refusalEmail(opts: { fullName: string; note?: string }) {
  const first = esc(opts.fullName.split(" ")[0] || opts.fullName);
  const note = opts.note?.trim();
  const inner = `
<tr><td style="padding:18px 30px 4px;font-size:24px;line-height:1.25;font-weight:bold">Merci pour ta candidature, ${first} 🖤</td></tr>
${p("On a bien reçu ta candidature au programme ambassadeurs 8BRNS, et on te remercie pour ta motivation et pour le temps que tu as pris pour nous écrire.")}
${p("On la garde précieusement au chaud et on ne manquera pas de revenir vers toi.")}
${note ? p(`<i>${esc(note).replace(/\n/g, "<br>")}</i>`) : ""}
${p("Au plaisir de se croiser sur un stand et d'échanger ensemble 💪")}
${p("<br><b>La team 8BRNS</b>")}`;
  return { subject: "Merci pour ta candidature 8BRNS 🖤", html: layout(inner) };
}

/** Message libre à un ambassadeur (envoyé depuis le back-office), signé Julien. */
export function teamEmail(opts: { fullName: string; title: string; body: string; cta?: { label: string; href: string } }) {
  const first = esc(opts.fullName.split(" ")[0] || opts.fullName);
  const paras = esc(opts.body).split(/\n{2,}/).map((x) => p(x.replace(/\n/g, "<br>"))).join("\n");
  const inner = `
<tr><td style="padding:18px 30px 4px;font-size:24px;line-height:1.25;font-weight:bold">${esc(opts.title)}</td></tr>
${p(`Salut ${first},`)}
${paras}
${opts.cta ? button(esc(opts.cta.label), opts.cta.href) : ""}
${p('<br><b>Julien</b><br><span style="color:#8c877e">8BRNS</span>')}`;
  return layout(inner);
}

/** Invitation personnelle à rejoindre le programme (envoyée depuis le back-office), signée Julien. */
export function invitationEmail(opts: { name?: string | null; link: string; welcome: boolean; tshirt: boolean; s: Settings }) {
  const { s } = opts;
  const first = opts.name?.trim() ? esc(opts.name.trim().split(" ")[0]) : "";
  const { nowEur, laterEur } = welcomeParts(s);
  const gifts = opts.welcome || opts.tshirt;
  const inner = `
<tr><td style="padding:18px 30px 4px;font-size:28px;line-height:1.2;font-weight:bold">${first ? `${first}, ` : ""}on aimerait t'avoir dans la team 🖤</td></tr>
${p(`Salut${first ? ` ${first}` : ""},`)}
${p("Je suis Julien, le fondateur de 8BRNS. On construit une petite team d'ambassadeurs qui vivent le sport à fond (CrossFit, HYROX, ATHX, muscu, coachs…), et j'ai pensé à toi. C'est une invitation personnelle : pas de frais, pas d'achat, juste l'envie de porter la marque et de partager ton sport.")}

${h("Ce qu'on te propose")}
${li([
  `Un <b>code perso</b> qui offre <b>−${s.customer_discount} %</b> à ta communauté sur <a href="${shop()}" style="color:${ACCENT}">8bornes.com</a>.`,
  "Des <b>tenues 8BRNS</b> à gagner grâce à ton code et aux défis, livrées en point relais sans frais.",
  "Des <b>défis</b> simples et réguliers, et un classement de la team.",
  "L'<b>agenda des compét</b> de la team et des <b>événements</b> soutenus par la marque.",
])}
${gifts ? `${h(opts.welcome && opts.tshirt ? "Tes cadeaux de bienvenue" : "Ton cadeau de bienvenue")}${opts.welcome ? gift("🎁", `${nowEur} € offerts`, `Crédités sur ton compte dès ton arrivée, pour choisir ta première tenue 8BRNS.${laterEur ? ` Et ${laterEur} € de plus dès la première commande passée avec ton code.` : ""}`) : ""}${opts.tshirt ? gift("👕", "Ton T-shirt floqué à ton nom", "Une pièce unique, rien que pour toi, pour porter les couleurs de la team.") : ""}` : ""}

${h("Ton appli ambassadeur")}
${p("Tout se passe dans une appli sur ton téléphone : ton code, tes points, les défis du moment, le classement, l'agenda des compét et les événements. Connexion par e-mail, sans mot de passe.")}

${h("Pour nous rejoindre")}
${p("Il te reste juste à remplir ta fiche (2 minutes) : qui tu es, ton sport, tes réseaux. Je la valide de mon côté et tu reçois ensuite ton code et l'accès à l'appli.")}
${button("Remplir ma fiche", opts.link)}
${p(`<span style="font-size:13px;color:#8c877e">Le lien est personnel et valable 30 jours.</span>`)}
${p("<br>Au plaisir de t'accueillir 💪<br><b>Julien</b><br><span style=\"color:#8c877e\">8BRNS</span>")}`;
  return { subject: `${first ? `${opts.name!.trim().split(" ")[0]}, ` : ""}une invitation pour rejoindre la team 8BRNS 🖤`, html: layout(inner) };
}
