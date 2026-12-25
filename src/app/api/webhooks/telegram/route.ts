import { NextRequest, NextResponse } from "next/server";

import {
  handleTelegramUpdate,
  type TelegramUpdate,
} from "@/lib/telegram/bot";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(
  request: NextRequest,
) {
  const expectedSecret =
    process.env.TELEGRAM_WEBHOOK_SECRET?.trim();

  if (!expectedSecret) {
    console.error(
      "TELEGRAM_WEBHOOK_SECRET is not configured.",
    );

    return NextResponse.json(
      {
        error:
          "Webhook is not configured.",
      },
      {
        status: 503,
      },
    );
  }

  const receivedSecret =
    request.headers.get(
      "x-telegram-bot-api-secret-token",
    );

  if (
    !receivedSecret ||
    receivedSecret !== expectedSecret
  ) {
    return NextResponse.json(
      {
        error: "Unauthorized.",
      },
      {
        status: 401,
      },
    );
  }

  let update: TelegramUpdate;

  try {
    update =
      (await request.json()) as TelegramUpdate;
  } catch {
    return NextResponse.json(
      {
        error: "Invalid JSON.",
      },
      {
        status: 400,
      },
    );
  }

  if (
    !update ||
    typeof update.update_id !==
      "number"
  ) {
    return NextResponse.json(
      {
        error:
          "Invalid Telegram update.",
      },
      {
        status: 400,
      },
    );
  }

  try {
    await handleTelegramUpdate(
      update,
    );

    return NextResponse.json({
      ok: true,
    });
  } catch (error) {
    console.error(
      "Telegram webhook processing failed:",
      error,
    );

    /*
     * We already received a valid Telegram
     * update, so acknowledge it instead of
     * causing Telegram to repeatedly resend
     * the same update.
     */
    return NextResponse.json({
      ok: false,
    });
  }
}

export async function GET() {
  return NextResponse.json({
    ok: true,
    service:
      "telegram-webhook",
  });
}