"use client";

import posthog from "posthog-js";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { createClient } from "@/lib/supabase/client";
import CardPicker from "@/components/auth/CardPicker";
import BookingFlow, { type BookingCtx } from "@/components/booking/BookingFlow";
import { cardsToPicker, syncCards } from "@/lib/cards";
import {
  useAppData,
  useAvailabilityEndDate,
  useAvailabilityMonth,
  useMyCards,
  useMyFavorites,
  useMyProfile,
} from "@/lib/data";
import {
  bestStatus,
  buyBoxes,
  capacityText,
  cheapestForDate,
  configuredDefaultLocation,
  DAY_ABBR,
  DAYS,
  formatHoursRange,
  fromISO,
  METHOD,
  methodKey,
  miles,
  offerLabel,
  shareApp,
  shortDate,
  todayISO,
  toISO,
  zipToLocation,
  type AvailStatus,
  type BuyBox,
} from "@/lib/logic";

// 1:1 port of the Attraction detail screen (MuseumPapa.dc.html L292-476).

const MONN = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const PRICE_ORDER = ["adult", "senior", "youth", "student", "child", "military", "educator", "family", "infant"];

function prettyHost(url: string) {
  try {
    return new URL(url).host.replace(/^www\./, "");
  } catch {
    return "Website";
  }
}
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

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

const glassBtn = {
  display: "grid",
  height: 36,
  width: 36,
  placeItems: "center",
  borderRadius: 9999,
  color: "#294d40",
  boxShadow: "0 1px 2px rgba(0,0,0,.05)",
} as const;

function ShareIcon({ size }: { size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="18" cy="5" r="3" />
      <circle cx="6" cy="12" r="3" />
      <circle cx="18" cy="19" r="3" />
      <path d="M8.6 13.5l6.8 4M15.4 6.5l-6.8 4" />
    </svg>
  );
}

function HeartIcon({ liked, size }: { liked: boolean; size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill={liked ? "#e0556b" : "none"} stroke={liked ? "#e0556b" : "currentColor"} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z" />
    </svg>
  );
}

