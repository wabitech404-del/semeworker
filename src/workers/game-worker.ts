
import "server-only";

import { config } from "dotenv";

config();

const POLL_INTERVAL_MS = Number(
  process.env.GAME_WORKER_POLL_INTERVAL_MS ?? 1000,
);

let stopping = false;

const sleep = (ms: number) =>
  new Promise<void>((resolve) => {
    setTimeout(resolve, ms);
  });

const shutdown = (signal: string) => {
  if (stopping) {
    return;
  }

  stopping = true;
  console.info(`[game-worker] Received ${signal}. Shutting down...`);
};

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));

async function main() {
  const [
    { prisma },
    {
      processAvailableSalesClosures,
      processAvailableDrawingRounds,
      processAvailableSettlements,
    },
    { processNextRound },
    { processAvailableSystemJoins },
  ] = await Promise.all([
    import("@/lib/prisma"),
    import("@/workers/draw-worker"),
    import("@/lib/game/round-service"),
    import("@/lib/system/system-player-join-service"),
  ]);

  await prisma.$connect();

  console.info("[game-worker] Database connected.");

  try {
    while (!stopping) {
      const startedAt = Date.now();

      try {
        // ---------------------------------------------------------
        // 1. Close expired sales
        // ---------------------------------------------------------
        const salesResults = await processAvailableSalesClosures();

        for (const item of salesResults) {
          if ("error" in item) {
            console.error(
              `[game-worker] Sales closing failed for ${item.roundId}: ${item.error}`,
            );
          } else {
            console.info(
              `[game-worker] Sales closing checked for ${item.roundId}: ${item.reason}`,
              item.result,
            );
          }
        }

        // ---------------------------------------------------------
        // 1.5. Spawn system players into eligible SALES_OPEN rounds
        // ---------------------------------------------------------
        try {
          const systemJoinResults =
            await processAvailableSystemJoins();

          for (const item of systemJoinResults) {
            if (item.error) {
              console.error(
                `[game-worker] System join failed for ${item.roundId}: ${item.error}`,
              );
            } else if (item.result?.status === "PROCESSED") {
              console.info(
                `[game-worker] System players for ${item.roundId}: ${item.result.botsJoined} bots, ${item.result.cardsCreated} cards.`,
              );
            } else if (
              item.result?.status === "SKIPPED_TOO_MANY_REAL_PLAYERS"
            ) {
              console.info(
                `[game-worker] Skipped system players for ${item.roundId}: ${item.result.realPlayerCount} real players already present.`,
              );
            }
          }
        } catch (error) {
          console.error(
            "[game-worker] System join cycle failed:",
            error,
          );
        }

        // ---------------------------------------------------------
        // 2. Process rounds ready for drawing
        // ---------------------------------------------------------
        const drawingResults =
          await processAvailableDrawingRounds();

        for (const item of drawingResults) {
          if ("error" in item) {
            console.error(
              `[game-worker] Drawing failed for ${item.roundId}: ${item.error}`,
            );
          } else {
            console.info(
              `[game-worker] Drawing checked for ${item.roundId}:`,
              item.result,
            );
          }
        }
      } catch (error) {
        console.error(
          "[game-worker] Processing cycle failed:",
          error,
        );
      }

      // -----------------------------------------------------------
      // 3. Process rounds ready for settlement
      // -----------------------------------------------------------
      try {
        const settlementResults =
          await processAvailableSettlements();

        for (const item of settlementResults) {
          if ("error" in item) {
            console.error(
              `[game-worker] Settlement failed for ${item.roundId}: ${item.error}`,
            );
          } else {
            console.info(
              `[game-worker] Settlement checked for ${item.roundId}:`,
              item.result,
            );
          }
        }
      } catch (error) {
        console.error(
          "[game-worker] Settlement cycle failed:",
          error,
        );
      }

      // -----------------------------------------------------------
      // 4. Process the next-round scheduler
      // -----------------------------------------------------------
      try {
        const result = await processNextRound();

        if (result.kind === "OPENED") {
          console.info(
            `[game-worker] Round ${result.round.roundNumber.toString()} opened automatically.`,
          );
        } else if (result.kind === "WAIT_BREAK") {
          console.info(
            `[game-worker] Waiting for the next-round break until ${result.opensAt.toISOString()}.`,
          );
        }
      } catch (error) {
        console.error(
          "[game-worker] Next-round scheduler failed:",
          error,
        );
      }

      // -----------------------------------------------------------
      // 5. Maintain the configured polling interval
      // -----------------------------------------------------------
      await sleep(
        Math.max(
          0,
          POLL_INTERVAL_MS - (Date.now() - startedAt),
        ),
      );
    }
  } finally {
    await prisma.$disconnect();

    console.info("[game-worker] Database disconnected.");
  }

  console.info("[game-worker] Worker stopped.");
}

main().catch((error) => {
  console.error("[game-worker] Fatal error:", error);
  process.exitCode = 1;
});
