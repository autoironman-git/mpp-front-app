"use client";

import Image from "next/image";
import { useState } from "react";

// hero_image_local (R2 CDN, optimized by next/image) with runtime fallback
// to the original hero_image URL (arbitrary host → plain <img>), then to a
// branded placeholder.
export default function SmartImage({
  local,
  remote,
  alt,
  sizes,
  className,
}: {
  local: string | null;
  remote: string | null;
  alt: string;
  sizes: string;
  className?: string;
}) {
  const [stage, setStage] = useState<"local" | "remote" | "none">(
    local ? "local" : remote ? "remote" : "none",
  );

  if (stage === "local" && local) {
    return (
      <Image
        src={local}
        alt={alt}
        fill
        sizes={sizes}
        className={className}
        style={{ objectFit: "cover" }}
        onError={() => setStage(remote ? "remote" : "none")}
      />
    );
  }
  if (stage === "remote" && remote) {
    // Fallback host is arbitrary — next/image can't optimize it.
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={remote}
        alt={alt}
        loading="lazy"
        className={className}
        style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover" }}
        onError={() => setStage("none")}
      />
    );
  }
  return (
    <div className="absolute inset-0 flex items-center justify-center bg-sheet text-2xl">
      🏛️
    </div>
  );
}
