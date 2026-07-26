"use client";

import posthog from "posthog-js";
import * as Sentry from "@sentry/nextjs";
import { useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { createClient } from "@/lib/supabase/client";
import type { MyCard } from "@/lib/data";
import {
  bookingUrl,
  capacityText,
  METHOD,
  methodKey,
  offerLabel,
  shareApp,
  shortDate,
  type Attraction,
  type BuyBox,
  type PickupLoc,
} from "@/lib/logic";

// 1:1 port of the booking bottom sheet (MuseumPapa.dc.html L576-639),
// outcome modal (L670-710) and toast (L724-728).

export type BookingCtx = { box: BuyBox; attr: Attraction; date: string | null };

type Draft = {
  attr: Attraction;
  box: BuyBox;
  loc: PickupLoc;
  date: string | null;
};

function MethodIcon({ k }: { k: "email" | "pickup" | "pickup_return" }) {
  if (k === "email")
    return (
      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <rect x="3" y="5" width="18" height="14" rx="2" />
        <path d="m3 7 9 6 9-6" />
      </svg>
    );
  if (k === "pickup_return")
    return (
      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="m17 2 4 4-4 4" />
        <path d="M3 11V9a4 4 0 0 1 4-4h14" />
        <path d="m7 22-4-4 4-4" />
        <path d="M21 13v2a4 4 0 0 1-4 4H3" />
      </svg>
    );
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M6 2 3 6v13a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z" />
      <path d="M3 6h18" />
      <path d="M16 10a4 4 0 0 1-8 0" />
    </svg>
  );
}

