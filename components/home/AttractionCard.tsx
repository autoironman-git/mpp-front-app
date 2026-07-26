"use client";

import posthog from "posthog-js";
import type { CSSProperties, MouseEvent } from "react";
import SmartImage from "@/components/SmartImage";
import {
  METHOD,
  methodKey,
  offerLabel,
  summarizeHours,
  audiencePrice,
  type MethodKey,
  type Row,
} from "@/lib/logic";

// 1:1 port of the Home attraction card (MuseumPapa.dc.html L211-283).

export type BubbleInfo = {
  top: number;
  left: number;
  phrase: string;
  place: string;
  meta: string;
};

const tagStyle = (m: (typeof METHOD)[MethodKey], isBtn: boolean): CSSProperties => ({
  flexShrink: 0,
  whiteSpace: "nowrap",
  borderRadius: 3,
  border: "0.5px solid " + m.border,
  padding: "2px 4px",
  fontSize: 12,
  fontWeight: 400,
  lineHeight: 1,
  color: m.text,
  backgroundColor: m.border + "0D",
  ...(isBtn
    ? { display: "inline-flex", alignItems: "center", gap: 1 }
    : { display: "inline-block" }),
});

const bookStyle = (disabled: boolean): CSSProperties => ({
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
  flexShrink: 0,
  borderRadius: 10,
  fontWeight: 500,
  color: "#fff",
  padding: "6px 14px",
  fontSize: 13,
  transition: "transform .1s",
  ...(disabled
    ? { backgroundColor: "#0f6e56", boxShadow: "none", opacity: 0.4, cursor: "default" }
    : {
        backgroundImage: "linear-gradient(180deg,#178a6b 0%,#0f6e56 100%)",
        boxShadow: "0 2px 8px rgba(15,110,86,0.28), inset 0 1px 0 rgba(255,255,255,0.18)",
      }),
});

const infoRow: CSSProperties = {
  display: "flex",
  alignItems: "center",
  gap: 6,
  fontSize: 12,
  color: "#4c6357",
};

