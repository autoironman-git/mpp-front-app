"use client";

import * as Sentry from "@sentry/nextjs";
import { createClient } from "@/lib/supabase/client";
import type { PendingCard } from "@/lib/pending-profile";
import type { MyCard } from "@/lib/data";

// Replace the customer's saved cards with the picker result.
// Tiny per-user table — delete-and-reinsert is the simplest correct sync.
export async function syncCards(picked: PendingCard[]) {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return;
  const { error: delErr } = await supabase
    .schema("app")
    .from("customer_card")
    .delete()
    .eq("customer_id", user.id);
  if (delErr) {
    Sentry.captureException(delErr);
    return;
  }
  if (picked.length) {
    const { error } = await supabase.schema("app").from("customer_card").insert(
      picked.map((c) => ({
        customer_id: user.id,
        library_id: c.libraryId,
        card_number: c.cardNumber.trim() || null,
        relation: "owner",
      })),
    );
    if (error) Sentry.captureException(error);
  }
}

export function cardsToPicker(cards: MyCard[]): PendingCard[] {
  return cards.map((c) => ({
    libraryId: c.library_id,
    cardNumber: c.card_number ?? "",
  }));
}
