"use client";
import { useEffect, useState } from "react";

type BIPEvent = Event & { prompt: () => Promise<void> };
type Browser = "ios-safari" | "ios-other" | "inapp" | "android" | "desktop";

function urlBase64ToUint8Array(base64: string) {
  const padding = "=".repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + padding).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from([...raw].map((c) => c.charCodeAt(0)));
}

function detect(ua: string): Browser {
  const ios = /iphone|ipad|ipod/i.test(ua) || (/macintosh/i.test(ua) && navigator.maxTouchPoints > 1);
  // Navigateurs intégrés (Gmail, Instagram, Facebook, TikTok…) : impossible d'installer depuis là.
  const inapp = /FBAN|FBAV|FB_IAB|Instagram|musical_ly|BytedanceWebview|Line\/|Snapchat|GSA\/|; wv\)/i.test(ua);
  if (inapp) return "inapp";
  if (ios) return /CriOS|FxiOS|EdgiOS|OPiOS/i.test(ua) ? "ios-other" : "ios-safari";
  if (/android/i.test(ua)) return "android";
  return "desktop";
}

const SNOOZE_KEY = "8brns-setup-snooze";
const SNOOZE_DAYS = 3;

/**
 * Guide d'installation de l'app sur l'écran d'accueil + activation des notifications.
 * Sur l'accueil : s'affiche tant que l'app n'est pas installée (« Plus tard » le masque 3 jours).
 * Sur le profil (always) : toujours visible tant que ce n'est pas installé.
 */
export default function MobileSetup({ always = false }: { always?: boolean }) {
  const [ready, setReady] = useState(false);
  const [installed, setInstalled] = useState(true);
  const [browser, setBrowser] = useState<Browser>("desktop");
  const [deferred, setDeferred] = useState<BIPEvent | null>(null);
  const [notif, setNotif] = useState<"unsupported" | "default" | "granted" | "denied">("unsupported");
  const [snoozed, setSnoozed] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(() => {});
    const standalone = window.matchMedia("(display-mode: standalone)").matches || (navigator as any).standalone === true;
    setInstalled(standalone);
    setBrowser(detect(navigator.userAgent));
    if ("Notification" in window && "PushManager" in window && process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY) {
      setNotif(Notification.permission as any);
    }
    const until = Number(localStorage.getItem(SNOOZE_KEY) ?? 0);
    setSnoozed(Date.now() < until);
    const onPrompt = (e: Event) => { e.preventDefault(); setDeferred(e as BIPEvent); };
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", () => setInstalled(true));
    setReady(true);
    return () => window.removeEventListener("beforeinstallprompt", onPrompt);
  }, []);

  async function enableNotifications() {
    const permission = await Notification.requestPermission();
    setNotif(permission as any);
    if (permission !== "granted") return;
    const reg = await navigator.serviceWorker.ready;
    const sub =
      (await reg.pushManager.getSubscription()) ??
      (await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY!),
      }));
    await fetch("/api/notifications", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(sub) });
  }

  async function copyLink() {
    const url = window.location.origin + "/connexion";
    try { await navigator.clipboard.writeText(url); setCopied(true); } catch { window.prompt("Copie ce lien :", url); }
  }

  if (!ready) return null;
  const isIos = browser === "ios-safari" || browser === "ios-other";
  const showInstall = !installed && browser !== "desktop";
  // Sur iPhone, les notifications ne marchent qu'une fois l'app installée sur l'écran d'accueil.
  const showNotif = notif === "default" && (installed || !isIos) && browser !== "inapp";
  if ((!always && snoozed) || (!showInstall && !showNotif)) return null;

  const openElsewhere = (target: string) => (
    <>
      <p className="small">Tu es dans le navigateur d'une autre app (Gmail, Instagram…). Pour installer 8BRNS, ouvre-la dans <b>{target}</b> :</p>
      <ol className="small" style={{ margin: 0, paddingLeft: 20 }}>
        <li>Copie le lien ci-dessous.</li>
        <li>Ouvre <b>{target}</b> et colle-le dans la barre d'adresse.</li>
        <li>Connecte-toi avec ton e-mail (code à 6 chiffres), puis suis les étapes qui s'affichent.</li>
      </ol>
      <button className="btn" onClick={copyLink}>{copied ? "Lien copié ✓" : "Copier le lien de l'app"}</button>
    </>
  );

  return (
    <div className="card stack" style={{ gap: 10, border: "2px solid var(--accent)" }}>
      {showInstall && (
        <>
          <b>📱 Installe l'app sur ton téléphone</b>
          <p className="tiny muted" style={{ margin: 0 }}>Elle s'ouvrira comme une vraie app, tu resteras connecté·e et tu seras prévenu·e à chaque vente.</p>
          {browser === "inapp" ? (
            openElsewhere(/iphone|ipad|ipod/i.test(navigator.userAgent) ? "Safari" : "Chrome")
          ) : browser === "ios-other" ? (
            openElsewhere("Safari")
          ) : deferred ? (
            <button className="btn accent" onClick={() => deferred.prompt().then(() => setDeferred(null))}>Installer l'app</button>
          ) : browser === "ios-safari" ? (
            <ol className="small" style={{ margin: 0, paddingLeft: 20 }}>
              <li>Touche le bouton <b>Partager</b> (le carré avec une flèche vers le haut, en bas ou en haut de l'écran).</li>
              <li>Fais défiler et choisis <b>Sur l'écran d'accueil</b>.</li>
              <li>Touche <b>Ajouter</b>, puis ouvre l'app depuis l'icône 8BRNS.</li>
            </ol>
          ) : (
            <ol className="small" style={{ margin: 0, paddingLeft: 20 }}>
              <li>Ouvre le menu <b>⋮</b> de Chrome (en haut à droite).</li>
              <li>Choisis <b>Installer l'application</b> ou <b>Ajouter à l'écran d'accueil</b>.</li>
              <li>Ouvre l'app depuis l'icône 8BRNS.</li>
            </ol>
          )}
        </>
      )}
      {showNotif && (
        <>
          <b>🔔 Sois prévenu·e à chaque vente</b>
          <button className="btn accent" onClick={enableNotifications}>Activer les notifications</button>
        </>
      )}
      {!always && (
        <button
          className="btn ghost small"
          onClick={() => { localStorage.setItem(SNOOZE_KEY, String(Date.now() + SNOOZE_DAYS * 864e5)); setSnoozed(true); }}
        >
          Plus tard
        </button>
      )}
    </div>
  );
}
