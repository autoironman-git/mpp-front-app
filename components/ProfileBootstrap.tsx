"use client";

import { useEffect } from "react";
import * as Sentry from "@sentry/nextjs";
import posthog from "posthog-js";
import { createClient } from "@/lib/supabase/client";
import { takePendingProfile } from "@/lib/pending-profile";

// Runs once per authenticated page load: identifies the user for
// analytics, ensures the app.customer row exists, and applies any
// profile/cards captured during signup.
export default function ProfileBootstrap() {
  useEffect(() => {
    const supabase = createClient();
    (async () => {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) return;

      posthog.identify(user.id);
      Sentry.setUser({ id: user.id });

      const pending = takePendingProfile();
      const zip = pending?.zip ?? (user.user_metadata?.zip as string | undefined);

      const { error } = await supabase
        .schema("app")
        .from("customer")
        .upsert({ id: user.id, email: user.email, zip });
      if (error) Sentry.captureException(error);

      if (pending?.cards.length) {
        // customer_card stores the customer's own library membership
        // (card_id stays null — it links shared system cards only).
        const rows = pending.cards.map((c) => ({
          customer_id: user.id,
          library_id: c.libraryId,
          card_number: c.cardNumber || null,
          relation: "owner",
        }));
        const { error: cardErr } = await supabase
          .schema("app")
          .from("customer_card")
          .insert(rows);
        if (cardErr) Sentry.captureException(cardErr);
        else
          posthog.capture("signup_cards_applied", { count: rows.length });
      }
    })();
  }, []);

  return null;
}
