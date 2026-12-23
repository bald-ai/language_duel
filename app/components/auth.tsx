"use client";

import { useEffect, useRef, type ReactNode, type Ref } from "react";
import { useRouter } from "next/navigation";
import {
  SignInButton,
  SignUpButton,
  SignedIn,
  SignedOut,
  UserButton,
  useAuth
} from "@clerk/nextjs";
import Image from "next/image";
import { useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { useNotificationPanel } from "@/app/notifications/hooks/useNotificationPanel";
import { NotificationPanel } from "@/app/notifications/components/NotificationPanel";
import { PANEL_TABS } from "@/app/notifications/constants";
import { usePresence } from "@/hooks/usePresence";

// Goal icon - updated to use SVG
const GoalIcon = () => (
  <Image
    src="/icons/goal.svg"
    alt="Weekly Goals"
    width={28}
    height={28}
    className="w-7 h-7 object-contain"
  />
);

// Combined bell + person icon for notifications & friends
const BellFriendsIcon = () => (
  <svg className="w-[42px] h-[42px]" fill="none" viewBox="0 0 28 28" stroke="currentColor" strokeWidth={1.8}>
    {/* Bell shape - slightly shifted left to make room for person */}
    <path
      strokeLinecap="round"
      strokeLinejoin="round"
      d="M13 18h4.5l-1.1-1.1a1.6 1.6 0 01-.4-1.1V12.5a4.8 4.8 0 00-3.2-4.5V7.5a1.6 1.6 0 10-3.2 0v.5A4.8 4.8 0 006.4 12.5v3.3c0 .43-.17.84-.48 1.14L5 18h4m4 0v.8a2.4 2.4 0 11-4.8 0V18m4.8 0H9.2"
    />
    {/* Person silhouette - positioned in bottom right */}
    <circle cx="21" cy="15" r="2.5" strokeWidth={1.8} />
    <path
      strokeLinecap="round"
      strokeLinejoin="round"
      d="M17 24c0-2.2 1.8-4 4-4s4 1.8 4 4"
    />
  </svg>
);

const RepetitionIcon = () => (
  <svg className="w-[34px] h-[34px]" fill="none" viewBox="0 0 28 28" stroke="currentColor" strokeWidth={1.8}>
    <path
      strokeLinecap="round"
      strokeLinejoin="round"
      d="M6.5 9.5A8 8 0 0119.7 6.6L22 9"
    />
    <path
      strokeLinecap="round"
      strokeLinejoin="round"
      d="M21.5 18.5A8 8 0 018.3 21.4L6 19"
    />
    <path strokeLinecap="round" strokeLinejoin="round" d="M22 4v5h-5" />
    <path strokeLinecap="round" strokeLinejoin="round" d="M6 24v-5h5" />
    <path strokeLinecap="round" strokeLinejoin="round" d="M14 9v5l3 2" />
  </svg>
);

// Primary app destinations reachable from the shell nav. Prefetched in one
// place (LeftNavButtons, which renders on the home + mock-online pages) so the
// warm-up logic isn't scattered across LeftNavButtons/RightNavButtons/HomePageClient.
const PRIMARY_NAV_PREFETCH_ROUTES = ["/goals", "/repetition", "/settings", "/themes"];

// Shared shape for the round icon nav buttons (bell, repetition, goals). `badge`
// renders as a sibling of the button inside the relative wrapper.
function NavIconButton({
  icon,
  onClick,
  title,
  testId,
  ariaLabel,
  buttonRef,
  badge,
}: {
  icon: ReactNode;
  onClick: () => void;
  title: string;
  testId: string;
  ariaLabel?: string;
  buttonRef?: Ref<HTMLButtonElement>;
  badge?: ReactNode;
}) {
  return (
    <div className="relative">
      <button
        ref={buttonRef}
        onClick={onClick}
        className="nav-icon-btn w-10 h-10 flex items-center justify-center"
        title={title}
        aria-label={ariaLabel}
        style={{ color: "var(--color-text)" }}
        data-testid={testId}
      >
        {icon}
      </button>
      {badge}
    </div>
  );
}

// Left navigation buttons (Bell, Repetition, Goals) - for signed-in users
export function LeftNavButtons() {
  const router = useRouter();
  const { isSignedIn } = useAuth();

  useEffect(() => {
    if (!isSignedIn) return;
    for (const route of PRIMARY_NAV_PREFETCH_ROUTES) {
      router.prefetch(route);
    }
  }, [isSignedIn, router]);

  // Notification system
  const notificationCount = useQuery(api.notifications.getNotificationCount) ?? 0;
  const panel = useNotificationPanel();
  const notificationTriggerRef = useRef<HTMLButtonElement>(null);

  if (!isSignedIn) return null;

  return (
    <div className="flex items-center gap-1 sm:gap-2 relative">
      <NavIconButton
        buttonRef={notificationTriggerRef}
        onClick={() => {
          if (panel.isOpen) {
            panel.close();
            return;
          }
          panel.switchTab(
            notificationCount > 0 ? PANEL_TABS.NOTIFICATIONS : PANEL_TABS.FRIENDS
          );
          panel.open();
        }}
        title="Notifications & Friends"
        ariaLabel={`Notifications${notificationCount > 0 ? ` (${notificationCount} unread)` : ""}`}
        testId="nav-notifications"
        icon={<BellFriendsIcon />}
        badge={
          notificationCount > 0 ? (
            <span
              className="absolute -top-1 -right-1 min-w-5 h-5 px-1 rounded-full text-xs font-bold flex items-center justify-center border-2 pointer-events-none animate-pulse"
              style={{
                backgroundColor: "var(--color-cta)",
                borderColor: "var(--color-background-elevated)",
                color: "var(--color-text)",
                boxShadow:
                  "0 0 6px color-mix(in srgb, var(--color-cta) 55%, transparent)",
              }}
            >
              {notificationCount > 9 ? "9+" : notificationCount}
            </span>
          ) : undefined
        }
      />

      <NavIconButton
        onClick={() => router.push("/repetition")}
        title="Spaced Repetition"
        ariaLabel="Spaced Repetition"
        testId="nav-repetition"
        icon={<RepetitionIcon />}
      />

      <NavIconButton
        onClick={() => router.push("/goals")}
        title="Weekly Goals"
        testId="nav-goals"
        icon={<GoalIcon />}
      />

      {/* Notification Panel dropdown - opens from left side */}
      <NotificationPanel
        isOpen={panel.isOpen}
        activeTab={panel.activeTab}
        onTabChange={panel.switchTab}
        onClose={panel.close}
        triggerRef={notificationTriggerRef}
      />
    </div>
  );
}

export function SignedInPresenceOwner() {
  usePresence();

  return null;
}

// Right navigation buttons (Settings and User) - for signed-in users
export function RightNavButtons() {
  const router = useRouter();
  const { isSignedIn } = useAuth();

  if (!isSignedIn) return null;

  return (
    <div className="flex items-center gap-1 sm:gap-2">
      {/* Settings button */}
      <div className="relative">
        <button
          onClick={() => router.push("/settings")}
          className="w-10 h-10 flex items-center justify-center transition-all hover:scale-105"
          title="Settings"
          data-testid="nav-settings"
        >
          <Image
            src="/settings.png"
            alt="Settings"
            width={28}
            height={28}
            className="-translate-y-[1px]"
          />
        </button>
      </div>

      {/* Clean UserButton - just for auth */}
      <div data-testid="nav-user-menu">
        <UserButton afterSignOutUrl="/" />
      </div>
    </div>
  );
}

// Auth buttons for sign in/up (shown when not signed in)
export function AuthButtons({ flash }: { flash?: boolean }) {
  return (
    <div className="flex items-center gap-3 relative">
      <SignedOut>
        <SignInButton mode="modal">
          <button
            className={`px-4 py-2 rounded-lg border-2 font-bold shadow-lg transition-colors ${flash ? "auth-hint-flash" : ""}`}
            style={{
              backgroundColor: "var(--color-secondary)",
              borderColor: "var(--color-secondary-light)",
              color: "var(--color-text)",
            }}
            data-testid="auth-sign-in"
          >
            Sign In
          </button>
        </SignInButton>
        <SignUpButton mode="modal">
          <button
            className={`px-4 py-2 rounded-lg border-2 font-bold shadow-lg transition-colors ${flash ? "auth-hint-flash" : ""}`}
            style={{
              backgroundColor: "var(--color-cta)",
              borderColor: "var(--color-cta-light)",
              color: "var(--color-text)",
            }}
            data-testid="auth-sign-up"
          >
            Sign Up
          </button>
        </SignUpButton>
      </SignedOut>
      <SignedIn>
        <RightNavButtons />
      </SignedIn>
    </div>
  );
}
