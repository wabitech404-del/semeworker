import { NextRequest, NextResponse } from "next/server";

import { verifyTelegramInitData } from "@/lib/auth/telegram";
import { createPlayerSession } from "@/lib/auth/sessions";
import { registerOrUpdatePlayer } from "@/lib/player/register-player";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();

    if (typeof body.initData !== "string") {
      return NextResponse.json(
        {
          error: "initData is required.",
        },
        {
          status: 400,
        },
      );
    }

    /*
     * Verify Telegram's signed Mini App data.
     */
    const telegramUser =
      verifyTelegramInitData(body.initData);

    /*
     * Read Telegram start_param.
     *
     * Example:
     *
     * startapp=ref_A1B2C3
     */
    const initDataParams =
      new URLSearchParams(body.initData);

    const startParam =
      initDataParams.get("start_param");

    let referralCode: string | null = null;

    if (startParam?.startsWith("ref_")) {
      const candidate =
        startParam
          .slice(4)
          .trim()
          .toUpperCase();

      if (
        /^(?:[A-F0-9]{6}|[A-F0-9]{20})$/.test(
          candidate,
        )
      ) {
        referralCode = candidate;
      }
    }

    /*
     * Create or update the player.
     *
     * Phone is NOT passed here.
     *
     * It comes from the Telegram bot's
     * request_contact flow.
     */
    const player =
      await registerOrUpdatePlayer({
        telegramUserId:
          String(telegramUser.id),

        firstName:
          telegramUser.first_name,

        lastName:
          telegramUser.last_name,

        username:
          telegramUser.username,

        language:
          telegramUser.language_code,

        referralCode,
      });

    if (
      !["ACTIVE", "RESTRICTED"].includes(
        player.status,
      )
    ) {
      return NextResponse.json(
        {
          error:
            "Your account is currently unavailable. Please contact support.",
        },
        {
          status: 403,
        },
      );
    }

    /*
     * Telegram initData does NOT contain the
     * user's phone number.
     *
     * The bot must collect it first.
     *
     * Do not create a player session until
     * phone verification is complete.
     */
    if (!player.phoneNumber) {
      return NextResponse.json(
        {
          code: "PHONE_REQUIRED",
          error:
            "Please open the TENKIR BINGO bot and share your phone number before playing.",
        },
        {
          status: 409,
        },
      );
    }

    /*
     * Phone exists, so create the normal
     * player session.
     */
    await createPlayerSession(player.id);

    return NextResponse.json({
      ok: true,

      player: {
        id: player.id,
        firstName: player.firstName,
        username: player.telegramUsername,
        language: player.preferredLanguage,
        referralCode: player.referralCode,
      },
    });
  } catch (error) {
    console.error(
      "Telegram sign-in failed:",
      error,
    );

    return NextResponse.json(
      {
        error:
          "Telegram sign-in failed. Reopen the Mini App and try again.",
      },
      {
        status: 401,
      },
    );
  }
}