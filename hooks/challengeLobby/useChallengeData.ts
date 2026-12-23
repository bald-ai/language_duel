import { useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { getReadyLanguages } from "@/lib/themes/languageVersions";
import { getThemeItemCount } from "@/lib/themes/themeContent";

export function useChallengeData(shouldLoad: boolean) {
  const queryArgs = shouldLoad ? {} : "skip";
  const friends = useQuery(api.friends.getFriends, queryArgs);
  const themes = useQuery(api.themes.getThemes, queryArgs);
  const pendingChallenges = useQuery(api.challenges.getPendingChallenges, queryArgs);
  const currentUser = useQuery(api.users.getCurrentUser, queryArgs);

  const viewer =
    currentUser === undefined
      ? undefined
      : currentUser === null
        ? null
        : {
            _id: currentUser._id,
            name: currentUser.name,
            nickname: currentUser.nickname,
            discriminator: currentUser.discriminator,
            learningLanguage: currentUser.learningLanguage,
          };

  return {
    users: friends?.map((friend) => ({
      _id: friend.friendId,
      name: friend.name,
      imageUrl: friend.imageUrl,
      nickname: friend.nickname,
      discriminator: friend.discriminator,
      learningLanguage: friend.learningLanguage,
    })),
    // Which themes can be picked depends on the viewer's language, so the list
    // counts as loading until the viewer is known.
    themes: currentUser === undefined ? undefined : themes?.map((theme) => ({
      _id: theme._id,
      name: theme.name,
      contentType: theme.contentType,
      itemCount: getThemeItemCount(theme),
      readyLanguages: getReadyLanguages(theme),
    })),
    pendingChallenges,
    viewer,
  };
}
