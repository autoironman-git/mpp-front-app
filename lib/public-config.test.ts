import { describe, expect, it } from "vitest";
import { parsePublicConfig } from "./public-config";

describe("parsePublicConfig", () => {
  it("accepts a configured ZIP and HTTPS site URL", () => {
    expect(
      parsePublicConfig({
        NEXT_PUBLIC_DEFAULT_ZIP: "02138",
        NEXT_PUBLIC_SITE_URL: "https://www.museumpapa.com",
      }),
    ).toEqual({
      defaultZip: "02138",
      siteUrl: "https://www.museumpapa.com",
    });
  });

  it("rejects a missing or invalid default ZIP", () => {
    expect(() =>
      parsePublicConfig({
        NEXT_PUBLIC_DEFAULT_ZIP: undefined,
        NEXT_PUBLIC_SITE_URL: "https://www.museumpapa.com",
      }),
    ).toThrow("NEXT_PUBLIC_DEFAULT_ZIP");
    expect(() =>
      parsePublicConfig({
        NEXT_PUBLIC_DEFAULT_ZIP: "2138",
        NEXT_PUBLIC_SITE_URL: "https://www.museumpapa.com",
      }),
    ).toThrow("NEXT_PUBLIC_DEFAULT_ZIP");
  });

  it("rejects a missing or non-HTTP site URL", () => {
    expect(() =>
      parsePublicConfig({
        NEXT_PUBLIC_DEFAULT_ZIP: "02138",
        NEXT_PUBLIC_SITE_URL: undefined,
      }),
    ).toThrow("NEXT_PUBLIC_SITE_URL");
    expect(() =>
      parsePublicConfig({
        NEXT_PUBLIC_DEFAULT_ZIP: "02138",
        NEXT_PUBLIC_SITE_URL: "ftp://www.museumpapa.com",
      }),
    ).toThrow("NEXT_PUBLIC_SITE_URL");
  });
});
