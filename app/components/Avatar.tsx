"use client";

import { useState } from "react";
import Image from "next/image";
import { useAppearanceColors } from "@/app/components/AppearanceProvider";

interface AvatarProps {
  src?: string;
  name: string;
  size: number;
  borderColor: string;
}

/**
 * Shared Avatar component that handles broken image URLs by falling back
 * to a letter placeholder.
 */
export function Avatar({
  src,
  name,
  size,
  borderColor,
}: AvatarProps) {
  const colors = useAppearanceColors();
  const [error, setError] = useState(false);

  // Fallback initials (max 2 characters)
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .map((n) => n[0])
    .join("")
    .slice(0, 2)
    .toUpperCase() || "?";

  if (src && !error) {
    return (
      <Image
        src={src}
        alt={name}
        width={size}
        height={size}
        onError={() => setError(true)}
        className="rounded-full border-2 object-cover shrink-0"
        style={{ borderColor }}
      />
    );
  }

  return (
    <div
      className="rounded-full border-2 flex items-center justify-center shrink-0"
      style={{
        width: size,
        height: size,
        backgroundColor: colors.primary.dark,
        borderColor,
      }}
    >
      <span
        className="font-bold select-none"
        style={{
          color: colors.neutral.DEFAULT,
          fontSize: size * 0.4,
        }}
      >
        {initials}
      </span>
    </div>
  );
}

