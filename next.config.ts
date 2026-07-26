import type { NextConfig } from "next";
import { withSentryConfig } from "@sentry/nextjs";

const nextConfig: NextConfig = {
  outputFileTracingRoot: __dirname,
  images: {
    remotePatterns: [
      // hero_image_local lives on Cloudflare R2 public CDN
      { protocol: "https", hostname: "*.r2.dev" },
    ],
  },
  // PostHog reverse proxy — production domains block *.posthog.com
  // (same fix as mpp-admin-portal).
  skipTrailingSlashRedirect: true,
  async rewrites() {
    const host =
      process.env.NEXT_PUBLIC_POSTHOG_HOST ?? "https://us.i.posthog.com";
    const assets = host
      .replace("us.i", "us-assets.i")
      .replace("eu.i", "eu-assets.i");
    return [
      { source: "/ingest/static/:path*", destination: `${assets}/static/:path*` },
      { source: "/ingest/array/:path*", destination: `${assets}/array/:path*` },
      { source: "/ingest/:path*", destination: `${host}/:path*` },
    ];
  },
};

export default withSentryConfig(nextConfig, {
  org: process.env.SENTRY_ORG,
  project: process.env.SENTRY_PROJECT,
  silent: !process.env.CI,
  widenClientFileUpload: true,
});
