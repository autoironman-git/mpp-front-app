"use client";

import { useQuery } from "@tanstack/react-query";
import posthog from "posthog-js";
import { useState } from "react";
import type { PendingCard } from "@/lib/pending-profile";

// 1:1 port of the "Library cards" screen (MuseumPapa.dc.html L533-565).

const MAX_CARDS = 3;

export default function CardPicker({
  title,
  initial,
  onConfirm,
  onCancel,
}: {
  title: string;
  initial: PendingCard[];
  onConfirm: (cards: PendingCard[]) => void;
  onCancel: () => void;
}) {
  const [q, setQ] = useState("");
  const [picked, setPicked] = useState<PendingCard[]>(initial);
  const [toast, setToast] = useState("");

  const { data: libraries } = useQuery({
    queryKey: ["libraries"],
    queryFn: async () => {
      // Via /api/libraries: at signup there is no session yet and anon
      // has no RLS access to mpp.library.
      const res = await fetch("/api/libraries");
      if (!res.ok) throw new Error("libraries fetch failed");
      return (await res.json()) as { id: string; name: string; town: string }[];
    },
  });

  const query = q.trim().toLowerCase();
  const libs = (libraries ?? [])
    .slice()
    .sort((a, b) => a.town.localeCompare(b.town))
    .filter((l) => !query || l.town.toLowerCase().includes(query));

  function showToast(msg: string) {
    setToast(msg);
    setTimeout(() => setToast(""), 2200);
  }

  function toggle(libraryId: string) {
    const existing = picked.find((c) => c.libraryId === libraryId);
    if (existing) {
      setPicked(picked.filter((c) => c.libraryId !== libraryId));
      posthog.capture("card_removed", { library_id: libraryId });
    } else if (picked.length >= MAX_CARDS) {
      showToast(`You can add up to ${MAX_CARDS} library cards.`);
      posthog.capture("card_limit_hit");
    } else {
      setPicked([...picked, { libraryId, cardNumber: "" }]);
      posthog.capture("card_added", { library_id: libraryId });
    }
  }

  return (
    <div className="mp-screen-bg" style={{ position: "fixed", inset: 0, zIndex: 50, margin: "0 auto", display: "flex", width: "100%", maxWidth: 440, flexDirection: "column", overflowY: "auto" }}>
      <header className="mp-glass" style={{ position: "sticky", top: 0, zIndex: 20, display: "flex", alignItems: "center", gap: 12, borderBottom: "1px solid #eadccb", padding: "12px 10px" }}>
        <button onClick={onCancel} aria-label="Back" style={{ display: "flex", height: 36, width: 36, alignItems: "center", justifyContent: "center", borderRadius: 9999, background: "#fff", color: "#294d40" }}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="m15 18-6-6 6-6" /></svg>
        </button>
        <h1 style={{ margin: 0, fontFamily: "var(--font-display)", fontSize: 18, fontWeight: 600 }}>{title}</h1>
      </header>
      <main style={{ flex: 1, padding: "16px 20px 112px" }}>
        <div style={{ margin: "0 auto", width: "100%", maxWidth: 400 }}>
          <p style={{ margin: 0, fontSize: 14, color: "#4c6357" }}>
            Pick the cards you have. Add a card number for faster booking.
          </p>
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search a town…"
            style={{ marginTop: 12, width: "100%", boxSizing: "border-box", borderRadius: 10, border: "1px solid #ece2d6", background: "#fff", padding: "10px 12px", fontSize: 14, color: "#294d40", outline: "none" }}
          />
          <div style={{ marginTop: 12, display: "flex", flexDirection: "column", gap: 6 }}>
            {libs.map((l) => {
              const sel = picked.find((c) => c.libraryId === l.id);
              const on = !!sel;
              return (
                <div key={l.id} style={{ display: "flex", minHeight: 48, alignItems: "center", gap: 8, borderRadius: 12, border: on ? "1px solid #0F6E56" : "1px solid #ece2d6", background: "#fff", padding: "0 8px 0 12px" }}>
                  <button onClick={() => toggle(l.id)} style={{ display: "flex", flexShrink: 0, alignItems: "center", gap: 10 }}>
                    <span style={{ display: "flex", height: 20, width: 20, alignItems: "center", justifyContent: "center", borderRadius: 6, fontSize: 12, fontWeight: 700, border: on ? "1px solid #0F6E56" : "1px solid #ece2d6", background: on ? "#0F6E56" : "transparent", color: on ? "#fff" : "transparent" }}>
                      ✓
                    </span>
                    <span style={{ width: 84, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", textAlign: "left", fontSize: 14, fontWeight: 600, color: "#294d40" }}>
                      {l.town}
                    </span>
                  </button>
                  {on && (
                    <input
                      value={sel.cardNumber}
                      onChange={(e) =>
                        setPicked(
                          picked.map((c) =>
                            c.libraryId === l.id ? { ...c, cardNumber: e.target.value } : c,
                          ),
                        )
                      }
                      placeholder="Card number (optional)"
                      inputMode="numeric"
                      autoComplete="off"
                      style={{ height: 36, minWidth: 0, flex: 1, boxSizing: "border-box", borderRadius: 10, border: "1px solid #ece2d6", background: "#fff", padding: "0 12px", fontSize: 14, color: "#294d40", outline: "none" }}
                    />
                  )}
                </div>
              );
            })}
            {libs.length === 0 && (
              <p style={{ padding: 16, textAlign: "center", fontSize: 12, color: "#9aa79f" }}>
                No matches.
              </p>
            )}
          </div>
        </div>
      </main>
      <div className="mp-glass" style={{ position: "fixed", left: 0, right: 0, bottom: 0, zIndex: 10, margin: "0 auto", maxWidth: 440, borderTop: "1px solid #eadccb", paddingBottom: 12 }}>
        <div style={{ margin: "0 auto", display: "flex", width: "100%", maxWidth: 400, gap: 12, padding: "12px 20px 0" }}>
          <button onClick={onCancel} style={{ flex: 1, borderRadius: 10, border: "1px solid #ece2d6", background: "#fff", padding: "12px 0", fontSize: 16, fontWeight: 600, color: "#4c6357" }}>
            Cancel
          </button>
          <button onClick={() => onConfirm(picked)} style={{ flex: 1, borderRadius: 10, background: "#0F6E56", padding: "12px 0", fontSize: 16, fontWeight: 700, color: "#fff" }}>
            Confirm{picked.length ? ` · ${picked.length}` : ""}
          </button>
        </div>
      </div>
      {toast && (
        <div style={{ pointerEvents: "none", position: "fixed", left: 0, right: 0, top: 64, zIndex: 100, display: "flex", justifyContent: "center", padding: "0 24px" }}>
          <div style={{ borderRadius: 9999, background: "rgba(41,77,64,.95)", padding: "8px 16px", fontSize: 13, fontWeight: 500, color: "#fff", boxShadow: "0 8px 24px -8px rgba(20,30,20,.5)" }}>
            {toast}
          </div>
        </div>
      )}
    </div>
  );
}
