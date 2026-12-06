"use client";
import { useEffect, useState } from "react";

type BIPEvent = Event & { prompt: () => Promise<void> };

function urlBase64ToUint8Array(base64: string) {
  const padding = "=".repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + padding).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from([...raw].map((c) => c.charCodeAt(0)));
}

/** Aide à installer l'app sur l'écran d'accueil et à activer les notifications. */
export default function MobileSetup() {
  const [installed, setInstalled] = useState(true);
  const [ios, setIos] = useState(false);
  const [deferred, setDeferred] = useState<BIPEvent | null>(null);
  const [notif, setNotif] = useState<"unsupported" | "default" | "granted" | "denied">("unsupported");
  const [hidden, setHidden] = useState(false);

  useEffect(() => {
    if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(() => {});
    const standalone = window.matchMedia("(display-mode: standalone)").matches || (navigator as any).standalone === true;
    setInstalled(standalone);
    setIos(/iphone|ipad|ipod/i.test(navigator.userAgent));
    if ("Notification" in window && "PushManager" in window && process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY) {
      setNotif(Notification.permission as any);
    }
    setHidden(localStorage.getItem("8brns-setup-hidden") === "1");
    const onPrompt = (e: Event) => { e.preventDefault(); setDeferred(e as BIPEvent); };
    window.addEventListener("beforeinstallprompt", onPrompt);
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

  const showInstall = !installed;
  // Sur iPhone, les notifications ne marchent qu'une fois l'app installée sur l'écran d'accueil.
  const showNotif = notif === "default" && (installed || !ios);
  if (hidden || (!showInstall && !showNotif)) return null;

  return (
    <div className="card stack" style={{ gap: 10, border: "2px solid #111" }}>
      {showInstall && (
        <>
          <b>Installe l'app sur ton téléphone</b>
          {deferred ? (
            <button className="btn" onClick={() => deferred.prompt().then(() => setDeferred(null))}>Ajouter à l'écran d'accueil</button>
          ) : ios ? (
            <p className="small">Dans Safari, touche le bouton <b>Partager</b> (carré avec une flèche), puis <b>Sur l'écran d'accueil</b>.</p>
          ) : (
            <p className="small">Dans le menu de ton navigateur, choisis <b>Installer l'application</b> ou <b>Ajouter à l'écran d'accueil</b>.</p>
          )}
        </>
      )}
      {showNotif && (
        <>
          <b>Sois prévenu·e à chaque vente</b>
          <button className="btn accent" onClick={enableNotifications}>Activer les notifications</button>
        </>
      )}
      <button className="btn ghost small" onClick={() => { localStorage.setItem("8brns-setup-hidden", "1"); setHidden(true); }}>Plus tard</button>
    </div>
  );
}
