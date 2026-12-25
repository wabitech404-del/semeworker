
import "server-only";

import { drawNextNumber } from "@/lib/game/draw-service";
import { verifyRoundIntegrity } from "@/lib/game/round-integrity";

export async function processDrawingRound(roundId: string) {
  const result = await drawNextNumber(roundId);

  if (result.kind !== "DRAWN") {
    return result;
  }

  // Verify the committed database state before announcing the draw.
  const integrity = await verifyRoundIntegrity(roundId);

  if (!integrity.valid) {
    throw new Error(
      `Round integrity verification failed: ${integrity.reason}`,
    );
  }

  // Publish only after the draw transaction has committed.
  // Connect your Supabase Realtime publisher here.
  return {
    kind: "DRAWN" as const,
    event: result.event,
  };
}
