const MESSAGES: Record<string, string> = {
  champs: "Remplis ton prénom, ton nom, ton e-mail, ta date de naissance, au moins un réseau social et ta présentation.",
  age: "Vérifie ta date de naissance.",
  lien: "Ce lien d'invitation a expiré ou a déjà été utilisé.",
  doublon: "Une candidature existe déjà avec cet e-mail.",
  inconnue: "Une erreur est survenue, réessaie.",
};

export function FormErrors({ code }: { code?: string }) {
  if (!code || !MESSAGES[code]) return null;
  return <div className="error">{MESSAGES[code]}</div>;
}
