"use client";

import React, { useState } from "react";
import Image from "next/image";

export function FacultyPortrait({
  name,
  initials,
  photoUrl,
}: {
  name: string;
  initials: string;
  photoUrl?: string;
}) {
  const cleanUrl = photoUrl?.trim() ?? "";
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const showImage = cleanUrl.length > 0 && failedUrl !== cleanUrl;
  const isCustomSrc = !cleanUrl.includes("images.unsplash.com");

  return (
    <div
      style={{
        position: "relative",
        height: "196px",
        backgroundColor: showImage
          ? "var(--brand-limestone)"
          : "var(--brand-sage-deep)",
        borderBottom: "1px solid var(--color-border-subtle)",
        overflow: "hidden",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      {showImage ? (
        <Image
          src={cleanUrl}
          alt={name}
          width={600}
          height={450}
          unoptimized={isCustomSrc}
          sizes="(max-width: 640px) 100vw, (max-width: 1080px) 50vw, 280px"
          onError={() => setFailedUrl(cleanUrl)}
          style={{
            width: "100%",
            height: "100%",
            objectFit: "cover",
            objectPosition: "top",
            display: "block",
          }}
        />
      ) : (
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            gap: "10px",
            padding: "16px",
            textAlign: "center",
          }}
        >
          <div
            style={{
              width: "68px",
              height: "68px",
              borderRadius: "4px",
              border: "1px solid rgba(253, 251, 247, 0.28)",
              backgroundColor: "rgba(253, 251, 247, 0.08)",
              color: "#FDFBF7",
              fontFamily: "var(--font-display)",
              fontSize: "1.625rem",
              fontWeight: 700,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            {initials}
          </div>
          <span
            style={{
              width: "32px",
              height: "2px",
              backgroundColor: "var(--brand-brick)",
            }}
          />
        </div>
      )}
    </div>
  );
}
