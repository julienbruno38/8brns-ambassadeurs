const MESSAGES: Record<string, string> = {
  champs: "Remplis ton nom, ton e-mail et un code d'au moins 4 caractères.",
  lien: "Ce lien d'invitation a expiré ou a déjà été utilisé.",
  doublon: "Cet e-mail ou ce code est déjà utilisé.",
  inconnue: "Une erreur est survenue, réessaie.",
};

export function FormErrors({ code }: { code?: string }) {
  if (!code || !MESSAGES[code]) return null;
  return <div className="error">{MESSAGES[code]}</div>;
}
