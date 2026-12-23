import { useCallback, useMemo, useState } from "react";
import { useMutation, useQuery } from "convex/react";
import type { FunctionArgs } from "convex/server";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import type { ThemeWithOwner } from "@/convex/themes";
import type { ContentTypeTab } from "../components/ThemeList";
import { toast } from "sonner";

type UseThemeListControllerParams = {
  deletingThemeId: Id<"themes"> | null;
  duplicatingThemeId: Id<"themes"> | null;
  onOpenTheme: (theme: ThemeWithOwner) => void;
  onDeleteTheme: (themeId: Id<"themes">, themeName: string) => void;
  onDuplicateTheme: (themeId: Id<"themes">) => void;
  onGenerateNew: () => void;
  onBack: () => void;
};

/**
 * The list shows exactly one view at a time. Modeling it as a discriminated
 * union makes the mutual exclusion structural instead of something each setter
 * has to enforce by hand-clearing the other flags.
 */
export type ListFilter =
  | { kind: "all" }
  | { kind: "mine" }
  | { kind: "friend"; friendId: Id<"users"> }
  | { kind: "archived" };

function toQueryArgs(filter: ListFilter): FunctionArgs<typeof api.themes.getThemes> {
  switch (filter.kind) {
    case "archived":
      return { archivedOnly: true };
    case "mine":
      return { myThemesOnly: true };
    case "friend":
      return { filterByFriendId: filter.friendId };
    case "all":
      return {};
  }
}

export function useThemeListController(params: UseThemeListControllerParams) {
  const [filter, setFilter] = useState<ListFilter>({ kind: "all" });
  const [showFriendFilterModal, setShowFriendFilterModal] = useState(false);
  const [contentTypeTab, setContentTypeTab] = useState<ContentTypeTab>("all");

  const rawThemesQuery = useQuery(api.themes.getThemes, toQueryArgs(filter));
  const friends = useQuery(api.friends.getFriends);
  const toggleArchiveMutation = useMutation(api.themes.toggleThemeArchive);

  // Kept stable while loading so the list does not refilter on every render.
  const themes = useMemo(() => rawThemesQuery ?? [], [rawThemesQuery]);
  const selectedFriend =
    filter.kind === "friend"
      ? (friends?.find((friend) => friend.friendId === filter.friendId) ?? null)
      : null;

  const applyFilter = (nextFilter: ListFilter) => {
    setFilter(nextFilter);
    setShowFriendFilterModal(false);
  };

  const handleToggleArchive = useCallback(
    async (themeId: Id<"themes">) => {
      try {
        const isArchived = await toggleArchiveMutation({ themeId });
        toast.success(isArchived ? "Theme archived" : "Theme unarchived");
      } catch {
        toast.error("Failed to update archive status");
      }
    },
    [toggleArchiveMutation]
  );

  return {
    listProps: {
      themes,
      deletingThemeId: params.deletingThemeId,
      duplicatingThemeId: params.duplicatingThemeId,
      onOpenTheme: params.onOpenTheme,
      onDeleteTheme: params.onDeleteTheme,
      onDuplicateTheme: params.onDuplicateTheme,
      onGenerateNew: params.onGenerateNew,
      onBack: params.onBack,
      filter,
      selectedFriend,
      onOpenFriendFilter: () => setShowFriendFilterModal(true),
      onClearFriendFilter: () => applyFilter({ kind: "all" }),
      onToggleShowArchived: () =>
        setFilter((current) => (current.kind === "archived" ? { kind: "all" } : { kind: "archived" })),
      onToggleArchive: handleToggleArchive,
      contentTypeTab,
      onContentTypeTabChange: setContentTypeTab,
    },
    friendFilterModalProps: {
      isOpen: showFriendFilterModal,
      friends: friends ?? [],
      onSelectFriend: (friendId: Id<"users">) => applyFilter({ kind: "friend", friendId }),
      onShowAll: () => applyFilter({ kind: "all" }),
      onShowMyThemes: () => applyFilter({ kind: "mine" }),
      onClose: () => setShowFriendFilterModal(false),
    },
  };
}
