// Pure business logic ported from the MuseumPapa prototype (app-lib.js),
// adapted to the DB model: passes are per-branch (pass.library_branch_id)
// and availability lives in mpp.pass_availability rows, not inline maps.

import type { PublicConfig } from "./public-config";
import { getPublicConfig } from "./public-config";
import ZIP_TABLE from "./zip-centroids.json";

export type Geo = { lat: number; lon: number };

export type Attraction = {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  website: string | null;
  phone: string | null;
  address: { street?: string; city?: string; state?: string; zip?: string } | null;
  lat: number | null;
  lon: number | null;
  hero_image: string | null;
  hero_image_local: string | null;
  prices: { audience: string; price: number | null }[] | null;
  reservation: { required?: string; booking_url?: string; notes?: string } | null;
  hours: Record<string, string | null> | null;
  hours_note: string | null;
};

export type Library = { id: string; slug: string; name: string; town: string };

export type Branch = {
  id: string;
  library_id: string;
  name: string;
  is_primary: boolean;
  lat: number | null;
  lon: number | null;
  address: unknown;
  phone: string | null;
  website: string | null;
};

export type Pass = {
  id: string;
  library_branch_id: string;
  attraction_id: string;
  pass_form: "digital_email" | "physical_coupon" | "physical_circ";
  source_url: string | null;
  coupon: {
    summary?: string;
    capacity?: { kind?: string; n?: number };
  } | null;
  // joined client-side:
  library_id: string;
  branch_name: string;
  branch_geo: Geo | null;
  lib_name: string;
  lib_town: string;
};

export type AvailStatus =
  | "available"
  | "limited"
  | "booked"
  | "unavailable"
  | "closed"
  | "none";

// ── dates ───────────────────────────────────────────────────────────────────
const pad = (n: number) => (n < 10 ? `0${n}` : String(n));
export function toISO(d: Date) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
export function fromISO(iso: string) {
  const [y, m, day] = iso.split("-").map(Number);
  return new Date(y, m - 1, day);
}
export function todayISO() {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return toISO(d);
}
export function addDaysISO(iso: string, n: number) {
  const d = fromISO(iso);
  d.setDate(d.getDate() + n);
  return toISO(d);
}
const MON_ABBR = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export function shortDate(iso: string) {
  const d = fromISO(iso);
  return `${MON_ABBR[d.getMonth()]} ${d.getDate()}`;
}
// ── distance ────────────────────────────────────────────────────────────────
const toRad = (d: number) => (d * Math.PI) / 180;
export function miles(a: Geo | null | undefined, b: Geo | null | undefined) {
  if (!a || !b) return null;
  const R = 3958.8;
  const dLat = toRad(b.lat - a.lat);
  const dLon = toRad(b.lon - a.lon);
  const s =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return Math.round(2 * R * Math.asin(Math.sqrt(s)) * 10) / 10;
}

// ── geo ─────────────────────────────────────────────────────────────────────
export function zipToLocation(zip: string | null | undefined): Geo | null {
  if (!zip) return null;
  return (ZIP_TABLE as Record<string, Geo>)[zip.trim().slice(0, 5)] ?? null;
}
export function configuredDefaultLocation(
  config: PublicConfig = getPublicConfig(),
): Geo {
  const location = zipToLocation(config.defaultZip);
  if (!location) {
    throw new Error(
      `Configured default ZIP ${config.defaultZip} is missing from ZIP centroid data.`,
    );
  }
  return location;
}

