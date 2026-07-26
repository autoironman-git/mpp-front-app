export type PublicConfig = {
  defaultZip: string;
  siteUrl: string;
};

type PublicEnvironment = {
  NEXT_PUBLIC_DEFAULT_ZIP: string | undefined;
  NEXT_PUBLIC_SITE_URL: string | undefined;
};

export function parsePublicConfig(env: PublicEnvironment): PublicConfig {
  const defaultZip = env.NEXT_PUBLIC_DEFAULT_ZIP?.trim();
  if (!defaultZip || !/^\d{5}$/.test(defaultZip)) {
    throw new Error(
      "NEXT_PUBLIC_DEFAULT_ZIP must be configured as a five-digit ZIP code.",
    );
  }

  const siteUrl = env.NEXT_PUBLIC_SITE_URL?.trim();
  if (!siteUrl) {
    throw new Error("NEXT_PUBLIC_SITE_URL must be configured.");
  }

  let parsedSiteUrl: URL;
  try {
    parsedSiteUrl = new URL(siteUrl);
  } catch {
    throw new Error("NEXT_PUBLIC_SITE_URL must be a valid HTTP(S) URL.");
  }
  if (!["http:", "https:"].includes(parsedSiteUrl.protocol)) {
    throw new Error("NEXT_PUBLIC_SITE_URL must be a valid HTTP(S) URL.");
  }

  return { defaultZip, siteUrl };
}

export function getPublicConfig(): PublicConfig {
  return parsePublicConfig({
    NEXT_PUBLIC_DEFAULT_ZIP: process.env.NEXT_PUBLIC_DEFAULT_ZIP,
    NEXT_PUBLIC_SITE_URL: process.env.NEXT_PUBLIC_SITE_URL,
  });
}
