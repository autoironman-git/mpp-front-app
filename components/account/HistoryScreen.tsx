"use client";

import posthog from "posthog-js";
import * as Sentry from "@sentry/nextjs";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { createClient } from "@/lib/supabase/client";
import { useMyBookings, type MyBooking } from "@/lib/data";
import { METHOD, methodKey, offerLabel, shortDate } from "@/lib/logic";

// 1:1 port of the Booking history screen (MuseumPapa.dc.html L502-530)
// and the delete-confirm modal (L712-722).

export default function HistoryScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { data: bookings } = useMyBookings();
  const [toDelete, setToDelete] = useState<MyBooking | null>(null);

  async function confirmDelete() {
    if (!toDelete) return;
    const supabase = createClient();
    const { error } = await supabase
      .schema("app")
      .from("customer_booking")
      .delete()
      .eq("id", toDelete.id);
    if (error) Sentry.captureException(error);
    else posthog.capture("booking_deleted", { id: toDelete.id });
    queryClient.invalidateQueries({ queryKey: ["my-bookings"] });
    setToDelete(null);
  }

  const rows = bookings ?? [];

  return (
    <div className="mp-screen-bg" style={{ margin: "0 auto", display: "flex", minHeight: "100dvh", width: "100%", maxWidth: 440, flexDirection: "column" }}>
      <header className="mp-glass" style={{ position: "sticky", top: 0, zIndex: 20, display: "flex", alignItems: "center", gap: 12, borderBottom: "1px solid #eadccb", padding: "12px 10px" }}>
        <button onClick={() => router.push("/account")} aria-label="Back" style={{ display: "flex", height: 36, width: 36, alignItems: "center", justifyContent: "center", borderRadius: 9999, background: "#fff", color: "#294d40" }}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="m15 18-6-6 6-6" /></svg>
        </button>
        <h1 style={{ margin: 0, fontFamily: "var(--font-display)", fontSize: 18, fontWeight: 600 }}>Booking history</h1>
      </header>
      <main style={{ flex: 1, padding: "12px 10px 40px" }}>
        {rows.length === 0 && (
          <p style={{ padding: "64px 16px", textAlign: "center", fontSize: 13, color: "#9aa79f" }}>
            No bookings yet.
          </p>
        )}
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          {rows.map((h) => {
            const m = METHOD[methodKey(h.pass_form)];
            const place = h.branch_name
              ? `${h.library_name} · ${h.branch_name}`
              : (h.library_name ?? "");
            return (
              <div key={h.id} style={{ display: "flex", alignItems: "flex-start", gap: 8, borderRadius: 12, border: "1px solid #ece2d6", background: "#fff", padding: "12px 14px" }}>
                <div style={{ minWidth: 0, flex: 1 }}>
                  <h3 style={{ margin: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", fontSize: 15, fontWeight: 600, color: "#294d40" }}>
                    {h.attraction_name}
                  </h3>
                  <div style={{ marginTop: 6, display: "flex", flexWrap: "wrap", alignItems: "center", columnGap: 8, rowGap: 4 }}>
                    <span style={{ flexShrink: 0, whiteSpace: "nowrap", borderRadius: 3, border: "0.5px solid " + m.border, padding: "2px 4px", fontSize: 12, fontWeight: 400, lineHeight: 1, color: m.text, backgroundColor: m.border + "0D", display: "inline-block" }}>
                      {m.tag}
                    </span>
                    <span style={{ fontSize: 14, fontWeight: 700, color: "#294d40" }}>
                      {offerLabel(h.offer_summary ?? undefined)}
                    </span>
                    {h.visit_date && (
                      <span style={{ fontSize: 12, color: "#8a8078" }}>· {shortDate(h.visit_date)}</span>
                    )}
                  </div>
                  <p style={{ margin: "4px 0 0", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", fontSize: 12, color: "#9aa79f" }}>
                    {place}
                  </p>
                </div>
                <button onClick={() => setToDelete(h)} aria-label="Delete booking" style={{ display: "grid", height: 32, width: 32, flexShrink: 0, placeItems: "center", borderRadius: 9999, color: "#9aa79f" }}>
                  <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M3 6h18M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
                  </svg>
                </button>
              </div>
            );
          })}
        </div>
      </main>

      {toDelete && (
        <div style={{ position: "fixed", inset: 0, zIndex: 95, display: "flex", alignItems: "center", justifyContent: "center", padding: "0 24px", animation: "mpFade .2s ease" }}>
          <div onClick={() => setToDelete(null)} style={{ position: "absolute", inset: 0, background: "rgba(8,22,16,.72)" }} />
          <div style={{ position: "relative", width: "100%", maxWidth: 360, borderRadius: 20, background: "#fff", padding: "24px 20px 20px", textAlign: "center", boxShadow: "0 10px 40px -12px rgba(20,30,20,.4)", animation: "mpPop .28s cubic-bezier(.22,1,.36,1)" }}>
            <h4 style={{ margin: 0, fontFamily: "var(--font-display)", fontSize: 19, fontWeight: 700, color: "#294d40" }}>
              Delete this booking?
            </h4>
            <p style={{ margin: "6px auto 0", maxWidth: 290, fontSize: 13, lineHeight: 1.625, color: "#4c6357" }}>
              It will be removed from your history. This can&apos;t be undone.
            </p>
            <button onClick={() => setToDelete(null)} style={{ marginTop: 16, width: "100%", borderRadius: 12, background: "#0F6E56", padding: "12px 0", fontSize: 15, fontWeight: 700, color: "#fff" }}>
              Cancel
            </button>
            <button onClick={confirmDelete} style={{ marginTop: 8, width: "100%", padding: "8px 0", fontSize: 13, fontWeight: 600, color: "#b3261e" }}>
              Delete
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