// ── hours ───────────────────────────────────────────────────────────────────
export const DAYS = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"];
export const DAY_ABBR: Record<string, string> = {
  monday: "Mon", tuesday: "Tue", wednesday: "Wed", thursday: "Thu",
  friday: "Fri", saturday: "Sat", sunday: "Sun",
};
function t12(h: number, m: number) {
  const ap = h >= 12 ? "pm" : "am";
  let hh = h % 12;
  if (hh === 0) hh = 12;
  return m ? `${hh}:${String(m).padStart(2, "0")}${ap}` : `${hh}${ap}`;
}
export function formatHoursRange(v: string | null | undefined) {
  if (!v) return null;
  const m = v.match(/(\d{1,2}):(\d{2})\s*-\s*(\d{1,2}):(\d{2})/);
  if (!m) return null;
  return `${t12(+m[1], +m[2])}–${t12(+m[3], +m[4])}`;
}
export function summarizeHours(hours: Record<string, string | null> | null) {
  if (!hours) return null;
  const ranges = DAYS.map((d) => formatHoursRange(hours[d]));
  const openIdx = ranges.map((r, i) => (r ? i : -1)).filter((i) => i >= 0);
  if (!openIdx.length) return null;
  const closed = DAYS.filter((_, i) => !ranges[i]);
  const openVals = openIdx.map((i) => ranges[i]);
  if (new Set(openVals).size === 1) {
    const h = openVals[0];
    if (!closed.length) return `Open daily ${h}`;
    if (closed.length <= 2)
      return `${h} · closed ${closed.map((d) => DAY_ABBR[d]).join(" & ")}`;
    return `${openIdx.map((i) => DAY_ABBR[DAYS[i]]).join(", ")} ${h}`;
  }
  const wd = [0, 1, 2, 3, 4].map((i) => ranges[i]);
  const we = [5, 6].map((i) => ranges[i]);
  if (wd.every((x) => x && x === wd[0]) && we.every((x) => x && x === we[0]))
    return `Mon–Fri ${wd[0]} · Sat–Sun ${we[0]}`;
  const segs: string[] = [];
  let i = 0;
  while (i < 7) {
    if (!ranges[i]) {
      i++;
      continue;
    }
    let j = i;
    while (j + 1 < 7 && ranges[j + 1] === ranges[i]) j++;
    segs.push(
      `${i === j ? DAY_ABBR[DAYS[i]] : `${DAY_ABBR[DAYS[i]]}–${DAY_ABBR[DAYS[j]]}`} ${ranges[i]}`,
    );
    i = j + 1;
  }
  return segs.join(" · ");
}

// ── method ──────────────────────────────────────────────────────────────────
export type MethodKey = "email" | "pickup" | "pickup_return";
export function methodKey(form: Pass["pass_form"]): MethodKey {
  if (form === "digital_email") return "email";
  if (form === "physical_circ") return "pickup_return";
  return "pickup";
}
export const METHOD: Record<MethodKey, { word: string; tag: string; band: string; text: string; border: string }> = {
  email: { word: "Email", tag: "Email", band: "#0F6E56", text: "#0F6E56", border: "#9BCFBF" },
  pickup: { word: "Pickup", tag: "Pickup", band: "#E8A23D", text: "#B26F14", border: "#B26F14" },
  pickup_return: { word: "Pickup & Return", tag: "Pickup & Return", band: "#DD6C3C", text: "#B14E27", border: "#B14E27" },
};
export const FORM_LABEL: Record<Pass["pass_form"], string> = {
  digital_email: "Email",
  physical_coupon: "Pickup",
  physical_circ: "Pickup & Return",
};

// ── policy ──────────────────────────────────────────────────────────────────
export function capacityText(pass: Pass) {
  const c = pass.coupon?.capacity;
  if (!c || !c.n) return "";
  if (c.kind === "people" || !c.kind) return `Up to ${c.n} people`;
  return `${c.n} car${c.n > 1 ? "s" : ""}`;
}

// ── booking ─────────────────────────────────────────────────────────────────
const MONTHS_FULL = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
export function bookingUrl(pass: Pass, dateISO: string | null) {
  const url = pass.source_url || "";
  if (!dateISO || !url.includes("/by-museum/")) return url;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateISO);
  if (!m) return url;
  const [, y, mo, d] = m;
  return url.replace(
    "/by-museum/",
    `/by-date/${y}-${MONTHS_FULL[parseInt(mo, 10) - 1]}/${String(parseInt(d, 10))}/`,
  );
}

// ── supply ──────────────────────────────────────────────────────────────────
export type AvailMap = Map<string, AvailStatus>; // pass_id -> status for one date

export function statusForPass(availMap: AvailMap | undefined, passId: string): AvailStatus {
  return availMap?.get(passId) ?? "none";
}
export function isBookable(s: AvailStatus) {
  return s === "available" || s === "limited";
}
const STATUS_RANK: Record<AvailStatus, number> = {
  available: 0, limited: 1, booked: 2, unavailable: 3, closed: 4, none: 5,
};
export function bestStatus(passes: Pass[], availMap: AvailMap | undefined): AvailStatus {
  let best: AvailStatus = "none";
  for (const p of passes) {
    const st = statusForPass(availMap, p.id);
    if (STATUS_RANK[st] < STATUS_RANK[best]) best = st;
    if (best === "available") break;
  }
  return best;
}

const round = (n: number) => Math.round(n * 100) / 100;
const money = (n: number) => {
  const r = round(n);
  return Number.isInteger(r) ? `$${r}` : `$${r.toFixed(2)}`;
};

export type Deal = {
  kind: "free" | "percent" | "amount_off" | "fixed" | "discount";
  badge: string;
  savings: number | null;
  was: number | null;
  now: string | null;
};

