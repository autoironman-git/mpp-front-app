import { describe, expect, it } from "vitest";
import { resolveAvailabilityEndDate } from "./availability";

describe("resolveAvailabilityEndDate", () => {
  it("uses the latest database date when it is current or future", () => {
    expect(resolveAvailabilityEndDate("2026-10-23", "2026-07-26")).toBe(
      "2026-10-23",
    );
    expect(resolveAvailabilityEndDate("2026-07-26", "2026-07-26")).toBe(
      "2026-07-26",
    );
  });

  it("uses today when the database has no availability rows", () => {
    expect(resolveAvailabilityEndDate(null, "2026-07-26")).toBe("2026-07-26");
  });

  it("uses today when the latest database date is stale", () => {
    expect(resolveAvailabilityEndDate("2026-07-25", "2026-07-26")).toBe(
      "2026-07-26",
    );
  });
});
