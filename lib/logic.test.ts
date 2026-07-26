import { describe, expect, it } from "vitest";
import {
  bookingUrl,
  configuredDefaultLocation,
  miles,
  offerLabel,
  parseDeal,
  summarizeHours,
  type Pass,
} from "./logic";

describe("configuredDefaultLocation", () => {
  it("resolves Cambridge 02138 through the ZIP centroid data", () => {
    expect(
      configuredDefaultLocation({
        defaultZip: "02138",
        siteUrl: "https://www.museumpapa.com",
      }),
    ).toEqual({ lat: 42.377, lon: -71.1256 });
  });

  it("rejects a configured ZIP missing from the centroid data", () => {
    expect(() =>
      configuredDefaultLocation({
        defaultZip: "00000",
        siteUrl: "https://www.museumpapa.com",
      }),
    ).toThrow("00000");
  });
});

describe("parseDeal (DB summary grammar)", () => {
  it("FREE", () => {
    const d = parseDeal("FREE", 20);
    expect(d.kind).toBe("free");
    expect(d.savings).toBe(20);
    expect(d.now).toBe("$0");
    expect(d.was).toBe(20);
  });
  it("-50% (DB percent format)", () => {
    const d = parseDeal("-50%", 30);
    expect(d.kind).toBe("percent");
    expect(d.badge).toBe("50% off");
    expect(d.savings).toBe(15);
    expect(d.now).toBe("$15");
  });
  it("-$5 (DB amount-off format)", () => {
    const d = parseDeal("-$5", 20);
    expect(d.kind).toBe("amount_off");
    expect(d.savings).toBe(5);
    expect(d.now).toBe("$15");
  });
  it("$9/person (fixed price)", () => {
    const d = parseDeal("$9/person", 25);
    expect(d.kind).toBe("fixed");
    expect(d.now).toBe("$9");
    expect(d.savings).toBe(16);
  });
  it("discount (unknown)", () => {
    const d = parseDeal("discount", 25);
    expect(d.kind).toBe("discount");
    expect(d.now).toBeNull();
  });
  it("no adult price", () => {
    const d = parseDeal("-50%", null);
    expect(d.savings).toBeNull();
    expect(d.now).toBeNull();
  });
});

describe("offerLabel", () => {
  it("normalizes DB formats", () => {
    expect(offerLabel("FREE")).toBe("Free");
    expect(offerLabel("-50%")).toBe("50% off");
    expect(offerLabel("-$5")).toBe("$5 off");
    expect(offerLabel("$9/person")).toBe("$9");
    expect(offerLabel("discount")).toBe("Discount");
  });
});

describe("miles", () => {
  it("haversine, rounded to 0.1", () => {
    const wakefield = { lat: 42.5045951, lon: -71.071918 };
    const boston = { lat: 42.3601, lon: -71.0589 };
    const d = miles(wakefield, boston)!;
    expect(d).toBeGreaterThan(9);
    expect(d).toBeLessThan(11);
    expect(miles(null, boston)).toBeNull();
  });
});

describe("summarizeHours", () => {
  it("uniform daily hours", () => {
    const h = Object.fromEntries(
      ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"].map(
        (d) => [d, "10:00-17:00"],
      ),
    );
    expect(summarizeHours(h)).toBe("Open daily 10am–5pm");
  });
  it("closed days", () => {
    const h = {
      monday: null, tuesday: "10:00-17:00", wednesday: "10:00-17:00",
      thursday: "10:00-17:00", friday: "10:00-17:00",
      saturday: "10:00-17:00", sunday: "10:00-17:00",
    };
    expect(summarizeHours(h)).toBe("10am–5pm · closed Mon");
  });
  it("null", () => {
    expect(summarizeHours(null)).toBeNull();
  });
});

describe("bookingUrl", () => {
  const pass = {
    source_url: "https://example.assabetinteractive.com/museum-passes/by-museum/zoo/",
  } as Pass;
  it("rewrites by-museum to by-date", () => {
    expect(bookingUrl(pass, "2026-07-26")).toBe(
      "https://example.assabetinteractive.com/museum-passes/by-date/2026-july/26/zoo/",
    );
  });
  it("passes through without date", () => {
    expect(bookingUrl(pass, null)).toBe(pass.source_url);
  });
});
