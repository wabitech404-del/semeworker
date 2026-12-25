import "server-only";

import {
  createClient,
  type SupabaseClient,
} from "@supabase/supabase-js";

type GameEventType =
  | "ROUND_CREATED"
  | "SALES_OPENED"
  | "SALES_CLOSED"
  | "ROUND_PAUSED"
  | "ROUND_RESUMED"
  | "NUMBER_DRAWN"
  | "ROUND_SETTLING"
  | "ROUND_COMPLETED"
  | "INTEGRITY_HOLD";

export type GameEvent = {
  type: GameEventType;
  roundId: string;
  roundNumber?: string;
  occurredAt: string;
  data?: Record<string, unknown>;
};

let supabase: SupabaseClient | null = null;

function getSupabase(): SupabaseClient {
  if (supabase) {
    return supabase;
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !serviceKey) {
    throw new Error(
      "Missing Supabase server environment variables.",
    );
  }

  supabase = createClient(url, serviceKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });

  return supabase;
}

export async function publishGameEvent(
  event: GameEvent,
): Promise<void> {
  const client = getSupabase();
  const channel = client.channel(`game-round:${event.roundId}`);

  try {
    const result = await channel.send({
      type: "broadcast",
      event: event.type,
      payload: event,
    });

    if (result !== "ok") {
      throw new Error(
        `Supabase broadcast failed: ${result}`,
      );
    }
  } finally {
    await client.removeChannel(channel);
  }
}

export async function publishRoundEvent(
  type: GameEventType,
  roundId: string,
  roundNumber?: bigint | string,
  data?: Record<string, unknown>,
): Promise<void> {
  await publishGameEvent({
    type,
    roundId,
    roundNumber:
      roundNumber === undefined
        ? undefined
        : String(roundNumber),
    occurredAt: new Date().toISOString(),
    data,
  });
}