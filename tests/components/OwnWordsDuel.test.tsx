import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { getFunctionName, type FunctionReference } from "convex/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { OwnWordsDuelModal } from "@/app/components/modals/OwnWordsDuelModal";
import { OwnWordsInviteModal } from "@/app/components/modals/OwnWordsInviteModal";
import type { OwnWordsInvite } from "@/app/components/modals/OwnWordsInviteModal";
import type { ModalTheme } from "@/app/components/modals/types";
import { PartnerAnswerLine } from "@/app/duel/[duelId]/components/PartnerAnswerLine";
import { getPartnerAnswer } from "@/app/duel/[duelId]/hooks/duelSessionTypes";
import { getOpponentPickOnMyBoard } from "@/app/duel/[duelId]/hooks/duelViewModelHelpers";
import { OwnWordsResults } from "@/app/game/components/duel/OwnWordsResults";
import { NotificationsTab } from "@/app/notifications/components/NotificationsTab";
import { NOTIFICATION_TYPES } from "@/app/notifications/constants";
import type { Id } from "@/convex/_generated/dataModel";
import type { LearningLanguage } from "@/lib/languages";
import { viewerSafeDuel } from "@/tests/testUtils/languageFixtures";

const mocks = vi.hoisted(() => ({
  push: vi.fn(),
  toastError: vi.fn(),
  accept: vi.fn(),
  decline: vi.fn(),
  invites: undefined as unknown,
  themes: undefined as unknown,
  notifications: [] as unknown[],
}));

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: mocks.push }) }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: mocks.toastError } }));
vi.mock("convex/react", () => ({
  useQuery: () => mocks.invites,
  useMutation: (mutation: FunctionReference<"mutation">) =>
    getFunctionName(mutation) === "challenges:declineChallenge" ? mocks.decline : mocks.accept,
}));
vi.mock("@/hooks/useWeeklyGoalThemeIds", () => ({ useWeeklyGoalThemeIds: () => new Set() }));
vi.mock("@/hooks/challengeLobby/useChallengeData", () => ({
  useChallengeData: () => ({ themes: mocks.themes }),
}));
vi.mock("@/app/notifications/hooks/useNotifications", () => ({
  useNotifications: () => ({ notifications: mocks.notifications, isLoading: false, actions: {} }),
}));

const theme = (
  id: string,
  contentType: ModalTheme["contentType"],
  itemCount: number,
  readyLanguages: LearningLanguage[]
): ModalTheme => ({
  _id: id as Id<"themes">,
  name: id.toUpperCase(),
  contentType,
  itemCount,
  readyLanguages,
});
const THEMES = [
  theme("kitchen", "word", 5, ["fr"]),
  theme("dinner", "sentence", 3, ["fr"]),
  theme("garden", "word", 4, ["es"]),
];
const ALICE = { _id: "alice" as Id<"users">, nickname: "Alice", learningLanguage: "es" as const };
const BOB = { _id: "bob" as Id<"users">, nickname: "Bob", learningLanguage: "fr" as const };
const CHALLENGE_ID = "challenge" as Id<"challenges">;
const invite = {
  challengeId: CHALLENGE_ID,
  challenger: ALICE,
  challengerLanguage: "es",
  challengerThemeNames: ["AIRPORT"],
  challengerRounds: { words: 8, sentences: 0 },
  isChallengerReady: true,
  suggestedLanguage: "fr",
  duelDifficultyPreset: "hard",
} as unknown as OwnWordsInvite;

beforeEach(() => {
  vi.clearAllMocks();
  mocks.invites = [invite];
  mocks.themes = THEMES;
  mocks.notifications = [];
});

const click = (testId: string) => fireEvent.click(screen.getByTestId(testId));

describe("starting an own-words duel", () => {
  function renderCreate(invites: OwnWordsInvite[] = []) {
    const handlers = { onCreate: vi.fn(), onOpenInvite: vi.fn() };
    render(
      <OwnWordsDuelModal
        users={[ALICE]}
        viewer={BOB}
        themes={THEMES}
        invites={invites}
        isCreating={false}
        onClose={vi.fn()}
        onNavigateToThemes={vi.fn()}
        {...handlers}
      />
    );
    return handlers;
  }

  it("sends only the player's own language and themes", () => {
    const { onCreate } = renderCreate();
    expect(screen.getByTestId("own-words-modal-next")).toBeDisabled();
    click("duel-modal-opponent-alice");
    expect(screen.getByTestId("own-words-modal-next")).toBeDisabled();
    click("own-words-modal-theme-kitchen");
    click("own-words-modal-theme-dinner");
    click("own-words-modal-next");
    click("duel-modal-difficulty-medium");
    expect(screen.getByTestId("own-words-modal-review")).toHaveTextContent(
      "You bring5 words and 3 sentences"
    );
    click("own-words-modal-create");
    expect(onCreate).toHaveBeenCalledExactlyOnceWith({
      opponentId: "alice",
      language: "fr",
      themeIds: ["kitchen", "dinner"],
      duelDifficultyPreset: "medium",
    });
  });

  it("drops themes that aren't ready in a newly picked language", () => {
    renderCreate();
    click("duel-modal-opponent-alice");
    expect(screen.getByTestId("own-words-modal-theme-garden")).toBeDisabled();
    click("own-words-modal-theme-kitchen");
    click("own-words-modal-language-es");
    expect(screen.getByTestId("own-words-modal-next")).toBeDisabled();
    expect(screen.getByTestId("own-words-modal-theme-garden")).toBeEnabled();
  });

  it("offers a friend's waiting challenge first", () => {
    const { onOpenInvite } = renderCreate([invite]);
    click(`own-words-modal-open-${CHALLENGE_ID}`);
    expect(onOpenInvite).toHaveBeenCalledExactlyOnceWith(CHALLENGE_ID);
  });
});