export default function DetailScreen({ slug }: { slug: string }) {
  const router = useRouter();
  const search = useSearchParams();
  const today = todayISO();
  const { data: availabilityEndDate } = useAvailabilityEndDate(today);
  const maxISO = availabilityEndDate ?? today;
  const initialDate = (() => {
    const d = search.get("d");
    return d && d >= today ? d : today;
  })();

  const [date, setDate] = useState<string>(initialDate);
  const [descOpen, setDescOpen] = useState(false);
  const [heroLoaded, setHeroLoaded] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [ym, setYm] = useState(() => {
    const d = fromISO(initialDate);
    return { y: d.getFullYear(), m: d.getMonth() };
  });
  const [booking, setBooking] = useState<BookingCtx | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const queryClient = useQueryClient();

  useEffect(() => {
    if (!availabilityEndDate || date <= maxISO) return;
    const timer = window.setTimeout(() => {
      setDate(today);
      const current = fromISO(today);
      setYm({ y: current.getFullYear(), m: current.getMonth() });
    }, 0);
    return () => window.clearTimeout(timer);
  }, [availabilityEndDate, date, maxISO, today]);

  const { data } = useAppData();
  const { data: cards } = useMyCards();
  const { data: profile } = useMyProfile();
  const { data: favorites } = useMyFavorites();

  const attr = data?.attrBySlug.get(slug);
  const heldLibs = useMemo(
    () => new Set((cards ?? []).map((c) => c.library_id)),
    [cards],
  );
  const noCards = (cards?.length ?? 0) === 0;
  const loc =
    zipToLocation(profile?.zip) ?? (profile ? configuredDefaultLocation() : null);

  const boxes: BuyBox[] = useMemo(() => {
    if (!attr || !data || noCards) return [];
    return buyBoxes(attr, data.passes, heldLibs, loc);
  }, [attr, data, noCards, heldLibs, loc]);

  const attrPasses = useMemo(
    () => boxes.flatMap((b) => b.pickupLocations.map((l) => l.pass)),
    [boxes],
  );

  // FREE passes at libraries the user does NOT hold — listed so the deal
  // is discoverable even when their own cards only get a discount.
  const freeOtherLibs = useMemo(() => {
    if (!attr || !data) return [];
    const libs = new Map<string, { name: string; town: string }>();
    for (const p of data.passes) {
      if (p.attraction_id !== attr.id) continue;
      if ((p.coupon?.summary || "").trim().toLowerCase() !== "free") continue;
      if (heldLibs.has(p.library_id)) continue;
      libs.set(p.library_id, { name: p.lib_name, town: p.lib_town });
    }
    return [...libs.values()].sort((a, b) => a.town.localeCompare(b.town));
  }, [attr, data, heldLibs]);
  const passIds = useMemo(() => attrPasses.map((p) => p.id), [attrPasses]);
  const monthStart = toISO(new Date(ym.y, ym.m, 1));
  const monthEnd = toISO(new Date(ym.y, ym.m + 1, 0));
  const { data: monthAvail } = useAvailabilityMonth(passIds, monthStart, monthEnd);

  // Hero preload drives the blur cross-fade, as in the prototype.
  const heroLocal = attr?.hero_image_local ?? null;
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- restart blur cross-fade when the hero URL changes
    setHeroLoaded(false);
    if (!heroLocal) {
      setHeroLoaded(true);
      return;
    }
    const im = new Image();
    im.onload = () => setHeroLoaded(true);
    im.onerror = () => setHeroLoaded(true);
    im.src = heroLocal;
  }, [heroLocal]);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 80);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    posthog.capture("detail_viewed", { slug });
  }, [slug]);

  if (!data || !attr) {
    return (
      <div className="mp-screen-bg" style={{ margin: "0 auto", minHeight: "100dvh", maxWidth: 440 }} />
    );
  }

  const liked = favorites?.has(attr.id) ?? false;
  const town = attr.address?.city
    ? `${attr.address.city}${attr.address.state ? ", " + attr.address.state : ""}`
    : "";
  const dist = miles(
    loc,
    attr.lat != null && attr.lon != null ? { lat: attr.lat, lon: attr.lon } : null,
  );
  const req = attr.reservation?.required;
  const resv =
    req === "timed_entry"
      ? "Timed entry · reserve a slot on the museum site"
      : req === "recommended"
        ? "Reservation recommended"
        : null;
  const prices = (() => {
    const seen = new Map<string, number | null>();
    for (const p of attr.prices || []) if (!seen.has(p.audience)) seen.set(p.audience, p.price);
    return [...seen.entries()]
      .map(([audience, price]) => ({ audience, price }))
      .sort(
        (a, b) =>
          (PRICE_ORDER.indexOf(a.audience) < 0 ? 99 : PRICE_ORDER.indexOf(a.audience)) -
          (PRICE_ORDER.indexOf(b.audience) < 0 ? 99 : PRICE_ORDER.indexOf(b.audience)),
      );
  })();
  const desc = attr.description || "";
  const hasExtra = !!(attr.hours || prices.length || attr.phone || attr.website || resv);

  async function toggleLike() {
    if (!attr) return;
    const supabase = createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return;
    const isLiked = favorites?.has(attr.id);
    queryClient.setQueryData<Set<string>>(["my-favorites"], (old) => {
      const next = new Set(old);
      if (isLiked) next.delete(attr.id);
      else next.add(attr.id);
      return next;
    });
    posthog.capture(isLiked ? "attraction_unliked" : "attraction_liked", {
      attraction_id: attr.id,
    });
    if (isLiked)
      await supabase.schema("app").from("customer_favorite").delete()
        .eq("customer_id", user.id).eq("attraction_id", attr.id);
    else
      await supabase.schema("app").from("customer_favorite")
        .insert({ customer_id: user.id, attraction_id: attr.id });
  }

  function share() {
    posthog.capture("share_clicked", { context: "detail", slug });
    shareApp(attr!.name);
  }
  const back = () => router.push("/");

  // ── detail calendar (calVM 1:1) ──
  const dayKey = (d: Date) => d.getFullYear() * 1e4 + d.getMonth() * 100 + d.getDate();
  const min = fromISO(today);
  const max = fromISO(maxISO);
  const som = (d: Date) => new Date(d.getFullYear(), d.getMonth(), 1);
  const canPrev = new Date(ym.y, ym.m, 1) > som(min);
  const canNext = new Date(ym.y, ym.m, 1) < som(max);
  const lead = new Date(ym.y, ym.m, 1).getDay();
  const daysInMonth = new Date(ym.y, ym.m + 1, 0).getDate();
  const value = fromISO(date);
  const isBlocked = (s: AvailStatus | undefined) =>
    s === "booked" || s === "closed" || s === "unavailable";
  const navStyle = (can: boolean) =>
    ({ display: "grid", height: 32, width: 32, placeItems: "center", borderRadius: 9999, color: "#294d40", opacity: can ? 1 : 0.25, cursor: can ? "pointer" : "default" }) as const;

  if (pickerOpen) {
    return (
      <CardPicker
        title="Your library cards"
        initial={cardsToPicker(cards ?? [])}
        onConfirm={async (picked) => {
          await syncCards(picked);
          queryClient.invalidateQueries({ queryKey: ["my-cards"] });
          setPickerOpen(false);
        }}
        onCancel={() => setPickerOpen(false)}
      />
    );
  }

  return (
    <div className="mp-screen-bg" style={{ margin: "0 auto", display: "flex", minHeight: "100dvh", width: "100%", maxWidth: 440, flexDirection: "column" }}>
      {scrolled && (
        <div className="mp-glass" style={{ position: "fixed", left: 0, right: 0, top: 0, zIndex: 40, margin: "0 auto", display: "flex", maxWidth: 440, alignItems: "center", gap: 8, borderBottom: "1px solid #eadccb", padding: 8 }}>
          <button onClick={back} aria-label="Back" style={{ display: "grid", height: 36, width: 36, flexShrink: 0, placeItems: "center", borderRadius: 9999, color: "#294d40" }}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2"><path d="m15 18-6-6 6-6" /></svg>
          </button>
          <h2 style={{ margin: 0, minWidth: 0, flex: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", textAlign: "center", fontFamily: "var(--font-display)", fontSize: 15, fontWeight: 600, color: "#294d40" }}>
            {attr.name}
          </h2>
          <button onClick={share} aria-label="Share" style={{ display: "grid", height: 36, width: 36, flexShrink: 0, placeItems: "center", color: "#4c6357" }}>
            <ShareIcon size={19} />
          </button>
          <button onClick={toggleLike} aria-label="Like" style={{ display: "grid", height: 36, width: 36, flexShrink: 0, placeItems: "center", color: "#4c6357" }}>
            <HeartIcon liked={liked} size={20} />
          </button>
        </div>
      )}

      <div style={{ position: "relative" }}>
        <div style={{ position: "relative", height: "30vh", maxHeight: 280, minHeight: 170, width: "100%", overflow: "hidden", background: "#e9ddcb" }}>
          <div aria-hidden style={{ position: "absolute", inset: 0, height: "100%", width: "100%", backgroundImage: heroLocal ? `url("${heroLocal}")` : "none", backgroundSize: "cover", backgroundPosition: "center", transform: "scale(1.1)", filter: "blur(28px)", transition: "opacity .4s", opacity: heroLoaded ? 0 : 1 }} />
          <div role="img" style={{ position: "absolute", inset: 0, height: "100%", width: "100%", backgroundImage: heroLocal ? `url("${heroLocal}")` : "none", backgroundSize: "cover", backgroundPosition: "center", transition: "opacity .5s", opacity: heroLoaded ? 1 : 0 }} />
          {!heroLoaded && (
            <div style={{ position: "absolute", inset: 0, display: "grid", placeItems: "center" }}>
              <span style={{ height: 28, width: 28, borderRadius: 9999, border: "2px solid rgba(255,255,255,.8)", borderTopColor: "transparent", animation: "mpSpin .8s linear infinite", filter: "drop-shadow(0 1px 2px rgba(0,0,0,.3))" }} />
            </div>
          )}
          <div style={{ pointerEvents: "none", position: "absolute", left: 0, right: 0, top: 0, height: 80, background: "linear-gradient(to bottom,rgba(0,0,0,.3),transparent)" }} />
        </div>
        <button onClick={back} aria-label="Back" className="mp-glass" style={{ ...glassBtn, position: "absolute", left: 12, top: 12 }}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2"><path d="m15 18-6-6 6-6" /></svg>
        </button>
        <div style={{ position: "absolute", right: 12, top: 12, display: "flex", alignItems: "center", gap: 8 }}>
          <button onClick={share} aria-label="Share" className="mp-glass" style={glassBtn}>
            <ShareIcon size={19} />
          </button>
          <button onClick={toggleLike} aria-label="Like" className="mp-glass" style={glassBtn}>
            <HeartIcon liked={liked} size={20} />
          </button>
        </div>
      </div>

      <div style={{ padding: "12px 10px 0" }}>
        <h1 style={{ margin: 0, fontFamily: "var(--font-display)", fontSize: 20, fontWeight: 700, lineHeight: 1.25, color: "#294d40" }}>
          {attr.name}
        </h1>
        <div style={{ marginTop: 4, display: "flex", flexWrap: "wrap", alignItems: "center", columnGap: 8, rowGap: 2, fontSize: 12, color: "#4c6357" }}>
          {town && <span>{town}</span>}
          {town && dist != null && <span style={{ color: "#9aa79f" }}>·</span>}
          {dist != null && <span>{dist} mi away</span>}
        </div>
        {desc && (
          <div style={{ position: "relative", marginTop: 8, cursor: "pointer" }} onClick={() => { setDescOpen(true); posthog.capture("detail_info_expanded", { slug }); }}>
            <p
              style={
                descOpen
                  ? { margin: 0, fontSize: 14, lineHeight: 1.6, color: "#4c6357" }
                  : { margin: 0, fontSize: 14, lineHeight: 1.6, color: "#4c6357", display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden" }
              }
            >
              {desc}
            </p>
            {!descOpen && (
              <button style={{ position: "absolute", bottom: 0, right: 0, background: "linear-gradient(to left,#ffe9d6 55%,transparent)", paddingLeft: 40, fontSize: 14, fontWeight: 600, color: "#0F6E56" }}>
                …More
              </button>
            )}
          </div>
        )}
        {!desc && hasExtra && !descOpen && (
          <button onClick={() => { setDescOpen(true); posthog.capture("detail_info_expanded", { slug }); }} style={{ marginTop: 8, display: "flex", alignItems: "center", gap: 4, fontSize: 12, fontWeight: 700, color: "#0F6E56" }}>
            Hours, tickets &amp; more
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round"><path d="m6 9 6 6 6-6" /></svg>
          </button>
        )}
        {descOpen && (
          <div style={{ marginTop: 12, display: "flex", flexDirection: "column", gap: 16 }}>
            {(resv || attr.phone || attr.website) && (
              <div style={{ display: "flex", flexDirection: "column", gap: 6, fontSize: 12 }}>
                {resv && <p style={{ margin: 0, color: "#c2691a" }}>{resv}</p>}
                {attr.phone && (
                  <a href={`tel:${attr.phone}`} style={{ display: "block", color: "#4c6357", fontWeight: 400 }}>
                    📞 {attr.phone}
                  </a>
                )}
                {attr.website && (
                  <a href={attr.website} target="_blank" rel="noreferrer" style={{ display: "block", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", fontWeight: 600, color: "#0F6E56" }}>
                    {prettyHost(attr.website)}
                  </a>
                )}
              </div>
            )}
            {attr.hours && (
              <div>
                <h3 style={{ margin: "0 0 6px", fontSize: 12, fontWeight: 700, textTransform: "uppercase", letterSpacing: ".06em", color: "#4c6357" }}>Hours</h3>
                <div style={{ borderRadius: 12, border: "1px solid #ece2d6", background: "#fff", padding: "0 16px" }}>
                  {DAYS.map((d, i) => (
                    <div key={d} style={{ display: "flex", justifyContent: "space-between", padding: "6px 0", fontSize: 14, borderBottom: i === DAYS.length - 1 ? "none" : "1px solid #f3ece1" }}>
                      <span style={{ color: "#4c6357" }}>{DAY_ABBR[d]}</span>
                      <span style={{ fontWeight: 500, color: "#294d40" }}>
                        {formatHoursRange(attr.hours![d]) || "Closed"}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
            {prices.length > 0 && (
              <div>
                <h3 style={{ margin: "0 0 4px", fontSize: 12, fontWeight: 700, textTransform: "uppercase", letterSpacing: ".06em", color: "#4c6357" }}>Regular admission</h3>
                <p style={{ margin: "0 0 6px", fontSize: 12, color: "#9aa79f" }}>What a ticket costs without a pass.</p>
                <div style={{ borderRadius: 12, border: "1px solid #ece2d6", background: "#fff", padding: "0 16px" }}>
                  {prices.map((p, i) => (
                    <div key={p.audience} style={{ display: "flex", justifyContent: "space-between", padding: "6px 0", fontSize: 14, borderBottom: i === prices.length - 1 ? "none" : "1px solid #f3ece1" }}>
                      <span style={{ color: "#4c6357" }}>{cap(p.audience)}</span>
                      <span style={{ fontWeight: 600, color: "#294d40", fontVariantNumeric: "tabular-nums" }}>
                        {p.price && p.price > 0 ? "$" + p.price : "Free"}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
            <button onClick={() => setDescOpen(false)} style={{ fontSize: 12, fontWeight: 700, color: "#0F6E56", textAlign: "left" }}>
              Show less
            </button>
          </div>
        )}
      </div>

      <section style={{ marginTop: 16, flex: 1, borderTopLeftRadius: 20, borderTopRightRadius: 20, borderTop: "1px solid #ece2d6", background: "#f6f3ee", padding: "16px 10px 112px", boxShadow: "0 -3px 14px rgba(60,40,20,.05)" }}>
        <h2 style={{ margin: "0 0 12px", fontFamily: "var(--font-display)", fontSize: 18, fontWeight: 700, color: "#294d40" }}>
          Get your pass
        </h2>
        {noCards && (
          <button onClick={() => { setPickerOpen(true); posthog.capture("card_picker_opened", { context: "detail" }); }} style={{ display: "flex", width: "100%", boxSizing: "border-box", alignItems: "center", justifyContent: "space-between", borderRadius: 12, border: "1px solid #ece2d6", background: "#fff", padding: "12px 16px" }}>
            <span style={{ fontSize: 12, fontWeight: 500, color: "#4c6357" }}>
              🔒 Add a library card to see your deal
            </span>
            <span style={{ fontSize: 14, fontWeight: 700, color: "#0F6E56" }}>Add</span>
          </button>
        )}
        {!noCards && boxes.length === 0 && (
          <div style={{ borderRadius: 12, border: "1px solid #ece2d6", background: "#fff", padding: "20px 16px", textAlign: "center", fontSize: 12, color: "#9aa79f" }}>
            None of your cards offer a pass here.
          </div>
        )}
        {!noCards && boxes.length > 0 && (
          <>
            <div style={{ marginBottom: 12, borderRadius: 14, border: "1px solid #ece2d6", background: "#fff", padding: "4px 12px 8px" }}>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "2px 4px" }}>
                <button onClick={() => { if (!canPrev) return; const nd = new Date(ym.y, ym.m - 1, 1); setYm({ y: nd.getFullYear(), m: nd.getMonth() }); posthog.capture("detail_calendar_month_changed", { dir: -1 }); }} style={navStyle(canPrev)}>
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2"><path d="m15 18-6-6 6-6" /></svg>
                </button>
                <span style={{ fontSize: 15, fontWeight: 600, color: "#294d40" }}>
                  {MONN[ym.m]} {ym.y}
                </span>
                <button onClick={() => { if (!canNext) return; const nd = new Date(ym.y, ym.m + 1, 1); setYm({ y: nd.getFullYear(), m: nd.getMonth() }); posthog.capture("detail_calendar_month_changed", { dir: 1 }); }} style={navStyle(canNext)}>
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2"><path d="m9 18 6-6-6-6" /></svg>
                </button>
              </div>
              <div style={{ marginTop: 2, display: "grid", gridTemplateColumns: "repeat(7,1fr)", gap: 4, textAlign: "center", fontSize: 11, fontWeight: 600, color: "#9aa79f" }}>
                {["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"].map((dw) => (
                  <span key={dw} style={{ padding: "2px 0" }}>{dw}</span>
                ))}
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(7,1fr)", gap: 2 }}>
                {Array.from({ length: lead }, (_, i) => (
                  <span key={`e${i}`} />
                ))}
                {Array.from({ length: daysInMonth }, (_, i) => {
                  const d = new Date(ym.y, ym.m, i + 1);
                  const iso = toISO(d);
                  const within = dayKey(d) >= dayKey(min) && dayKey(d) <= dayKey(max);
                  const availMap = monthAvail?.get(iso);
                  const st = within ? bestStatus(attrPasses, availMap) : undefined;
                  const blocked = isBlocked(st);
                  const selectable = within && !blocked;
                  const selected = dayKey(value) === dayKey(d);
                  const priceLabel = within
                    ? (cheapestForDate(attr, attrPasses, heldLibs, availMap)?.label ?? null)
                    : null;
                  return (
                    <button
                      key={iso}
                      onClick={() => selectable && setDate(iso)}
                      style={{
                        display: "flex", height: 48, flexDirection: "column", alignItems: "center", justifyContent: "center",
                        borderRadius: 10, fontSize: 15, transition: "background .15s", padding: 0,
                        cursor: selectable ? "pointer" : "default",
                        background: selected ? "#0F6E56" : "transparent",
                        color: selected ? "#fff" : !within ? "rgba(126,148,136,.3)" : blocked ? "rgba(126,148,136,.5)" : "#294d40",
                        textDecoration: blocked && st === "closed" ? "line-through" : "none",
                      }}
                    >
                      <span style={{ fontWeight: 700, lineHeight: 1 }}>{i + 1}</span>
                      {priceLabel && (
                        <span style={{ marginTop: 2, fontSize: 11, fontWeight: 600, lineHeight: 1, letterSpacing: "-0.035em", fontVariantNumeric: "tabular-nums", color: selected ? "#fff" : "#6b665c" }}>
                          {priceLabel}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              {boxes.map((box) => {
                const k = methodKey(box.form);
                const bm = METHOD[k];
                const place = box.nearest;
                const secondLine =
                  k === "email" || place.distance == null
                    ? null
                    : `${place.town ? place.town + ", " : ""}${place.distance} mi away`;
                const capText = capacityText(place.pass);
                const openBk = () => setBooking({ box, attr, date });
                return (
                  <div key={box.form + (box.summary ?? "")} onClick={openBk} style={{ position: "relative", display: "flex", overflow: "hidden", borderRadius: 10, background: "#fff", boxShadow: "0 1px 2px rgba(60,50,30,.05), 0 0 0 0.5px #E3DDD0", cursor: "pointer" }}>
                    <div style={{ width: 6, flexShrink: 0, background: bm.band }} />
                    <div style={{ minWidth: 0, flex: 1, padding: "12px 16px" }}>
                      <div style={{ marginBottom: 8, display: "flex", alignItems: "center", gap: 14, fontSize: 13, fontWeight: 500, textTransform: "uppercase", letterSpacing: ".04em" }}>
                        <span style={{ display: "inline-flex", alignItems: "center", gap: 6, color: bm.text }}>
                          <MethodIcon k={k} />
                          {bm.word}
                        </span>
                        {date && (
                          <span style={{ display: "inline-flex", alignItems: "center", gap: 4, color: "#8a8078" }}>
                            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                              <rect x="3" y="4" width="18" height="18" rx="2" />
                              <path d="M16 2v4M8 2v4M3 10h18" />
                            </svg>
                            {shortDate(date)}
                          </span>
                        )}
                      </div>
                      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                        <span style={{ minWidth: 0, flex: 1, overflowWrap: "break-word", fontSize: 15, fontWeight: 600, lineHeight: 1.375, color: "#26221a" }}>
                          {place.branchName ? `${place.libName} · ${place.branchName}` : place.libName}
                        </span>
                      </div>
                      {secondLine && (
                        <div style={{ marginTop: 2, fontSize: 12, color: "#8a8078" }}>{secondLine}</div>
                      )}
                      <div style={{ marginTop: 10, display: "flex", alignItems: "baseline", gap: 6, borderTop: "1px dashed #e5decf", paddingTop: 10 }}>
                        <span style={{ fontSize: 20, fontWeight: 700, color: "#294d40", fontVariantNumeric: "tabular-nums" }}>
                          {offerLabel(box.summary)}
                        </span>
                        {capText && (
                          <span style={{ marginLeft: "auto", fontSize: 12, color: "#8a8078" }}>{capText}</span>
                        )}
                      </div>
                    </div>
                    <div style={{ position: "relative", display: "flex", width: 88, flexShrink: 0, alignItems: "center", padding: "0 12px", borderLeft: "1.5px dotted #d8d0be" }}>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          openBk();
                        }}
                        style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", flexShrink: 0, borderRadius: 10, fontWeight: 500, color: "#fff", padding: "6px 14px", fontSize: 13, backgroundImage: "linear-gradient(180deg,#178a6b 0%,#0f6e56 100%)", boxShadow: "0 2px 8px rgba(15,110,86,0.28), inset 0 1px 0 rgba(255,255,255,0.18)", transition: "transform .1s" }}
                      >
                        Book
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}
        {freeOtherLibs.length > 0 && (
          <div style={{ marginTop: 16 }}>
            <h3 style={{ margin: "0 0 6px", fontSize: 12, fontWeight: 700, textTransform: "uppercase", letterSpacing: ".06em", color: "#4c6357" }}>
              Free with another library card
            </h3>
            <div style={{ borderRadius: 12, border: "1px solid #ece2d6", background: "#fff", padding: "0 16px" }}>
              {freeOtherLibs.map((l, i) => (
                <div key={l.name} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, padding: "8px 0", fontSize: 14, borderBottom: i === freeOtherLibs.length - 1 ? "none" : "1px solid #f3ece1" }}>
                  <span style={{ minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", color: "#294d40", fontWeight: 500 }}>
                    {l.name}
                  </span>
                  <span style={{ flexShrink: 0, fontSize: 12, fontWeight: 700, color: "#2f9163" }}>
                    Free
                  </span>
                </div>
              ))}
            </div>
            <p style={{ margin: "6px 0 0", fontSize: 12, color: "#9aa79f" }}>
              These libraries offer a free pass — you&apos;d need their card to
              book it.
            </p>
          </div>
        )}
      </section>

      <BookingFlow
        booking={booking}
        cards={cards ?? []}
        onClose={() => setBooking(null)}
        onAddCard={() => setPickerOpen(true)}
      />
    </div>
  );
}
