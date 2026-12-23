"use client";

import { useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { useAppearanceColors } from "@/app/components/AppearanceProvider";
import { Spinner } from "@/app/components/Spinner";
import { useNotificationCardActions } from "../hooks/useNotificationCardActions";
import { NotificationItem } from "./NotificationItem";

interface NotificationsTabProps {
    onClose: () => void;
}

/** Lists every notification with its actions. */
export function NotificationsTab({ onClose }: NotificationsTabProps) {
    const colors = useAppearanceColors();
    const notifications = useQuery(api.notifications.getNotifications);
    const actions = useNotificationCardActions(onClose);

    if (!notifications) {
        return (
            <div className="flex items-center justify-center py-12">
                <Spinner color={colors.primary.DEFAULT} className="w-6 h-6" />
            </div>
        );
    }

    if (notifications.length === 0) {
        return (
            <div
                className="flex flex-col items-center justify-center py-12 px-4 text-center"
                style={{ color: colors.text.muted }}
                data-testid="notifications-empty-state"
            >
                <BellOffIcon />
                <p className="mt-3 text-sm">No notifications</p>
                <p className="text-xs mt-1">You&apos;re all caught up!</p>
            </div>
        );
    }

    return (
        <div className="py-2" data-testid="notifications-tab">
            {notifications.map((notification) => (
                <NotificationItem
                    key={notification._id}
                    notification={notification}
                    actions={actions}
                />
            ))}
        </div>
    );
}

function BellOffIcon() {
    const colors = useAppearanceColors();
    return (
        <svg
            className="w-12 h-12"
            fill="none"
            viewBox="0 0 24 24"
            stroke={colors.neutral.light}
            strokeWidth={1.5}
        >
            <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M9.143 17.082a24.248 24.248 0 003.714.257c1.274 0 2.517-.114 3.714-.257m-7.428 0a24.248 24.248 0 01-3.518-.54m11.946.54a24.248 24.248 0 003.518-.54m-18 0a6.002 6.002 0 001.393-3.292A41.45 41.45 0 0112 3a41.45 41.45 0 017.857 10.29 6.002 6.002 0 001.393 3.292m0 0a3 3 0 01-2.25.999H5a3 3 0 01-2.25-.999m18 0L3 17.082"
            />
        </svg>
    );
}
