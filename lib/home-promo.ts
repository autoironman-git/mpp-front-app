export type HomePromoVariant = "addcard" | "share";

export function homePromoDismissalKey(today: string): string {
  return `mp_home_promo_v2_dismissed_${today}`;
}

export function getHomePromo({
  cardCount,
  dataReady,
  dismissed,
}: {
  cardCount: number | null;
  dataReady: boolean;
  dismissed: boolean;
}): HomePromoVariant | null {
  if (cardCount == null || !dataReady || dismissed) return null;
  return cardCount === 0 ? "addcard" : "share";
}