export default function BookingFlow({
  booking,
  cards,
  onClose,
  onAddCard,
}: {
  booking: BookingCtx | null;
  cards: MyCard[];
  onClose: () => void;
  onAddCard: () => void;
}) {
  const [pickupKey, setPickupKey] = useState<string | null>(null);
  const [cardId, setCardId] = useState<string | null>(null);
  const [pickOpen, setPickOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [outcome, setOutcome] = useState<Draft | null>(null);
  const [outcomeScreen, setOutcomeScreen] = useState<"ask" | "share" | "feedback">("ask");
  const [feedbackText, setFeedbackText] = useState("");
  const [toast, setToast] = useState("");
  const bookT = useRef<ReturnType<typeof setTimeout> | null>(null);
  const queryClient = useQueryClient();

  useEffect(() => {
    if (!booking) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- sheet state reset when a new booking opens
    setPickupKey(booking.box.nearest.branchId ?? booking.box.nearest.libId);
    setCardId(cards.find((c) => c.library_id === booking.box.nearest.libId)?.id ?? null);
    setPickOpen(false);
    setCopied(false);
    posthog.capture("booking_sheet_opened", {
      slug: booking.attr.slug,
      pass_form: booking.box.form,
    });
  }, [booking, cards]);

  function showToast(msg: string) {
    setToast(msg);
    setTimeout(() => setToast(""), 2200);
  }

  async function saveBooking(draft: Draft) {
    const supabase = createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user || !draft.date) return;
    const { error } = await supabase.schema("app").from("customer_booking").insert({
      customer_id: user.id,
      attraction_id: draft.attr.id,
      pass_id: draft.loc.pass.id,
      attraction_name: draft.attr.name,
      offer_summary: draft.box.summary ?? null,
      pass_form: draft.box.form,
      library_name: draft.loc.libName,
      branch_name: draft.loc.branchName ?? null,
      visit_date: draft.date,
    });
    if (error) Sentry.captureException(error);
    else queryClient.invalidateQueries({ queryKey: ["my-bookings"] });
  }

  if (!booking && !outcome && !toast) return null;

  const bk = booking;
  const box = bk?.box;
  const key = box ? methodKey(box.form) : "email";
  const m = box ? METHOD[key] : METHOD.email;
  const loc =
    box?.pickupLocations.find((l) => (l.branchId ?? l.libId) === pickupKey) ?? box?.nearest;
  const pickOptions = box
    ? [...box.pickupLocations].sort((a, b) => (a.distance ?? 9999) - (b.distance ?? 9999))
    : [];
  const selectedCard = cards.find((c) => c.id === cardId) ?? null;
  const barcode = (selectedCard?.card_number || "").trim();

  function bsBook() {
    if (!bk || !loc) return;
    const url = bookingUrl(loc.pass, bk.date);
    const draft: Draft = { attr: bk.attr, box: bk.box, loc, date: bk.date };
    posthog.capture("booking_redirected", {
      slug: bk.attr.slug,
      pass_form: bk.box.form,
      library: loc.libName,
      has_barcode: !!barcode,
    });
    const finish = () => {
      if (url) window.open(url, "_blank");
      setCopied(false);
      onClose();
      setOutcome(draft);
      setOutcomeScreen("ask");
      setFeedbackText("");
    };
    if (barcode) {
      if (navigator.clipboard) navigator.clipboard.writeText(barcode).catch(() => {});
      setCopied(true);
      if (bookT.current) clearTimeout(bookT.current);
      bookT.current = setTimeout(finish, 450);
    } else finish();
  }

  return (
    <>
      {bk && box && loc && (
        <div style={{ position: "fixed", inset: 0, zIndex: 50, display: "flex", alignItems: "flex-end", justifyContent: "center", animation: "mpFade .2s ease" }}>
          <div onClick={onClose} style={{ position: "absolute", inset: 0, background: "rgba(10,30,22,.4)" }} />
          <div style={{ position: "relative", maxHeight: "92dvh", width: "100%", maxWidth: 440, overflowY: "auto", borderTopLeftRadius: 20, borderTopRightRadius: 20, background: "#fff", padding: "2px 20px 22px", animation: "mpSlideUp .32s cubic-bezier(.22,1,.36,1)" }}>
            <div style={{ margin: "10px auto", height: 4, width: 40, borderRadius: 9999, background: "#e5decf" }} />
            <div style={{ marginTop: 4, position: "relative", display: "flex", overflow: "hidden", borderRadius: 10, background: "#fff", boxShadow: "0 1px 2px rgba(60,50,30,.05),0 0 0 .5px #E3DDD0" }}>
              <div style={{ width: 6, flexShrink: 0, background: m.band }} />
              <div style={{ minWidth: 0, flex: 1, padding: "12px 16px" }}>
                <div style={{ marginBottom: 8, display: "flex", alignItems: "center", gap: 14, fontSize: 13, fontWeight: 500, textTransform: "uppercase", letterSpacing: ".04em" }}>
                  <span style={{ display: "inline-flex", alignItems: "center", gap: 6, color: m.text }}>
                    <MethodIcon k={key} />
                    {m.word}
                  </span>
                  {bk.date && (
                    <span style={{ display: "inline-flex", alignItems: "center", gap: 4, color: "#8a8078" }}>
                      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <rect x="3" y="4" width="18" height="18" rx="2" />
                        <path d="M16 2v4M8 2v4M3 10h18" />
                      </svg>
                      {shortDate(bk.date)}
                    </span>
                  )}
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <span style={{ minWidth: 0, flex: 1, overflowWrap: "break-word", fontSize: 15, fontWeight: 600, lineHeight: 1.375, color: "#26221a" }}>
                    {loc.branchName ? `${loc.libName} · ${loc.branchName}` : loc.libName}
                  </span>
                  {pickOptions.length > 1 && (
                    <button
                      onClick={() => setPickOpen(!pickOpen)}
                      style={{ flexShrink: 0, display: "inline-flex", alignItems: "center", gap: 2, borderRadius: 9999, border: "1px solid #e5decf", background: "#fff", padding: "4px 10px", fontSize: 11, fontWeight: 600, color: "#0F6E56" }}
                    >
                      Change library
                      <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" style={{ transition: "transform .15s", transform: pickOpen ? "rotate(180deg)" : "none" }}>
                        <path d="m6 9 6 6 6-6" />
                      </svg>
                    </button>
                  )}
                </div>
                {key !== "email" && loc.distance != null && (
                  <div style={{ marginTop: 2, fontSize: 12, color: "#8a8078" }}>
                    {loc.town ? loc.town + ", " : ""}
                    {loc.distance} mi away
                  </div>
                )}
                <div style={{ marginTop: 10, display: "flex", alignItems: "baseline", gap: 6, borderTop: "1px dashed #e5decf", paddingTop: 10 }}>
                  <span style={{ fontSize: 20, fontWeight: 700, color: "#294d40", fontVariantNumeric: "tabular-nums" }}>
                    {offerLabel(box.summary)}
                  </span>
                  {capacityText(loc.pass) && (
                    <span style={{ marginLeft: "auto", fontSize: 12, color: "#8a8078" }}>
                      {capacityText(loc.pass)}
                    </span>
                  )}
                </div>
              </div>
            </div>

            {pickOpen && (
              <div style={{ marginTop: 8, overflow: "hidden", borderRadius: 12, border: "1px solid #e5decf", background: "#fff", boxShadow: "0 10px 26px -18px rgba(120,80,40,.28)" }}>
                {pickOptions.map((o) => {
                  const k = o.branchId ?? o.libId;
                  const cur = k === pickupKey;
                  return (
                    <button
                      key={k}
                      onClick={() => {
                        setPickupKey(k);
                        setCardId(cards.find((c) => c.library_id === o.libId)?.id ?? null);
                        setPickOpen(false);
                        posthog.capture("booking_branch_changed", { library: o.libName });
                      }}
                      style={{ display: "flex", width: "100%", alignItems: "center", justifyContent: "space-between", gap: 8, padding: "10px 14px", textAlign: "left", background: cur ? "rgba(15,110,86,.07)" : "#fff" }}
                    >
                      <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", fontSize: 14, fontWeight: 500, color: "#294d40" }}>
                        {o.branchName ?? o.libName}
                      </span>
                      {o.distance != null && (
                        <span style={{ flexShrink: 0, fontSize: 12, color: "#8a8078", fontVariantNumeric: "tabular-nums" }}>
                          {o.distance} mi
                        </span>
                      )}
                    </button>
                  );
                })}
                {pickOptions.some((l) => l.branchId) && (
                  <p style={{ margin: 0, borderTop: "1px solid #e5decf", padding: "8px 14px", fontSize: 11, lineHeight: 1.4, color: "#8a8078" }}>
                    Availability is system-wide — confirm the branch has it on the library site.
                  </p>
                )}
              </div>
            )}

            <div style={{ margin: "16px 0", borderTop: "1px solid #e5decf" }} />
            <h4 style={{ margin: "0 0 10px", fontFamily: "var(--font-display)", fontSize: 18, fontWeight: 600, color: "#294d40" }}>
              Choose a card to book your pass
            </h4>
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              {cards.map((cd) => {
                const selCard = cd.id === cardId;
                const lib = box.pickupLocations.find((l) => l.libId === cd.library_id);
                const dim = !selCard && !lib;
                const bc = (cd.card_number || "").trim();
                return (
                  <button
                    key={cd.id}
                    onClick={() => {
                      setCardId(cd.id);
                      posthog.capture("booking_card_selected", { library_id: cd.library_id });
                    }}
                    style={{ display: "flex", width: "100%", alignItems: "center", gap: 12, borderRadius: 12, border: selCard ? "1px solid #0F6E56" : "1px solid #e5decf", background: selCard ? "rgba(15,110,86,.06)" : "#fff", padding: "10px 12px", textAlign: "left", opacity: dim ? 0.55 : 1, transition: "all .15s" }}
                  >
                    <span style={{ display: "grid", height: 40, width: 48, flexShrink: 0, placeItems: "center", borderRadius: 7, background: selCard ? "rgba(15,110,86,.08)" : "rgba(0,0,0,.05)" }}>
                      <svg width="24" height="17" viewBox="0 0 24 17" fill="none">
                        <rect x="0.8" y="0.8" width="22.4" height="15.4" rx="2.4" stroke={selCard ? "#0F6E56" : "#9a958b"} strokeWidth="1.4" />
                        <rect x="0.8" y="4" width="22.4" height="2.6" fill={selCard ? "#0F6E56" : "#9a958b"} />
                        <line x1="4" y1="11.5" x2="12" y2="11.5" stroke={selCard ? "#0F6E56" : "#9a958b"} strokeWidth="1.4" strokeLinecap="round" />
                      </svg>
                    </span>
                    <span style={{ minWidth: 0, flex: 1 }}>
                      <span style={{ display: "block", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", fontSize: 14, fontWeight: 600, color: "#294d40" }}>
                        {(lib?.town || lib?.libName || cd.library_id) + " Library Card"}
                      </span>
                      {selCard && (
                        <span style={{ display: "block", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", fontSize: 12, color: "#8a8078" }}>
                          {bc ? `•••• ${bc.slice(-4)}` : "Add your number to book faster"}
                        </span>
                      )}
                    </span>
                    {selCard && !bc && (
                      <span
                        onClick={(e) => {
                          e.stopPropagation();
                          onClose();
                          onAddCard();
                        }}
                        style={{ flexShrink: 0, padding: "0 6px", fontSize: 14, fontWeight: 700, color: "#c2691a" }}
                      >
                        Add
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
            <button
              onClick={bsBook}
              style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", flexShrink: 0, borderRadius: 10, fontWeight: 500, color: "#fff", padding: "12px 16px", fontSize: 15, backgroundImage: "linear-gradient(180deg,#178a6b 0%,#0f6e56 100%)", boxShadow: "0 2px 8px rgba(15,110,86,0.28), inset 0 1px 0 rgba(255,255,255,0.18)", transition: "transform .1s", width: "100%", marginTop: 16 }}
            >
              {copied ? "Copied ✓ — opening site…" : barcode ? "Copy card number & book" : "Book on the library site"}
            </button>
          </div>
        </div>
      )}

      {outcome && (
        <div style={{ position: "fixed", inset: 0, zIndex: 90, display: "flex", alignItems: "center", justifyContent: "center", padding: "0 24px", animation: "mpFade .2s ease" }}>
          <div onClick={() => setOutcome(null)} style={{ position: "absolute", inset: 0, background: "rgba(8,22,16,.72)" }} />
          <div style={{ position: "relative", width: "100%", maxWidth: 360, borderRadius: 20, background: "#fff", padding: "24px 20px 20px", boxShadow: "0 10px 40px -12px rgba(20,30,20,.4)", animation: "mpPop .28s cubic-bezier(.22,1,.36,1)" }}>
            <button onClick={() => setOutcome(null)} aria-label="Close" style={{ position: "absolute", right: 10, top: 10, display: "grid", height: 32, width: 32, placeItems: "center", borderRadius: 9999, fontSize: 15, color: "#9aa79f" }}>
              ✕
            </button>
            {outcomeScreen === "ask" && (
              <div style={{ textAlign: "center" }}>
                <div style={{ margin: "0 auto 12px", display: "grid", height: 56, width: 56, placeItems: "center", borderRadius: 9999, background: "rgba(15,110,86,.1)", fontSize: 28 }}>
                  🎟️
                </div>
                <h4 style={{ margin: 0, fontFamily: "var(--font-display)", fontSize: 19, fontWeight: 700, lineHeight: 1.375, color: "#294d40" }}>
                  Did you book your pass successfully?
                </h4>
                <button
                  onClick={() => {
                    posthog.capture("booking_outcome_yes", { slug: outcome.attr.slug });
                    saveBooking(outcome);
                    setOutcomeScreen("share");
                  }}
                  style={{ marginTop: 16, width: "100%", borderRadius: 12, background: "#0F6E56", padding: "12px 0", fontSize: 15, fontWeight: 700, color: "#fff" }}
                >
                  Yes, I&apos;m booked
                </button>
                <button
                  onClick={() => {
                    posthog.capture("booking_outcome_no", { slug: outcome.attr.slug });
                    setOutcomeScreen("feedback");
                  }}
                  style={{ marginTop: 8, width: "100%", padding: "8px 0", fontSize: 13, fontWeight: 600, color: "#9aa79f" }}
                >
                  No, it didn&apos;t work
                </button>
              </div>
            )}
            {outcomeScreen === "share" && (
              <div style={{ textAlign: "center" }}>
                <div style={{ margin: "0 auto 12px", display: "inline-flex", alignItems: "center", gap: 6, borderRadius: 9999, background: "rgba(15,110,86,.08)", padding: "6px 12px", fontSize: 12, fontWeight: 500, color: "#0F6E56" }}>
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M20 6 9 17l-5-5" />
                  </svg>
                  Saved to your account · Booking history
                </div>
                <div style={{ margin: "0 auto 12px", display: "grid", height: 56, width: 56, placeItems: "center", borderRadius: 9999, background: "rgba(15,110,86,.1)", fontSize: 30 }}>
                  💛
                </div>
                <h4 style={{ margin: 0, fontFamily: "var(--font-display)", fontSize: 19, fontWeight: 700, color: "#294d40" }}>
                  Enjoyed booking with us?
                </h4>
                <p style={{ margin: "6px auto 0", maxWidth: 290, fontSize: 13, lineHeight: 1.625, color: "#4c6357" }}>
                  Help a friend save at museums too.
                </p>
                <button
                  onClick={() => {
                    posthog.capture("share_clicked", { context: "booking_outcome" });
                    shareApp(outcome.attr.name);
                    setOutcome(null);
                  }}
                  style={{ marginTop: 16, display: "flex", width: "100%", alignItems: "center", justifyContent: "center", gap: 8, borderRadius: 12, background: "#0F6E56", padding: "12px 0", fontSize: 15, fontWeight: 700, color: "#fff" }}
                >
                  <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <circle cx="18" cy="5" r="3" />
                    <circle cx="6" cy="12" r="3" />
                    <circle cx="18" cy="19" r="3" />
                    <path d="M8.6 13.5l6.8 4M15.4 6.5l-6.8 4" />
                  </svg>
                  Share MuseumPapa
                </button>
              </div>
            )}
            {outcomeScreen === "feedback" && (
              <div>
                <h4 style={{ margin: 0, fontFamily: "var(--font-display)", fontSize: 19, fontWeight: 700, lineHeight: 1.375, color: "#294d40" }}>
                  Tell us what went wrong so we can improve
                </h4>
                <textarea
                  value={feedbackText}
                  onChange={(e) => setFeedbackText(e.target.value)}
                  rows={4}
                  style={{ marginTop: 12, width: "100%", boxSizing: "border-box", resize: "none", borderRadius: 12, border: "1px solid #e5decf", background: "#fff", padding: "10px 12px", fontSize: 14, color: "#294d40", outline: "none" }}
                />
                <div style={{ marginTop: 12, display: "flex", gap: 12 }}>
                  <button onClick={() => setOutcome(null)} style={{ flex: 1, borderRadius: 12, border: "1px solid #e5decf", background: "#fff", padding: "10px 0", fontSize: 14, fontWeight: 600, color: "#4c6357" }}>
                    Not now
                  </button>
                  <button
                    onClick={() => {
                      if (!feedbackText.trim()) return;
                      posthog.capture("booking_feedback_submitted", {
                        slug: outcome.attr.slug,
                        pass_form: outcome.box.form,
                        library: outcome.loc.libName,
                        feedback: feedbackText.trim(),
                      });
                      setOutcome(null);
                      setFeedbackText("");
                      showToast("Thanks for helping us improve");
                    }}
                    style={{ flex: 1, borderRadius: 12, background: "#0F6E56", padding: "10px 0", fontSize: 14, fontWeight: 700, color: "#fff", transition: "opacity .15s", opacity: feedbackText.trim() ? 1 : 0.4 }}
                  >
                    Submit
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {toast && (
        <div style={{ pointerEvents: "none", position: "fixed", left: 0, right: 0, top: 64, zIndex: 100, display: "flex", justifyContent: "center", padding: "0 24px" }}>
          <div style={{ borderRadius: 9999, background: "rgba(41,77,64,.95)", padding: "8px 16px", fontSize: 13, fontWeight: 500, color: "#fff", boxShadow: "0 8px 24px -8px rgba(20,30,20,.5)" }}>
            {toast}
          </div>
        </div>
      )}
    </>
  );
}
