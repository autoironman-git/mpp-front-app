"use client";

import posthog from "posthog-js";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { createClient } from "@/lib/supabase/client";
import { getHomePromo, homePromoDismissalKey } from "@/lib/home-promo";
import {
  useAppData,
  useAvailability,
  useAvailabilityEndDate,
  useMyCards,
  useMyFavorites,
  useMyProfile,
} from "@/lib/data";
import {
  addDaysISO,
  allRows,
  bestStatus,
  buildRows,
  configuredDefaultLocation,
  fromISO,
  isBookable,
  listPick,
  shareApp,
  todayISO,
  zipToLocation,
  type Pass,
  type Row,
} from "@/lib/logic";
import AttractionCard, { type BubbleInfo } from "./AttractionCard";
import BookingFlow, { type BookingCtx } from "@/components/booking/BookingFlow";
import CalendarSheet from "./CalendarSheet";

// 1:1 port of the Home screen (MuseumPapa.dc.html L100-289 + renderVals).

const DOW = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONA = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const SORTS = [
  { k: "distance" as const, label: "Nearest" },
  { k: "az" as const, label: "A–Z" },
];

const chip = (on: boolean): CSSProperties => ({
  flexShrink: 0,
  borderRadius: 9999,
  padding: "4px 12px",
  fontSize: 12,
  fontWeight: 500,
  transition: "all .15s",
  border: on ? "1px solid #0F6E56" : "1px solid #e8ddcb",
  background: on ? "#0F6E56" : "rgba(255,255,255,.55)",
  color: on ? "#fff" : "#4c6357",
});

const dayBtn = (on: boolean, extra: CSSProperties): CSSProperties => ({
  display: "flex",
  flexDirection: "column",
  alignItems: "center",
  justifyContent: "center",
  borderRadius: 10,
  transition: "all .15s",
  border: on ? "1px solid #0F6E56" : "1px solid #ece2d6",
  background: on ? "#0F6E56" : "#fff",
  color: on ? "#fff" : "#294d40",
  ...extra,
});

