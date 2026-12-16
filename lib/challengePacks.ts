/** Séries de défis prêtes à ajouter en un clic depuis le back-office (/admin/defis). */
export type PackChallenge = { title: string; description: string; reward_points: number };
export type ChallengePack = { key: string; title: string; intro: string; challenges: PackChallenge[] };

export const CHALLENGE_PACKS: ChallengePack[] = [
  {
    key: "visibilite-2026-12-14",
    title: "Semaine visibilité réseaux (14 décembre)",
    intro: "9 petits défis faciles pour faire voir le 8 sur les réseaux. Preuve : une capture d'écran d'une publication de cette semaine, validée par toi.",
    challenges: [
      { title: "Story en tenue 8BRNS", description: "Une story où tu portes ta tenue 8BRNS, avec le compte 8BRNS identifié.", reward_points: 20 },
      { title: "Repartage un post 8BRNS", description: "Repartage en story le dernier post publié par 8BRNS cette semaine (les anciens posts ne comptent pas), avec un mot à toi dessus.", reward_points: 20 },
      { title: "Ton code en story", description: "Une story qui présente ton code promo (-10 % pour ta communauté), avec le lien vers 8bornes.com.", reward_points: 20 },
      { title: "Ton code dans ta bio", description: "Ajoute ton code 8BRNS et le compte 8BRNS dans ta bio Instagram ou TikTok.", reward_points: 30 },
      { title: "Sondage ou question en story", description: "Une story avec un sondage ou une boîte à questions sur ta tenue 8BRNS (couleur préférée, ce que tu portes à la compète…).", reward_points: 30 },
      { title: "Post photo en 8BRNS", description: "Une photo dans ton feed en tenue 8BRNS, avec #team8brns et le compte 8BRNS identifié.", reward_points: 40 },
      { title: "3 stories dans la semaine", description: "3 stories différentes cette semaine où on voit 8BRNS. Envoie les 3 captures (tu peux les ajouter une par une).", reward_points: 50 },
      { title: "Reel à l'entraînement", description: "Un reel ou un TikTok de ta séance en tenue 8BRNS, avec le compte 8BRNS identifié.", reward_points: 60 },
      { title: "Reel « Prépare ta séance »", description: "Un reel ou TikTok « get ready with me » : tu prépares ton sac et ta tenue 8BRNS avant l'entraînement ou la compète.", reward_points: 80 },
    ],
  },
];