export default function AttractionCard({
  row,
  unavailable,
  hasCards,
  freeElsewhere,
  liked,
  onLike,
  onBubble,
  onBook,
  onOpen,
}: {
  row: Row;
  unavailable: boolean;
  hasCards: boolean;
  // A library the user does NOT hold offers a FREE pass here — still worth
  // surfacing (e.g. Harvard MSC: most libraries -50%, BPL free).
  freeElsewhere: boolean;
  liked: boolean;
  onLike: () => void;
  onBubble: (b: BubbleInfo | null) => void;
  onBook: () => void;
  onOpen: () => void;
}) {
  const a = row.attr;
  const pick = hasCards ? row.pick : null;
  const box = pick?.box;

  const adultRaw = (a.prices || []).find((p) => p.audience === "adult")?.price;
  const adult = adultRaw != null && adultRaw > 0 ? adultRaw : null;
  const freeAttr = adultRaw === 0;
  const child = audiencePrice(a, "child");
  const hours = summarizeHours(a.hours);
  const req = a.reservation?.required;
  const resv =
    req === "timed_entry"
      ? "Reserve a time after pickup"
      : req === "recommended"
        ? "Reservation recommended"
        : null;
  const showPriceLine = freeAttr || adult != null || child != null;

  const m = box ? METHOD[methodKey(box.form)] : null;
  const key = box ? methodKey(box.form) : null;
  const isEmail = key === "email";

  function openBubble(e: MouseEvent<HTMLButtonElement>) {
    e.stopPropagation();
    if (!box) return;
    const r = e.currentTarget.getBoundingClientRect();
    const n = box.nearest;
    posthog.capture("pickup_bubble_opened", { slug: a.slug });
    onBubble({
      top: r.top - 8,
      left: r.left + r.width / 2,
      phrase: key === "pickup_return" ? "Pickup and return" : "Pickup",
      place: n.branchName ? `${n.libName} · ${n.branchName}` : n.libName,
      meta: [n.town, n.distance != null ? `${n.distance} mi away` : null]
        .filter(Boolean)
        .join(" · "),
    });
  }

  return (
    <div
      onClick={() => {
        posthog.capture("attraction_opened", { slug: a.slug });
        onOpen();
      }}
      style={{ display: "flex", cursor: "pointer", overflow: "hidden", borderRadius: 12, border: "1px solid #ece2d6", background: "#fff", boxShadow: "0 10px 26px -18px rgba(120,80,40,.28)", opacity: unavailable ? 0.9 : 1 }}
    >
      <div style={{ position: "relative", width: 104, flexShrink: 0, alignSelf: "stretch", background: "#ffe7d4" }}>
        <SmartImage local={a.hero_image_local} remote={a.hero_image} alt="" sizes="104px" />
        {unavailable && (
          <span style={{ position: "absolute", left: 0, top: 0, borderBottomRightRadius: 8, background: "#8a8078", padding: "2px 6px", fontSize: 9, fontWeight: 700, textTransform: "uppercase", letterSpacing: ".05em", color: "#fff" }}>
            No passes
          </span>
        )}
        <button
          onClick={(e) => {
            e.stopPropagation();
            onLike();
          }}
          aria-label="Like"
          style={{ position: "absolute", right: 6, top: 6 }}
        >
          <svg width="21" height="21" viewBox="0 0 24 24" style={{ filter: "drop-shadow(0 1px 2px rgba(0,0,0,0.4))" }}>
            <path
              d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"
              fill={liked ? "#e0556b" : "rgba(0,0,0,0.42)"}
              stroke="#ffffff"
              strokeWidth="1.6"
              strokeLinejoin="round"
            />
          </svg>
        </button>
      </div>

      <div style={{ display: "flex", minWidth: 0, flex: 1, flexDirection: "column", padding: "10px 8px 10px 12px" }}>
        <h3 style={{ margin: 0, overflowWrap: "break-word", fontSize: 15, fontWeight: 700, lineHeight: 1.375, color: "#294d40" }}>
          {a.name}
        </h3>
        <div style={{ marginTop: 4, display: "flex", flexDirection: "column", gap: 2 }}>
          {showPriceLine && (
            <div style={infoRow}>
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#7e9488" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}>
                <path d="M4 7.5h16a1 1 0 0 1 1 1v2a1.7 1.7 0 0 0 0 3.4v2a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1v-2a1.7 1.7 0 0 0 0-3.4v-2a1 1 0 0 1 1-1z" />
                <path d="M9 7.5v9" strokeDasharray="1.5 2" />
              </svg>
              <span style={{ minWidth: 0, flex: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                {freeAttr && <b style={{ fontWeight: 600, color: "#294d40" }}>Free entry</b>}
                {!freeAttr && adult != null && (
                  <>
                    <span>Adult </span>
                    <b style={{ fontWeight: 600, color: "#294d40", fontVariantNumeric: "tabular-nums" }}>${adult}</b>
                  </>
                )}
                {!freeAttr && adult != null && child != null && <span> · </span>}
                {!freeAttr && child != null && (
                  <>
                    <span>Child </span>
                    <b style={{ fontWeight: 600, color: "#294d40", fontVariantNumeric: "tabular-nums" }}>${child}</b>
                  </>
                )}
              </span>
            </div>
          )}
          {row.distance != null && (
            <div style={infoRow}>
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#7e9488" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}>
                <path d="M12 21s7-5.6 7-11a7 7 0 1 0-14 0c0 5.4 7 11 7 11z" />
                <circle cx="12" cy="10" r="2.5" />
              </svg>
              <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                {row.distance} mi away
              </span>
            </div>
          )}
          {hours && (
            <div style={infoRow}>
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#7e9488" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}>
                <circle cx="12" cy="12" r="9" />
                <path d="M12 7.5V12l3 1.8" />
              </svg>
              <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{hours}</span>
            </div>
          )}
          {resv && (
            <div>
              <span style={{ display: "inline-block", borderRadius: 5, background: "#f4f2ec", padding: "1px 6px", fontSize: 11, fontWeight: 500, color: "#403a33" }}>
                {resv}
              </span>
            </div>
          )}
        </div>

        {pick && box && m ? (
          <div style={{ marginTop: "auto", paddingTop: 12 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              {isEmail ? (
                <span style={tagStyle(m, false)}>{m.tag}</span>
              ) : (
                <button onClick={openBubble} aria-label="Pickup info" style={tagStyle(m, true)}>
                  {m.tag}
                  <svg width="8" height="8" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round">
                    <path d="m9 18 6-6-6-6" />
                  </svg>
                </button>
              )}
              <span style={{ marginLeft: "auto", fontSize: 16, fontWeight: 600, letterSpacing: "-0.035em", color: "#294d40" }}>
                {offerLabel(box.summary)}
              </span>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  if (!unavailable) onBook();
                }}
                style={bookStyle(unavailable)}
              >
                Book
              </button>
            </div>
            {(() => {
              // Tiered hint: bookable free with a held card → "Free available";
              // free only at a library the user doesn't hold → muted
              // "Free with another card".
              const ownFree =
                pick.hasOtherFreeOption ||
                (box.deal.kind !== "free" &&
                  row.boxes.some((b) => b.deal.kind === "free"));
              const otherFree =
                !ownFree && box.deal.kind !== "free" && freeElsewhere;
              if (!ownFree && !otherFree) return null;
              return (
                <div style={{ marginTop: 4, display: "flex", justifyContent: "flex-end" }}>
                  <span style={{ display: "inline-flex", alignItems: "center", gap: 2, fontSize: 12, fontWeight: 500, color: ownFree ? "#4c6357" : "#9aa79f" }}>
                    {ownFree ? "Free available" : "Free with another card"}
                    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                      <path d="m9 18 6-6-6-6" />
                    </svg>
                  </span>
                </div>
              );
            })()}
          </div>
        ) : (
          <div style={{ marginTop: "auto", paddingTop: 12, textAlign: "right", fontSize: 12, fontWeight: 500, color: "#7e9488" }}>
            🔒 Add a card
          </div>
        )}
      </div>
    </div>
  );
}
