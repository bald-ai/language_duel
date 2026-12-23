import { useRef, useState } from "react";
import { reportDuelError } from "./duelErrors";

interface SentenceBuildArgs {
  /** The server's tile sequence, in the order the tiles were placed. */
  placedTileIndices: number[];
  locked: boolean;
  placeTile: (tileIndex: number) => Promise<unknown>;
  removeLastTile: () => Promise<unknown>;
  clearTiles: () => Promise<unknown>;
  checkSentence: () => Promise<{ correctnessMask: boolean[] }>;
}

/**
 * Build-and-confirm editing for a sentence board: tap to place, peel back from
 * the end, reset, and check the whole sentence. The server owns the tiles; the
 * only local state is the last check's per-tile result, which any edit clears.
 */
export function useSentenceBuild({
  placedTileIndices,
  locked,
  placeTile,
  removeLastTile,
  clearTiles,
  checkSentence,
}: SentenceBuildArgs) {
  const [correctnessMask, setCorrectnessMask] = useState<boolean[] | null>(null);
  const editCountRef = useRef(0);

  const isEmpty = placedTileIndices.length === 0;
  const confirmDisabled = locked || isEmpty || correctnessMask !== null;

  const markEdited = () => {
    editCountRef.current += 1;
    setCorrectnessMask(null);
  };

  const onTileClick = (tileIndex: number) => {
    if (locked) return;
    markEdited();

    const order = placedTileIndices.indexOf(tileIndex);
    if (order === -1) {
      placeTile(tileIndex).catch(reportDuelError("Could not place tile"));
    } else if (order === placedTileIndices.length - 1) {
      removeLastTile().catch(reportDuelError("Could not remove tile"));
    }
  };

  const onConfirm = () => {
    if (confirmDisabled) return;
    const editsAtCheck = editCountRef.current;
    checkSentence()
      .then((result) => {
        // The result describes the checked tiles, not whatever was tapped since.
        if (editCountRef.current === editsAtCheck) setCorrectnessMask(result.correctnessMask);
      })
      .catch(reportDuelError("Could not check sentence"));
  };

  const onReset = () => {
    if (locked || isEmpty) return;
    markEdited();
    clearTiles().catch(reportDuelError("Could not reset board"));
  };

  return { correctnessMask, confirmDisabled, onTileClick, onConfirm, onReset };
}
