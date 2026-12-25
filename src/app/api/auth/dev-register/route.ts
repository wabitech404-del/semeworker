
import { NextRequest, NextResponse } from "next/server";
import { createPlayerSession } from "@/lib/auth/sessions";
import { registerOrUpdatePlayer } from "@/lib/player/register-player";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  // ---------------------------------------------------------
  // TEST REGISTRATION
  //
  // This route is intentionally available for testing.
  //
  // To enable it on the deployed server:
  //
  // ENABLE_DEV_PLAYER_REGISTRATION=true
  //
  // When this variable is not true, the route is disabled.
  // ---------------------------------------------------------

  if (
    process.env.ENABLE_DEV_PLAYER_REGISTRATION !== "true"
  ) {
    return NextResponse.json(
      {
        error:
          "Development registration is disabled.",
      },
      { status: 404 },
    );
  }

  try {
    const body = await request.json();

    const name =
      typeof body.name === "string"
        ? body.name.trim()
        : "";

    const phone =
      typeof body.phone === "string"
        ? body.phone.trim()
        : "";

    const testUserId =
      typeof body.testUserId === "string"
        ? body.testUserId
        : "";

    // ---------------------------------------------------------
    // Validate name
    // ---------------------------------------------------------

    if (
      !name ||
      name.length < 2 ||
      name.length > 100
    ) {
      return NextResponse.json(
        {
          error: "Please enter a valid name.",
        },
        { status: 400 },
      );
    }

    // ---------------------------------------------------------
    // Validate phone
    // ---------------------------------------------------------

    if (
      !phone ||
      phone.length < 7 ||
      phone.length > 20
    ) {
      return NextResponse.json(
        {
          error:
            "Please enter a valid phone number.",
        },
        { status: 400 },
      );
    }

    // ---------------------------------------------------------
    // Validate test browser identity
    // ---------------------------------------------------------

    if (
      !/^DEV-[0-9a-f-]{36}$/i.test(
        testUserId,
      )
    ) {
      return NextResponse.json(
        {
          error:
            "Invalid development test identity.",
        },
        { status: 400 },
      );
    }

    // ---------------------------------------------------------
    // Convert full name to existing player fields
    //
    // "Abebe Kebede"
    //   firstName = Abebe
    //   lastName  = Kebede
    //
    // "Abebe"
    //   firstName = Abebe
    //   lastName  = null
    // ---------------------------------------------------------

    const nameParts = name
      .split(/\s+/)
      .filter(Boolean);

    const firstName =
      nameParts[0] ?? "";

    const lastName =
      nameParts.length > 1
        ? nameParts
            .slice(1)
            .join(" ")
        : null;

    // ---------------------------------------------------------
    // Register / update test player
    // ---------------------------------------------------------

    const player =
      await registerOrUpdatePlayer({
        telegramUserId: testUserId,

        firstName,

        lastName,

        username: null,

        phoneNumber: phone,

        // Keep test registration in English
        // for now. Your existing player system
        // can still change language later.
        language: "en",
      });

    // ---------------------------------------------------------
    // Make sure player is active
    // ---------------------------------------------------------

    if (player.status !== "ACTIVE") {
      return NextResponse.json(
        {
          error:
            "This player account is not active.",
        },
        { status: 403 },
      );
    }

    // ---------------------------------------------------------
    // Create player session
    // ---------------------------------------------------------

    await createPlayerSession(
      player.id,
    );

    return NextResponse.json({
      ok: true,

      player: {
        id: player.id,

        name: [
          player.firstName,
          player.lastName,
        ]
          .filter(Boolean)
          .join(" "),

        phoneNumber:
          player.phoneNumber,

        language:
          player.preferredLanguage,
      },
    });
  } catch (error) {
    console.error(
      "Development player registration failed:",
      error,
    );

    return NextResponse.json(
      {
        error:
          "Could not create the test player account.",
      },
      { status: 500 },
    );
  }
}
