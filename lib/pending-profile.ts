// Signup collects name/zip/library cards before the user has a session
// (email must be confirmed first), so we park them in localStorage and
// apply them on the first authenticated page view (ProfileBootstrap).

export type PendingCard = { libraryId: string; cardNumber: string };

export type PendingProfile = {
  firstName: string;
  zip: string;
  cards: PendingCard[];
};

const KEY = "mpp_pending_profile";

export function savePendingProfile(p: PendingProfile) {
  localStorage.setItem(KEY, JSON.stringify(p));
}

export function takePendingProfile(): PendingProfile | null {
  const raw = localStorage.getItem(KEY);
  if (!raw) return null;
  localStorage.removeItem(KEY);
  try {
    return JSON.parse(raw) as PendingProfile;
  } catch {
    return null;
  }
}
