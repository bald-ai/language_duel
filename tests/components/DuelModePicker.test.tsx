import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { DuelModePicker } from "@/app/components/modals/DuelModePicker";
import { DUEL_MODE_OPTIONS } from "@/app/components/modals/challengeOptions";

describe("duel mode selection", () => {
  it("marks the selected mode and reports every available mode", () => {
    const onSelectMode = vi.fn();
    const { rerender } = render(<DuelModePicker selectedMode="pvp" onSelectMode={onSelectMode} dataTestIdPrefix="mode" />);
    for (const option of DUEL_MODE_OPTIONS) {
      const button = screen.getByTestId(`mode-${option.mode}`);
      expect(button).toHaveTextContent(option.label);
      expect(button).toHaveTextContent(option.description);
      expect(button).toHaveAttribute("aria-pressed", String(option.mode === "pvp"));
      fireEvent.click(button);
      expect(onSelectMode).toHaveBeenLastCalledWith(option.mode);
    }
    rerender(<DuelModePicker selectedMode="pve" onSelectMode={onSelectMode} dataTestIdPrefix="mode" />);
    expect(screen.getByTestId("mode-pve")).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByTestId("mode-pvp")).toHaveAttribute("aria-pressed", "false");
  });

  it("explains a disabled mode and leaves out modes that are not allowed", () => {
    const onSelectMode = vi.fn();
    render(
      <DuelModePicker
        selectedMode="pve"
        onSelectMode={onSelectMode}
        dataTestIdPrefix="mode"
        allowedModes={["pvp", "pve"]}
        disabledModes={{ pve: "Partner unavailable" }}
      />
    );
    expect(screen.queryByTestId("mode-relay")).toBeNull();
    expect(screen.queryByTestId("mode-tbt")).toBeNull();
    const disabled = screen.getByTestId("mode-pve");
    expect(disabled).toBeDisabled();
    expect(disabled).toHaveStyle({ opacity: "0.5" });
    expect(disabled).toHaveTextContent("Partner unavailable");
    fireEvent.click(disabled);
    expect(onSelectMode).not.toHaveBeenCalled();
    fireEvent.click(screen.getByTestId("mode-pvp"));
    expect(onSelectMode).toHaveBeenCalledExactlyOnceWith("pvp");
  });
});