export function parseDeal(summary: string | undefined, adult: number | null): Deal {
  const s = (summary || "").toLowerCase().trim();
  const mk = (
    kind: Deal["kind"],
    badge: string,
    savings: number | null,
    finalNum: number | null,
    now: string | null,
  ): Deal => ({
    kind, badge, savings,
    was:
      kind !== "discount" && adult != null && finalNum != null && adult > finalNum
        ? adult
        : null,
    now: kind === "discount" ? null : now,
  });
  if (s === "free") return mk("free", "Free", adult, 0, "$0");
  if (s.includes("half") || /\d+%\s*off/.test(s) || /^-\d+%$/.test(s)) {
    const pct = s.includes("half")
      ? 50
      : parseInt((s.match(/(\d+)%/) || [])[1] ?? "50", 10);
    const fin = adult != null ? round(adult * (1 - pct / 100)) : null;
    return mk(
      "percent", `${pct}% off`,
      adult != null ? round((adult * pct) / 100) : null,
      fin, fin != null ? money(fin) : null,
    );
  }
  const off = s.match(/\$([0-9.]+)\s*off/) ?? s.match(/^-\$([0-9.]+)$/);
  if (off) {
    const n = parseFloat(off[1]);
    const fin = adult != null ? round(adult - n) : null;
    return mk("amount_off", `$${n} off`, n, fin, fin != null ? money(fin) : null);
  }
  const fixed = s.match(/\$([0-9.]+)/);
  if (fixed) {
    const n = parseFloat(fixed[1]);
    return mk("fixed", money(n), adult != null ? round(adult - n) : null, n, money(n));
  }
  return mk("discount", "Discount", null, null, null);
}

export function offerLabel(summary: string | undefined) {
  const s = (summary || "").replace(/\s*\/\s*person\b/i, "").trim();
  const low = s.toLowerCase();
  if (low === "free") return "Free";
  const pct = low.match(/^-(\d+)%$/);
  if (pct) return `${pct[1]}% off`;
  const amt = low.match(/^-\$([0-9.]+)$/);
  if (amt) return `$${amt[1]} off`;
  if (low.startsWith("discount")) return "Discount";
  return s;
}

const FORM_RANK: Record<Pass["pass_form"], number> = {
  digital_email: 0,
  physical_coupon: 1,
  physical_circ: 2,
};

export function audiencePrice(a: Attraction, audience: string) {
  const p = (a.prices || []).find(
    (x) => x.audience === audience && x.price != null && x.price > 0,
  );
  return p ? p.price : null;
}
export function adultPrice(a: Attraction) {
  return audiencePrice(a, "adult");
}

export type PickupLoc = {
  libId: string;
  libName: string;
  town: string;
  pass: Pass;
  branchId?: string;
  branchName?: string;
  distance: number | null;
};

export type BuyBox = {
  form: Pass["pass_form"];
  deal: Deal;
  summary: string | undefined;
  capacity: number | null;
  nearest: PickupLoc;
  pickupLocations: PickupLoc[];
};

function byLocation(a: PickupLoc, b: PickupLoc) {
  if (a.distance == null && b.distance == null)
    return a.libName.localeCompare(b.libName);
  if (a.distance == null) return -1;
  if (b.distance == null) return 1;
  return a.distance - b.distance;
}

function finalNumber(deal: Deal) {
  if (deal.kind === "free") return 0;
  if (deal.now == null) return null;
  const m = deal.now.match(/([0-9.]+)/);
  return m ? parseFloat(m[1]) : null;
}

// Passes are per-branch in the DB, so each pass row IS a pickup location.
export function buyBoxes(
  attr: Attraction,
  passes: Pass[],
  heldLibs: Set<string>,
  user: Geo | null,
): BuyBox[] {
  const adult = adultPrice(attr);
  const groups = new Map<
    string,
    { form: Pass["pass_form"]; summary?: string; deal: Deal; capacity: number | null; locs: PickupLoc[] }
  >();
  for (const p of passes) {
    if (p.attraction_id !== attr.id || !heldLibs.has(p.library_id)) continue;
    const isEmail = p.pass_form === "digital_email";
    const key = `${p.pass_form}|${p.coupon?.summary}`;
    let g = groups.get(key);
    if (!g) {
      g = {
        form: p.pass_form,
        summary: p.coupon?.summary,
        deal: parseDeal(p.coupon?.summary, adult),
        capacity: p.coupon?.capacity?.n ?? null,
        locs: [],
      };
      groups.set(key, g);
    }
    g.locs.push({
      libId: p.library_id,
      libName: p.lib_name,
      town: p.lib_town,
      pass: p,
      branchId: p.library_branch_id,
      // DB gives every library a primary branch named like the library
      // itself — only surface a branch name when it adds information.
      branchName:
        p.branch_name && p.branch_name !== p.lib_name ? p.branch_name : undefined,
      distance: isEmail ? null : miles(user, p.branch_geo),
    });
  }
  const boxes = [...groups.values()].map((g) => {
    const locs = [...g.locs].sort(byLocation);
    return {
      form: g.form,
      deal: g.deal,
      summary: g.summary,
      capacity: g.capacity,
      nearest: locs[0],
      pickupLocations: locs,
    };
  });
  boxes.sort(
    (a, b) =>
      FORM_RANK[a.form] - FORM_RANK[b.form] ||
      (b.deal.savings ?? -1) - (a.deal.savings ?? -1),
  );
  return boxes;
}

