import { describe, expect, it } from "vitest";
import { getHomePromo, homePromoDismissalKey } from "./home-promo";

describe("getHomePromo", () => {
  it("uses a versioned dismissal key so legacy promo state cannot hide onboarding", () => {
    expect(homePromoDismissalKey("2026-07-26")).toBe(
      "mp_home_promo_v2_dismissed_2026-07-26",
    );
  });

  it("asks a loaded zero-card customer to add a card", () => {
    expect(
      getHomePromo({
        cardCount: 0,
        dataReady: true,
        dismissed: false,
      }),
    ).toBe("addcard");
  });

  it("switches to sharing after the customer adds a card", () => {
    expect(
      getHomePromo({
        cardCount: 1,
        dataReady: true,
        dismissed: false,
      }),
    ).toBe("share");
  });

  it("hides either message after dismissal", () => {
    expect(
      getHomePromo({
        cardCount: 0,
        dataReady: true,
        dismissed: true,
      }),
    ).toBeNull();
    expect(
      getHomePromo({
        cardCount: 1,
        dataReady: true,
        dismissed: true,
      }),
    ).toBeNull();
  });

  it("does not flash the add-card message while queries are loading", () => {
    expect(
      getHomePromo({
        cardCount: null,
        dataReady: true,
        dismissed: false,
      }),
    ).toBeNull();
    expect(
      getHomePromo({
        cardCount: 0,
        dataReady: false,
        dismissed: false,
      }),
    ).toBeNull();
  });
});
