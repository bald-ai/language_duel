"use client";

import type { ReactNode } from "react";
import { useBackground } from "./BackgroundProvider";

interface ThemedPageProps {
  children: ReactNode;
  className?: string;
}

/** Full-height page over the background picture the user picked. */
export function ThemedPage({ children, className = "" }: ThemedPageProps) {
  const portraitImage = `/${useBackground().background}`;
  // Every background has a 16:9 variant next to it: background_2.jpg -> background_2-wide.jpg.
  const wideImage = portraitImage.replace(/\.jpg$/, "-wide.jpg");

  return (
    <div className={`min-h-dvh flex flex-col relative ${className}`}>
      <div style={{ position: "fixed", inset: 0, zIndex: -1 }}>
        <picture style={{ display: "block", width: "100%", height: "100%" }}>
          {/* Landscape viewports get the wide variant; portrait falls back to the <img>. */}
          <source media="(min-aspect-ratio: 1/1)" srcSet={wideImage} />
          <img
            src={portraitImage}
            alt=""
            loading="eager"
            style={{
              width: "100%",
              height: "100%",
              objectFit: "cover",
              objectPosition: "50% 30%",
              transform: "translateZ(0)",
            }}
          />
        </picture>
      </div>

      {children}
    </div>
  );
}
