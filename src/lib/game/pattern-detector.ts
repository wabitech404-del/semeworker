
import {
  validateBingoCard,
  type BingoCardGrid,
} from "@/lib/game/card-generator";

export type WinningPattern =
  | "HORIZONTAL_LINE"
  | "VERTICAL_LINE"
  | "DIAGONAL"
  | "FOUR_CORNERS";

export interface PatternDetectionResult {
  isWinner: boolean;
  matchedPatterns: WinningPattern[];
  completedLines: {
    pattern: "HORIZONTAL_LINE" | "VERTICAL_LINE" | "DIAGONAL";
    positions: Array<[number, number]>;
  }[];
}

type DrawnNumbers = ReadonlySet<number> | readonly number[];

function createDrawnNumberSet(numbers: DrawnNumbers): Set<number> {
  return numbers instanceof Set ? new Set(numbers) : new Set(numbers);
}

function isMarked(
  card: BingoCardGrid,
  drawnNumbers: Set<number>,
  row: number,
  col: number,
): boolean {
  const number = card[row][col];

  // The center square is always free.
  return number === 0 || drawnNumbers.has(number);
}

function isCompleteLine(
  card: BingoCardGrid,
  drawnNumbers: Set<number>,
  positions: Array<[number, number]>,
): boolean {
  return positions.every(([row, col]) =>
    isMarked(card, drawnNumbers, row, col),
  );
}

export function detectWinningPatterns(
  card: unknown,
  drawnNumbers: DrawnNumbers,
): PatternDetectionResult {
  if (!validateBingoCard(card)) {
    throw new Error("Invalid Bingo card grid.");
  }

  const validCard = card as BingoCardGrid;
  const drawnSet = createDrawnNumberSet(drawnNumbers);

  const matchedPatterns = new Set<WinningPattern>();

  const completedLines: PatternDetectionResult["completedLines"] = [];

  // 1. Horizontal lines.
  for (let row = 0; row < 5; row++) {
    const positions: Array<[number, number]> = Array.from(
      { length: 5 },
      (_, col) => [row, col],
    );

    if (isCompleteLine(validCard, drawnSet, positions)) {
      matchedPatterns.add("HORIZONTAL_LINE");

      completedLines.push({
        pattern: "HORIZONTAL_LINE",
        positions,
      });
    }
  }

  // 2. Vertical lines.
  for (let col = 0; col < 5; col++) {
    const positions: Array<[number, number]> = Array.from(
      { length: 5 },
      (_, row) => [row, col],
    );

    if (isCompleteLine(validCard, drawnSet, positions)) {
      matchedPatterns.add("VERTICAL_LINE");

      completedLines.push({
        pattern: "VERTICAL_LINE",
        positions,
      });
    }
  }

  // 3. Diagonal lines (top-left to bottom-right).
  const mainDiagonal: Array<[number, number]> = Array.from(
    { length: 5 },
    (_, index) => [index, index],
  );

  if (isCompleteLine(validCard, drawnSet, mainDiagonal)) {
    matchedPatterns.add("DIAGONAL");

    completedLines.push({
      pattern: "DIAGONAL",
      positions: mainDiagonal,
    });
  }

  // 4. Diagonal lines (top-right to bottom-left).
  const reverseDiagonal: Array<[number, number]> = Array.from(
    { length: 5 },
    (_, index) => [index, 4 - index],
  );

  if (isCompleteLine(validCard, drawnSet, reverseDiagonal)) {
    matchedPatterns.add("DIAGONAL");

    completedLines.push({
      pattern: "DIAGONAL",
      positions: reverseDiagonal,
    });
  }

  // 5. Four corners.
  const corners: Array<[number, number]> = [
    [0, 0],
    [0, 4],
    [4, 0],
    [4, 4],
  ];

  if (isCompleteLine(validCard, drawnSet, corners)) {
    matchedPatterns.add("FOUR_CORNERS");
  }

  const patterns = Array.from(matchedPatterns);

  return {
    isWinner: patterns.length > 0,
    matchedPatterns: patterns,
    completedLines,
  };
}
