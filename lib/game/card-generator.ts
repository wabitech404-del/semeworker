
import "server-only";

import { randomInt } from "node:crypto";

export type BingoCardGrid = [
  [number, number, number, number, number],
  [number, number, number, number, number],
  [number, number, number, number, number],
  [number, number, number, number, number],
  [number, number, number, number, number],
];

const COLUMN_RANGES = [
  [1, 15],
  [16, 30],
  [31, 45],
  [46, 60],
  [61, 75],
] as const;

function shuffledRange(min: number, max: number): number[] {
  const values = Array.from(
    { length: max - min + 1 },
    (_, index) => min + index,
  );

  for (let i = values.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [values[i], values[j]] = [values[j], values[i]];
  }

  return values;
}

export function generateBingoCard(): BingoCardGrid {
  const columns = COLUMN_RANGES.map(([min, max]) =>
    shuffledRange(min, max).slice(0, 5),
  );

  const grid = Array.from({ length: 5 }, (_, row) =>
    Array.from({ length: 5 }, (_, col) => columns[col][row]),
  ) as BingoCardGrid;

  // Standard free center square.
  grid[2][2] = 0;

  return grid;
}

export function validateBingoCard(value: unknown): value is BingoCardGrid {
  if (!Array.isArray(value) || value.length !== 5) return false;

  const seen = new Set<number>();

  for (let row = 0; row < 5; row++) {
    if (!Array.isArray(value[row]) || value[row].length !== 5) {
      return false;
    }

    for (let col = 0; col < 5; col++) {
      const number = value[row][col];

      if (row === 2 && col === 2) {
        if (number !== 0) return false;
        continue;
      }

      const [min, max] = COLUMN_RANGES[col];

      if (
        !Number.isInteger(number) ||
        number < min ||
        number > max ||
        seen.has(number)
      ) {
        return false;
      }

      seen.add(number);
    }
  }

  return true;
}

export function getCardFingerprint(card: BingoCardGrid): string {
  return card.map((row) => row.join(",")).join("|");
}
