"use client";

import Image from "next/image";
import { getVisibleUserInitials, type VisibleUser } from "@/lib/userDisplay";

const AVATAR_SIZES = {
  small: { className: "w-8 h-8", pixels: 32 },
  medium: { className: "w-10 h-10", pixels: 40 },
} as const;

interface FriendsPanelAvatarProps {
  user: VisibleUser;
  imageUrl?: string;
  size: keyof typeof AVATAR_SIZES;
  backgroundColor: string;
}

/** Round profile picture, or the user's initials when there is none. */
export function FriendsPanelAvatar({ user, imageUrl, size, backgroundColor }: FriendsPanelAvatarProps) {
  const { className, pixels } = AVATAR_SIZES[size];
  return (
    <div
      className={`${className} rounded-full flex items-center justify-center text-white text-sm font-medium`}
      style={{ backgroundColor }}
    >
      {imageUrl ? (
        <Image
          src={imageUrl}
          alt=""
          width={pixels}
          height={pixels}
          className="w-full h-full rounded-full object-cover"
        />
      ) : (
        getVisibleUserInitials(user)
      )}
    </div>
  );
}
