"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import posthog from "posthog-js";
import { PostHogProvider } from "posthog-js/react";
import { useState } from "react";

if (typeof window !== "undefined" && process.env.NEXT_PUBLIC_POSTHOG_KEY) {
  posthog.init(process.env.NEXT_PUBLIC_POSTHOG_KEY, {
    // Proxied through next.config.ts rewrites — production domains
    // block direct *.posthog.com requests.
    api_host: "/ingest",
    // ui_host is the PostHog app domain (no ".i."), per the proxy strategy
    // in mpp-admin-portal/docs/archived/posthog-analytics.md
    ui_host: (process.env.NEXT_PUBLIC_POSTHOG_HOST ?? "https://us.i.posthog.com").replace(".i.posthog.com", ".posthog.com"),
    defaults: "2025-05-24",
    capture_pageleave: true,
  });
  posthog.register({
    app_env: process.env.NEXT_PUBLIC_VERCEL_ENV ?? "development",
  });
}

export default function Providers({ children }: { children: React.ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: { staleTime: 60_000, retry: 1 },
        },
      }),
  );

  return (
    <PostHogProvider client={posthog}>
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    </PostHogProvider>
  );
}