describe("answering an own-words challenge", () => {
  it("shows the friend's side and starts with the player's own words", async () => {
    mocks.accept.mockResolvedValue({ duelId: "duel" });
    const onClose = vi.fn();
    render(<OwnWordsInviteModal challengeId={CHALLENGE_ID} onClose={onClose} />);
    expect(screen.getByTestId("own-words-invite-challenger")).toHaveTextContent(
      "Alice playsESHardAIRPORT8 words"
    );
    expect(screen.getByTestId("own-words-invite-start")).toBeDisabled();
    click("own-words-invite-theme-kitchen");
    expect(screen.getByTestId("own-words-invite-rounds")).toHaveTextContent("5 rounds each.");
    click("own-words-invite-start");
    await waitFor(() => expect(mocks.push).toHaveBeenCalledWith("/duel/duel"));
    expect(mocks.accept).toHaveBeenCalledExactlyOnceWith({
      challengeId: CHALLENGE_ID,
      language: "fr",
      themeIds: ["kitchen"],
    });
    expect(onClose).toHaveBeenCalledOnce();
  });

  it("can't start with nothing to play against the friend's words", () => {
    render(<OwnWordsInviteModal challengeId={CHALLENGE_ID} onClose={vi.fn()} />);
    click("own-words-invite-theme-dinner");
    expect(screen.getByTestId("own-words-invite-rounds")).toHaveTextContent("pick a word theme");
    expect(screen.getByTestId("own-words-invite-start")).toBeDisabled();
  });

  it("keeps the player's pick when starting fails", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.accept.mockRejectedValue(new Error("offline"));
    render(<OwnWordsInviteModal challengeId={CHALLENGE_ID} onClose={vi.fn()} />);
    click("own-words-invite-theme-kitchen");
    click("own-words-invite-start");
    await waitFor(() => expect(mocks.toastError).toHaveBeenCalledOnce());
    expect(screen.getByTestId("own-words-invite-start")).toBeEnabled();
    expect(mocks.push).not.toHaveBeenCalled();
  });

  it("says when the friend's themes can't be played, or the challenge is gone", () => {
    mocks.invites = [{ ...invite, isChallengerReady: false }];
    const { rerender } = render(<OwnWordsInviteModal challengeId={CHALLENGE_ID} onClose={vi.fn()} />);
    click("own-words-invite-theme-kitchen");
    expect(screen.getByTestId("own-words-invite-rounds")).toHaveTextContent("Ask for a new challenge");
    expect(screen.getByTestId("own-words-invite-start")).toBeDisabled();
    mocks.invites = [];
    rerender(<OwnWordsInviteModal challengeId={CHALLENGE_ID} onClose={vi.fn()} />);
    expect(screen.getByText("This challenge is no longer open.")).toBeInTheDocument();
  });

  it("opens from the notification, which can't be accepted without picking words", async () => {
    mocks.notifications = [
      {
        _id: "notification",
        type: NOTIFICATION_TYPES.CHALLENGE_INVITE,
        fromUser: ALICE,
        createdAt: Date.now(),
        status: "pending",
        payload: {
          challengeId: CHALLENGE_ID,
          themeName: "AIRPORT",
          languages: { challenger: "es", opponent: "fr" },
          ownWords: true,
        },
      },
    ];
    render(<NotificationsTab onClose={vi.fn()} />);
    expect(screen.getByText(/challenged you to an Own Words Duel/)).toHaveTextContent(
      "They play AIRPORT in Spanish, you play your own words."
    );
    expect(screen.queryByTestId("notification-notification-accept-challenge")).not.toBeInTheDocument();
    click("notification-notification-pick-own-words");
    expect(await screen.findByTestId("own-words-invite-start")).toBeInTheDocument();
  });
});

describe("seeing the other player's words", () => {
  const duel = viewerSafeDuel({
    viewerLanguage: "es",
    partnerLanguage: "fr",
    itemOrder: [0, 1],
    ownWordsRounds: [
      {
        viewer: { prompt: "suitcase", answer: "la maleta", pickedOption: "el maletín", isCorrect: false },
        partner: { prompt: "knife", answer: "le couteau", pickedOption: "le couteau", isCorrect: true },
      },
    ],
  });

  it("shows the partner's prompt, answer and result once the round is over", () => {
    const partnerAnswer = getPartnerAnswer(duel, 0, "Bob", null);
    render(<PartnerAnswerLine partnerAnswer={partnerAnswer!} />);
    expect(screen.getByTestId("partner-answer")).toHaveTextContent("BobFRknife →le couteaugot it");
    // The round being played now has nothing to show yet.
    expect(getPartnerAnswer(duel, 1, "Bob", null)).toBeNull();
  });

  it("never marks the partner's pick on the viewer's options, even in the same language", () => {
    const sameLanguage = { viewerLanguage: "es", partnerLanguage: "es" } as const;
    expect(getOpponentPickOnMyBoard(sameLanguage, "la maleta")).toBe("la maleta");
    expect(
      getOpponentPickOnMyBoard({ ...sameLanguage, ownWordsRounds: [] }, "la maleta")
    ).toBeNull();
  });

  it("lists both sides of every round in the results", () => {
    render(<OwnWordsResults duel={duel} theirName="Bob Smith" />);
    const results = within(screen.getByTestId("own-words-results"));
    expect(results.getByText("0/1")).toBeInTheDocument();
    expect(results.getByText("1/1")).toBeInTheDocument();
    expect(results.getByRole("listitem")).toHaveTextContent(
      "Wrong:suitcasela maletael maletínRight:knifele couteau"
    );
  });
});