export default function HomeScreen() {
  const router = useRouter();
  const today = todayISO();
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<"distance" | "az">("distance");
  const [sortTouched, setSortTouched] = useState(false);
  const [sortOpen, setSortOpen] = useState(false);
  const [fFree, setFFree] = useState(false);
  const [fEmail, setFEmail] = useState(false);
  const [fLiked, setFLiked] = useState(false);
  const [date, setDate] = useState(today);
  const [flexible, setFlexible] = useState(false);
  const [calOpen, setCalOpen] = useState(false);
  const [visible, setVisible] = useState(10);
  const [promoDismissed, setPromoDismissed] = useState(true);
  const [bubble, setBubble] = useState<BubbleInfo | null>(null);
  const [booking, setBooking] = useState<BookingCtx | null>(null);
  const sentinel = useRef<HTMLDivElement>(null);
  const queryClient = useQueryClient();

  const { data, isLoading } = useAppData();
  const { data: cards } = useMyCards();
  const { data: profile } = useMyProfile();
  const { data: favorites } = useMyFavorites();
  const { data: availMap } = useAvailability(flexible ? null : date);
  const { data: availabilityEndDate } = useAvailabilityEndDate(today);
  const maxAvailabilityDate = availabilityEndDate ?? today;

  const hasCards = (cards?.length ?? 0) > 0;
  const heldLibs = useMemo(
    () => new Set((cards ?? []).map((c) => c.library_id)),
    [cards],
  );
  const loc =
    zipToLocation(profile?.zip) ?? (profile ? configuredDefaultLocation() : null);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- localStorage is only readable after mount
    setPromoDismissed(!!localStorage.getItem(homePromoDismissalKey(today)));
  }, [today]);

  // Bubble dismisses on scroll, as in the prototype.
  useEffect(() => {
    if (!bubble) return;
    const close = () => setBubble(null);
    window.addEventListener("scroll", close, { passive: true });
    return () => window.removeEventListener("scroll", close);
  }, [bubble]);

  const rows = useMemo(() => {
    if (!data) return [];
    return hasCards
      ? buildRows(data.attractions, data.passes, heldLibs, loc)
      : allRows(data.attractions, loc);
  }, [data, hasCards, heldLibs, loc]);

  // Attractions where ANY library (held or not) offers a FREE pass.
  const freeAttrIds = useMemo(() => {
    const s = new Set<string>();
    for (const p of data?.passes ?? []) {
      if ((p.coupon?.summary || "").trim().toLowerCase() === "free")
        s.add(p.attraction_id);
    }
    return s;
  }, [data]);

  const passesByAttr = useMemo(() => {
    const m = new Map<string, Pass[]>();
    if (!data) return m;
    for (const p of data.passes) {
      if (!heldLibs.has(p.library_id)) continue;
      const arr = m.get(p.attraction_id) ?? [];
      arr.push(p);
      m.set(p.attraction_id, arr);
    }
    return m;
  }, [data, heldLibs]);

  const { live, sold } = useMemo(() => {
    let r = rows;
    if (hasCards) {
      if (fFree)
        r = r
          .filter((x) => x.boxes.some((b) => b.deal.kind === "free"))
          .map((x) => {
            const freePick = listPick(x.boxes.filter((b) => b.deal.kind === "free"));
            return freePick ? { ...x, pick: freePick } : x;
          });
      if (fEmail) r = r.filter((x) => x.boxes.some((b) => b.form === "digital_email"));
    }
    if (fLiked) r = r.filter((x) => favorites?.has(x.attr.id));
    const q = query.trim().toLowerCase();
    if (q) r = r.filter((x) => x.attr.name.toLowerCase().includes(q));
    const out = [...r];
    if (sort === "az") out.sort((a, b) => a.attr.name.localeCompare(b.attr.name));
    else out.sort((a, b) => (a.distance ?? 9999) - (b.distance ?? 9999));
    if (flexible || !hasCards || !availMap) return { live: out, sold: [] as Row[] };
    const live: Row[] = [];
    const sold: Row[] = [];
    for (const row of out) {
      const passes = passesByAttr.get(row.attr.id) ?? [];
      (isBookable(bestStatus(passes, availMap)) ? live : sold).push(row);
    }
    return { live, sold };
  }, [rows, hasCards, fFree, fEmail, fLiked, query, sort, flexible, availMap, favorites, passesByAttr]);

  useEffect(() => {
    const el = sentinel.current;
    if (!el) return;
    const io = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting)
          setVisible((v) => {
            posthog.capture("list_scrolled_page", { visible: v + 10 });
            return v + 10;
          });
      },
      { rootMargin: "500px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  async function toggleLike(attractionId: string) {
    const supabase = createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return;
    const isLiked = favorites?.has(attractionId);
    queryClient.setQueryData<Set<string>>(["my-favorites"], (old) => {
      const next = new Set(old);
      if (isLiked) next.delete(attractionId);
      else next.add(attractionId);
      return next;
    });
    posthog.capture(isLiked ? "attraction_unliked" : "attraction_liked", {
      attraction_id: attractionId,
    });
    if (isLiked)
      await supabase.schema("app").from("customer_favorite").delete()
        .eq("customer_id", user.id).eq("attraction_id", attractionId);
    else
      await supabase.schema("app").from("customer_favorite")
        .insert({ customer_id: user.id, attraction_id: attractionId });
  }

  // ── date strip ──
  const quick = Array.from({ length: 5 }, (_, i) => addDaysISO(today, i));
  const isQuick = quick.includes(date);
  const customDate = fromISO(date);
  const pickActive = !flexible && !isQuick;

  // ── promo ──
  const promoVariant = getHomePromo({
    cardCount: cards ? cards.length : null,
    dataReady: !!data,
    dismissed: promoDismissed,
  });
  const showPromo = promoVariant != null;

  function dismissPromo() {
    localStorage.setItem(homePromoDismissalKey(today), "1");
    setPromoDismissed(true);
    posthog.capture("promo_dismissed", { variant: promoVariant });
  }

  // ── list ──
  const loading = isLoading || !profile;
  const items = live.slice(0, visible);
  const soldOutReady = visible >= live.length;
  const emptyState = !loading && live.length === 0 && sold.length === 0;
  const emptyHint = query ? "Try a different search." : "Try turning off a filter.";

  return (
    <div className="mp-screen-bg" style={{ margin: "0 auto", display: "flex", minHeight: "100dvh", width: "100%", maxWidth: 440, flexDirection: "column" }}>
      <header className="mp-glass" style={{ position: "sticky", top: 0, zIndex: 20, borderBottom: "1px solid #eadccb" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "10px 10px 6px" }}>
          <div style={{ flexShrink: 0, fontFamily: "var(--font-display)", fontSize: 17, fontWeight: 600 }}>
            Museum<span style={{ color: "#0F6E56" }}>Papa</span>
          </div>
          <div style={{ display: "flex", minWidth: 0, flex: 1, alignItems: "center", gap: 8, borderRadius: 9999, border: "1px solid rgba(15,110,86,.12)", padding: "6px 12px" }}>
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#7e9488" strokeWidth="2.2" strokeLinecap="round">
              <circle cx="11" cy="11" r="7" />
              <path d="m21 21-4.3-4.3" />
            </svg>
            <input
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setVisible(10);
              }}
              onBlur={() => query && posthog.capture("search_performed", { q_len: query.length })}
              placeholder="Search a museum"
              style={{ minWidth: 0, flex: 1, background: "transparent", fontSize: 13, outline: "none", border: "none", color: "#294d40", padding: 0 }}
            />
            {query && (
              <button onClick={() => { setQuery(""); setVisible(10); }} aria-label="Clear" style={{ flexShrink: 0, fontSize: 13, color: "#7e9488" }}>
                ✕
              </button>
            )}
          </div>
          <button
            onClick={() => router.push("/account")}
            aria-label="Account"
            style={{ display: "grid", height: 36, width: 36, flexShrink: 0, placeItems: "center", color: "#4c6357" }}
          >
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="8" r="3.6" />
              <path d="M5.5 20c0-3.6 3-5.5 6.5-5.5s6.5 1.9 6.5 5.5" />
            </svg>
          </button>
        </div>

        <div style={{ padding: "6px 10px 0", fontSize: 12, fontWeight: 500, color: "#4c6357" }}>
          Get your pass
        </div>
        <div style={{ display: "flex", alignItems: "stretch", gap: 8, padding: "4px 10px 10px" }}>
          {hasCards && (
            <button
              onClick={() => {
                setFlexible(!flexible);
                setVisible(10);
                posthog.capture("date_selected", { mode: "any_day", on: !flexible });
              }}
              style={dayBtn(flexible, { flexShrink: 0, padding: "6px 10px" })}
            >
              <span style={{ fontSize: 12, fontWeight: 700, lineHeight: 1.25 }}>Any</span>
              <span style={{ fontSize: 12, fontWeight: 700, lineHeight: 1.25 }}>day</span>
            </button>
          )}
          <div style={{ display: "flex", flex: 1, alignItems: "stretch", gap: 8, transition: "opacity .15s", opacity: flexible ? 0.4 : 1 }}>
            {quick.map((iso, i) => {
              const d = fromISO(iso);
              const on = !flexible && date === iso;
              return (
                <button
                  key={iso}
                  onClick={() => {
                    setDate(iso);
                    setFlexible(false);
                    setVisible(10);
                    posthog.capture("date_selected", { mode: "quick_day", offset: i });
                  }}
                  style={dayBtn(on, { flex: 1, position: "relative", padding: "6px 4px" })}
                >
                  <span style={{ fontSize: 10, fontWeight: 600, color: on ? "rgba(255,255,255,.9)" : "#6b665c" }}>
                    {i === 0 ? "Today" : DOW[d.getDay()]}
                  </span>
                  <span style={{ fontSize: 16, fontWeight: 700, lineHeight: 1.25 }}>{d.getDate()}</span>
                  {on && (
                    <span style={{ position: "absolute", bottom: -6, left: "50%", height: 10, width: 10, marginLeft: -5, transform: "rotate(45deg)", borderRadius: 2, background: "#0F6E56" }} />
                  )}
                </button>
              );
            })}
            <button onClick={() => setCalOpen(true)} style={dayBtn(pickActive, { flexShrink: 0, padding: "6px 10px" })}>
              <span style={{ fontSize: 10, fontWeight: 600, lineHeight: 1.25, color: pickActive ? "rgba(255,255,255,.9)" : "#6b665c" }}>
                {pickActive ? MONA[customDate.getMonth()] : "Pick"}
              </span>
              <span style={{ fontSize: 15, fontWeight: 700, lineHeight: 1.25 }}>
                {pickActive ? String(customDate.getDate()) : "📅"}
              </span>
            </button>
          </div>
        </div>

        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8, padding: "2px 10px 8px", fontSize: 12 }}>
          <div style={{ position: "relative" }}>
            <button
              onClick={() => setSortOpen(!sortOpen)}
              style={{ display: "flex", alignItems: "center", gap: 4, borderRadius: 9999, border: "1px solid #e8ddcb", background: "rgba(255,255,255,.55)", padding: "4px 12px", color: "#4c6357" }}
            >
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M7 4v16M7 4 4 7M7 4l3 3M17 20V4M17 20l-3-3M17 20l3-3" />
              </svg>
              <span style={{ fontWeight: 500, color: "#294d40" }}>
                {sortTouched ? SORTS.find((s) => s.k === sort)!.label : "Sort"}
              </span>
              <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" style={{ color: "#7e9488", transition: "transform .15s", transform: sortOpen ? "rotate(180deg)" : "none" }}>
                <path d="m6 9 6 6 6-6" />
              </svg>
            </button>
            {sortOpen && (
              <>
                <div onClick={() => setSortOpen(false)} style={{ position: "fixed", inset: 0, zIndex: 20 }} />
                <div style={{ position: "absolute", left: 0, top: "100%", zIndex: 30, marginTop: 4, minWidth: 140, overflow: "hidden", borderRadius: 10, border: "1px solid rgba(15,110,86,.12)", background: "#fff", padding: "4px 0", boxShadow: "0 10px 26px -18px rgba(120,80,40,.28)" }}>
                  {SORTS.map((o) => (
                    <button
                      key={o.k}
                      onClick={() => {
                        setSort(o.k);
                        setSortTouched(true);
                        setSortOpen(false);
                        setVisible(10);
                        posthog.capture("sort_changed", { sort: o.k });
                      }}
                      style={{ display: "block", width: "100%", padding: "6px 12px", textAlign: "left", fontSize: 12, fontWeight: sort === o.k ? 700 : 400, color: sort === o.k ? "#0F6E56" : "#4c6357" }}
                    >
                      {o.label}
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>
          {hasCards && (
            <>
              <button onClick={() => { setFFree(!fFree); setVisible(10); posthog.capture("filter_toggled", { chip: "free", on: !fFree }); }} style={chip(fFree)}>
                Free Pass
              </button>
              <button onClick={() => { setFEmail(!fEmail); setVisible(10); posthog.capture("filter_toggled", { chip: "email", on: !fEmail }); }} style={chip(fEmail)}>
                Email Pass
              </button>
            </>
          )}
          <button onClick={() => { setFLiked(!fLiked); setVisible(10); posthog.capture("filter_toggled", { chip: "liked", on: !fLiked }); }} style={chip(fLiked)}>
            <span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
              <svg width="11" height="11" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                <path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z" />
              </svg>
              Liked
            </span>
          </button>
        </div>
      </header>

      <main style={{ flex: 1, paddingBottom: 40, backgroundColor: "#fbf7f1", backgroundImage: "radial-gradient(115% 70% at 12% -8%,rgba(255,236,214,.55),rgba(255,236,214,0) 58%),radial-gradient(110% 65% at 92% 16%,rgba(255,223,206,.42),rgba(255,223,206,0) 52%)", backgroundRepeat: "no-repeat", backgroundAttachment: "fixed" }}>
        {loading && (
          <div>
            {[0, 1, 2, 3, 4].map((i) => (
              <div key={i} style={{ display: "flex", gap: 12, borderBottom: "1px solid #eee4d6", padding: "12px 10px" }}>
                <div style={{ height: 96, width: 124, flexShrink: 0, borderRadius: 10, background: "#ffe7d4", animation: "mpPulse 1.6s ease-in-out infinite" }} />
                <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: 8, padding: "4px 0" }}>
                  <div style={{ height: 12, width: "66%", borderRadius: 4, background: "#ffe7d4", animation: "mpPulse 1.6s ease-in-out infinite" }} />
                  <div style={{ height: 10, width: "33%", borderRadius: 4, background: "#ffe7d4", animation: "mpPulse 1.6s ease-in-out infinite" }} />
                  <div style={{ height: 10, width: "50%", borderRadius: 4, background: "#ffe7d4", animation: "mpPulse 1.6s ease-in-out infinite" }} />
                </div>
              </div>
            ))}
          </div>
        )}

        {!loading && showPromo && (
          <div style={{ margin: "10px 10px 0", display: "flex", alignItems: "center", gap: 8, borderRadius: 10, background: "rgba(15,110,86,.07)", padding: "6px 12px", fontSize: 12 }}>
            {promoVariant === "share" ? (
              <>
                <span style={{ flex: 1, color: "#4c6357" }}>Loving the deals? Tell a friend.</span>
                <button onClick={() => { posthog.capture("promo_clicked", { variant: "share" }); shareApp(); }} style={{ fontWeight: 700, color: "#0F6E56" }}>
                  Share
                </button>
              </>
            ) : (
              <>
                <span style={{ flex: 1, color: "#4c6357" }}>Add a library card to see your pass deals.</span>
                <button onClick={() => { posthog.capture("promo_clicked", { variant: "addcard" }); router.push("/account"); }} style={{ fontWeight: 700, color: "#0F6E56" }}>
                  Add card
                </button>
              </>
            )}
            <button onClick={dismissPromo} aria-label="Dismiss" style={{ padding: "0 4px", color: "#7e9488" }}>
              ✕
            </button>
          </div>
        )}

        {emptyState && (
          <div style={{ padding: "64px 24px", textAlign: "center" }}>
            <p style={{ margin: 0, fontSize: 14, fontWeight: 600, color: "#4c6357" }}>No places match</p>
            <p style={{ margin: "4px 0 0", fontSize: 12, color: "#7e9488" }}>{emptyHint}</p>
          </div>
        )}

        {!loading && !emptyState && (
          <div style={{ display: "flex", flexDirection: "column", gap: 10, padding: "8px 10px 0" }}>
            {items.map((r) => (
              <AttractionCard
                key={r.attr.id}
                row={r}
                unavailable={false}
                hasCards={hasCards}
                freeElsewhere={freeAttrIds.has(r.attr.id)}
                liked={favorites?.has(r.attr.id) ?? false}
                onLike={() => toggleLike(r.attr.id)}
                onBubble={setBubble}
                onBook={() => {
                  if (r.pick)
                    setBooking({ box: r.pick.box, attr: r.attr, date: flexible ? null : date });
                }}
                onOpen={() => router.push(`/a/${r.attr.slug}?d=${flexible ? "" : date}`)}
              />
            ))}
            {soldOutReady && sold.length > 0 && (
              <div style={{ padding: "4px 4px 0", fontSize: 12, fontWeight: 700, textTransform: "uppercase", letterSpacing: ".05em", color: "#4c6357" }}>
                Sold out for this day
              </div>
            )}
            {soldOutReady &&
              sold.map((r) => (
                <AttractionCard
                  key={r.attr.id}
                  row={r}
                  unavailable
                  hasCards={hasCards}
                  freeElsewhere={freeAttrIds.has(r.attr.id)}
                  liked={favorites?.has(r.attr.id) ?? false}
                  onLike={() => toggleLike(r.attr.id)}
                  onBubble={setBubble}
                  onBook={() => {}}
                  onOpen={() => router.push(`/a/${r.attr.slug}?d=${flexible ? "" : date}`)}
                />
              ))}
          </div>
        )}
        <div ref={sentinel} />
      </main>

      {bubble && (
        <>
          <div onClick={() => setBubble(null)} style={{ position: "fixed", inset: 0, zIndex: 60 }} />
          <div style={{ position: "fixed", zIndex: 61, top: bubble.top, left: bubble.left, transform: "translate(-50%,-100%)", maxWidth: 220, borderRadius: 10, border: "1px solid #ece2d6", background: "#fff", padding: "8px 12px", fontSize: 12, lineHeight: 1.35, boxShadow: "0 10px 26px -12px rgba(80,60,30,.35)" }}>
            <div style={{ fontWeight: 700, color: "#294d40" }}>{bubble.phrase}</div>
            <div style={{ marginTop: 2, color: "#4c6357" }}>{bubble.place}</div>
            {bubble.meta && <div style={{ marginTop: 1, color: "#8a8078" }}>{bubble.meta}</div>}
          </div>
        </>
      )}

      <BookingFlow
        booking={booking}
        cards={cards ?? []}
        onClose={() => setBooking(null)}
        onAddCard={() => router.push("/account")}
      />

      {calOpen && (
        <CalendarSheet
          selected={flexible ? null : date}
          maxISO={maxAvailabilityDate}
          onSelect={(iso) => {
            setDate(iso);
            setFlexible(false);
            setVisible(10);
            posthog.capture("date_selected", { mode: "calendar" });
          }}
          onClose={() => setCalOpen(false)}
        />
      )}

    </div>
  );
}
