import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { InviteLanguageChoice } from "@/app/components/InviteLanguageChoice";
import { PartnerAnswerLine } from "@/app/duel/[duelId]/components/PartnerAnswerLine";
import { RelayOtherLanguageLine } from "@/app/duel/[duelId]/components/RelayOtherLanguageLine";
import { getRelayPlayedAnswer } from "@/app/duel/[duelId]/hooks/relaySessionTypes";
import { LanguageComparison } from "@/app/game/components/duel/LanguageComparison";
import type { Id } from "@/convex/_generated/dataModel";
import type { LearningLanguage } from "@/lib/languages";
import type { SessionWordItem } from "@/lib/sessionItems";
import { viewerSafeDuel } from "@/tests/testUtils/languageFixtures";

const mocks = vi.hoisted(() => ({ inviteOptions: undefined as unknown }));
vi.mock("convex/react", () => ({ useQuery: () => mocks.inviteOptions }));

const wordItem = (word: string, answer: string): SessionWordItem => ({
  kind: "word",
  word,
  answer,
  wrongAnswers: [],
  themeId: "theme" as Id<"themes">,
  themeName: "TOWN",
});

/** Alice learns German and looks at a duel with Bob, who learns French. */
const duel = viewerSafeDuel({
  viewerLanguage: "de",
  partnerLanguage: "fr",
  sessionItems: [wordItem("water", "das Wasser"), wordItem("school", "die Schule")],
  // Played in another order than stored, which the partner's answers follow too.
  itemOrder: [1, 0],
  partnerAnswers: ["l'eau (f)", "l'école (f)"],
  relayAssignedIndex: 0,
});

describe("PartnerAnswerLine", () => {
  it("shows the partner's word with the gender its article hides", () => {
    render(
      <PartnerAnswerLine
        partnerAnswer={{ name: "Bob", language: "fr", text: "l'eau (f)", isCorrect: true }}
      />
    );
    const line = screen.getByTestId("partner-answer");
    expect(line).toHaveTextContent("BobFRl'eau (f)got it");
    expect(screen.getByText("l'eau (f)")).toHaveAttribute("lang", "fr");
  });

  it("says when the partner missed it, and nothing when it was not their turn", () => {
    const answer = { name: "Bob", language: "de" as const, text: "gehen(Irr)" };
    const { rerender } = render(<PartnerAnswerLine partnerAnswer={{ ...answer, isCorrect: false }} />);
    expect(screen.getByTestId("partner-answer")).toHaveTextContent("BobDEgehenmissed it");
    rerender(<PartnerAnswerLine partnerAnswer={{ ...answer, isCorrect: null }} />);
    expect(screen.getByTestId("partner-answer")).toHaveTextContent(/^BobDEgehen$/);
  });
});

describe("RelayOtherLanguageLine", () => {
  it("shows the answerer how the picker says it", () => {
    render(<RelayOtherLanguageLine duel={duel} amAnswerer theirName="Bob" />);
    expect(screen.getByTestId("partner-answer")).toHaveTextContent("BobFRl'école (f)");
  });

  it("shows the picker their own word for what the partner just answered", () => {
    render(<RelayOtherLanguageLine duel={duel} amAnswerer={false} theirName="Bob" />);
    expect(screen.getByTestId("partner-answer")).toHaveTextContent("You would sayDEdie Schule");
  });

  it("stays out of a duel in one language", () => {
    const { container } = render(
      <RelayOtherLanguageLine duel={{ ...duel, partnerAnswers: null }} amAnswerer theirName="Bob" />
    );
    expect(container).toBeEmptyDOMElement();
  });
});

describe("getRelayPlayedAnswer", () => {
  it("reads the word that was asked, whichever side of the table you are on", () => {
    expect(getRelayPlayedAnswer(duel, true)).toBe("die Schule");
    expect(getRelayPlayedAnswer(duel, false)).toBe("l'école (f)");
    expect(getRelayPlayedAnswer({ ...duel, partnerAnswers: null }, false)).toBe("die Schule");
  });
});

describe("LanguageComparison", () => {
  it("lists every item in both languages, in the order it was played", () => {
    render(<LanguageComparison duel={duel} theirName="Bob Smith" />);
    expect(screen.getAllByRole("listitem").map((item) => item.textContent)).toEqual([
      "schooldie Schulel'école (f)",
      "waterdas Wasserl'eau (f)",
    ]);
  });

  it("is left out when both learn the same language", () => {
    const { container } = render(
      <LanguageComparison duel={{ ...duel, partnerAnswers: null }} theirName="Bob" />
    );
    expect(container).toBeEmptyDOMElement();
  });
});

describe("InviteLanguageChoice", () => {
  const onChange = vi.fn();

  function renderChoice(
    inviteeLanguages: LearningLanguage[] | undefined,
    isChallengerLanguageReady = true
  ) {
    const languages = { challenger: "de", opponent: "fr" } as const;
    mocks.inviteOptions = inviteeLanguages && {
      languages,
      inviteeLanguages,
      isChallengerLanguageReady,
    };
    render(
      <InviteLanguageChoice
        challengeId={"challenge" as Id<"challenges">}
        languages={languages}
        challengerName="Alice"
        value="fr"
        onChange={onChange}
        testIdPrefix="invite"
      />
    );
  }

  beforeEach(() => onChange.mockReset());

  it("offers the languages the themes are ready in", () => {
    renderChoice(["es", "fr"]);
    expect(screen.getByText("Alice answers in German")).toBeInTheDocument();
    expect(screen.getByTestId("invite-language-fr")).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByTestId("invite-language-de")).toBeDisabled();
    fireEvent.click(screen.getByTestId("invite-language-es"));
    expect(onChange).toHaveBeenCalledExactlyOnceWith("es");
  });

  it.each([[["fr"] as LearningLanguage[]], [undefined]])(
    "only states the languages when there is nothing to pick (%s)",
    (inviteeLanguages) => {
      renderChoice(inviteeLanguages);
      expect(screen.getByText("Alice answers in German, you answer in French")).toBeInTheDocument();
      expect(screen.queryByTestId("invite-language-fr")).not.toBeInTheDocument();
      expect(screen.queryByTestId("invite-not-ready")).not.toBeInTheDocument();
    }
  );

  it("offers a way on when a theme got words that are not in the invite's language", () => {
    renderChoice(["de"]);
    expect(screen.getByTestId("invite-language-fr")).toBeDisabled();
    expect(screen.getByTestId("invite-not-ready")).toHaveTextContent(
      "Something in these themes is not in French yet. Pick another language or ask Alice to add it."
    );
    fireEvent.click(screen.getByTestId("invite-language-de"));
    expect(onChange).toHaveBeenCalledExactlyOnceWith("de");
  });

  it("says who can help when the themes are ready in no language", () => {
    renderChoice([]);
    expect(screen.queryByTestId("invite-language-fr")).not.toBeInTheDocument();
    expect(screen.getByTestId("invite-not-ready")).toHaveTextContent(
      "Something in these themes is not in French yet. Ask Alice to add it."
    );
  });

  it("names the challenger's language when that is what keeps the duel from starting", () => {
    renderChoice([], false);
    expect(screen.queryByTestId("invite-language-es")).not.toBeInTheDocument();
    expect(screen.getByTestId("invite-not-ready")).toHaveTextContent(
      "Something in these themes is not in German yet. Ask Alice to add it."
    );
  });
});
