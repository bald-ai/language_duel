import { areUsersFriends, type FriendshipPair } from "./relationshipPolicy";
import type { Id } from "./types";

export type ThemeAccessData = {
    themeId: Id<"themes">;
    ownerId: Id<"users">;
    visibility: "private" | "shared";
};

export type ThemeEditData = Omit<ThemeAccessData, "themeId"> & { friendsCanEdit?: boolean };

/** A challenge or a duel: both grant their two players access to its themes. */
export type MatchAccessData = {
    challengerId: Id<"users">;
    opponentId: Id<"users">;
    themeIds: Id<"themes">[];
};

export type SoloPracticeAccessData = {
    userId: Id<"users">;
    themeIds: Id<"themes">[];
};

export type WeeklyGoalAccessData = {
    mode?: "solo" | "shared";
    creatorId: Id<"users">;
    partnerId?: Id<"users">;
    status: "draft" | "locked" | "grace_period" | "completed";
    themeIds: Id<"themes">[];
};

export type GoalThemeAttachmentData = {
    mode?: "solo" | "shared";
    creatorId: Id<"users">;
    partnerId?: Id<"users">;
};

export type ThemeAccessParams = {
    userId: Id<"users">;
    theme: ThemeAccessData;
    challenges: MatchAccessData[];
    duels: MatchAccessData[];
    soloPracticeSessions: SoloPracticeAccessData[];
    weeklyGoals: WeeklyGoalAccessData[];
    friendships: FriendshipPair[];
};

export function hasThemeAccess(params: ThemeAccessParams): boolean {
    const { userId, theme, challenges, duels, soloPracticeSessions, weeklyGoals, friendships } = params;

    return (
        isOwner(userId, theme) ||
        hasAccessViaMatch(userId, theme.themeId, challenges) ||
        hasAccessViaMatch(userId, theme.themeId, duels) ||
        hasAccessViaSoloPractice(userId, theme.themeId, soloPracticeSessions) ||
        hasAccessViaWeeklyGoal(userId, theme.themeId, weeklyGoals) ||
        hasAccessViaSharedTheme(userId, theme, friendships)
    );
}

function hasAccessViaSoloPractice(
    userId: Id<"users">,
    themeId: Id<"themes">,
    soloPracticeSessions: SoloPracticeAccessData[]
): boolean {
    return soloPracticeSessions.some(
        (session) => session.userId === userId && session.themeIds.includes(themeId)
    );
}

function isOwner(userId: Id<"users">, theme: Pick<ThemeAccessData, "ownerId">): boolean {
    return theme.ownerId === userId;
}

export function canEditTheme(
    userId: Id<"users">,
    theme: ThemeEditData,
    friendships: FriendshipPair[] = []
): boolean {
    if (isOwner(userId, theme)) {
        return true;
    }

    return (
        theme.visibility === "shared" &&
        theme.friendsCanEdit === true &&
        areUsersFriends(userId, theme.ownerId, friendships)
    );
}

function hasAccessViaMatch(
    userId: Id<"users">,
    themeId: Id<"themes">,
    matches: MatchAccessData[]
): boolean {
    return matches.some(
        (match) =>
            match.themeIds.includes(themeId) &&
            (match.challengerId === userId || match.opponentId === userId)
    );
}

function hasAccessViaWeeklyGoal(
    userId: Id<"users">,
    themeId: Id<"themes">,
    weeklyGoals: WeeklyGoalAccessData[]
): boolean {
    return weeklyGoals.some(
        (goal) =>
            goal.status === "draft" &&
            (goal.creatorId === userId || goal.partnerId === userId) &&
            goal.themeIds.includes(themeId)
    );
}

export function canAttachThemeToGoal({
    goal,
    theme,
}: {
    goal: GoalThemeAttachmentData;
    theme: { ownerId: Id<"users"> };
}): boolean {
    if (goal.mode === "solo") {
        return theme.ownerId === goal.creatorId;
    }

    return theme.ownerId === goal.creatorId || theme.ownerId === goal.partnerId;
}

function hasAccessViaSharedTheme(
    userId: Id<"users">,
    theme: ThemeAccessData,
    friendships: FriendshipPair[]
): boolean {
    return theme.visibility === "shared" && areUsersFriends(userId, theme.ownerId, friendships);
}