export function listPick(boxes: BuyBox[]) {
  if (!boxes.length) return null;
  const emails = boxes.filter((b) => b.form === "digital_email");
  let box: BuyBox;
  if (emails.length) {
    box = [...emails].sort(
      (a, b) =>
        Number(b.deal.kind === "free") - Number(a.deal.kind === "free") ||
        (b.deal.savings ?? -1) - (a.deal.savings ?? -1),
    )[0];
  } else {
    const pickups = boxes.filter((b) => b.form === "physical_coupon");
    const pool = pickups.length
      ? pickups
      : boxes.filter((b) => b.form === "physical_circ");
    box = [...pool].sort(
      (a, b) => (a.nearest.distance ?? 9999) - (b.nearest.distance ?? 9999),
    )[0];
  }
  const hasOtherFreeOption =
    box.deal.kind !== "free" &&
    boxes.some((b) => b !== box && b.deal.kind === "free");
  return { box, hasOtherFreeOption };
}

export function cheapestForDate(
  attr: Attraction,
  passes: Pass[],
  heldLibs: Set<string>,
  availMap: AvailMap | undefined,
) {
  const adult = adultPrice(attr);
  let best: { score: number; summary?: string } | null = null;
  for (const p of passes) {
    if (p.attraction_id !== attr.id || !heldLibs.has(p.library_id)) continue;
    if (!isBookable(statusForPass(availMap, p.id))) continue;
    const deal = parseDeal(p.coupon?.summary, adult);
    const score =
      deal.kind === "free" ? -1 : (finalNumber(deal) ?? Number.POSITIVE_INFINITY);
    if (!best || score < best.score) best = { score, summary: p.coupon?.summary };
  }
  return best ? { label: offerLabel(best.summary) } : null;
}

export type Row = {
  attr: Attraction;
  adult: number | null;
  distance: number | null;
  boxes: BuyBox[];
  pick: { box: BuyBox; hasOtherFreeOption: boolean } | null;
};

export function buildRows(
  attractions: Attraction[],
  passes: Pass[],
  heldLibs: Set<string>,
  user: Geo | null,
): Row[] {
  const rows: Row[] = [];
  for (const attr of attractions) {
    const boxes = buyBoxes(attr, passes, heldLibs, user);
    if (!boxes.length) continue;
    rows.push({
      attr,
      adult: adultPrice(attr),
      distance: miles(user, attr.lat != null && attr.lon != null ? { lat: attr.lat, lon: attr.lon } : null),
      boxes,
      pick: listPick(boxes),
    });
  }
  rows.sort((a, b) => (a.distance ?? 9999) - (b.distance ?? 9999));
  return rows;
}

// Rows for users with no cards: every attraction, no offers.
export function allRows(attractions: Attraction[], user: Geo | null): Row[] {
  return attractions
    .map((attr) => ({
      attr,
      adult: adultPrice(attr),
      distance: miles(user, attr.lat != null && attr.lon != null ? { lat: attr.lat, lon: attr.lon } : null),
      boxes: [],
      pick: null,
    }))
    .sort((a, b) => (a.distance ?? 9999) - (b.distance ?? 9999));
}

// ── share ───────────────────────────────────────────────────────────────────
export async function shareApp(attractionName?: string) {
  const { siteUrl } = getPublicConfig();
  const text = attractionName
    ? `I found a great pass deal for ${attractionName} on MuseumPapa — come check it out too! 🎟️ ${siteUrl}`
    : `Free & half-price museum passes with your library card. 🎟️ ${siteUrl}`;
  if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
    try {
      await navigator.share({ title: "MuseumPapa", text });
      return "shared";
    } catch (e) {
      if (e instanceof DOMException && e.name === "AbortError") return "dismissed";
    }
  }
  try {
    await navigator.clipboard.writeText(text);
    return "copied";
  } catch {
    return "unavailable";
  }
}
