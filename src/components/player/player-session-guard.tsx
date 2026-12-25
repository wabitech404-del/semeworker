"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { clearPlayerWalletCache } from "@/lib/player-wallet-cache";
import {
  LoaderCircle,
  RefreshCw,
  ShieldAlert,
} from "lucide-react";
import {
  clearSessionVerified,
  markSessionVerified,
  wasSessionRecentlyVerified,
} from "@/lib/player-session-cache";

type SessionState =
  | "loading"
  | "authenticated"
  | "unauthenticated"
  | "error";

interface AuthMeResponse {
  player: {
    id: string;
    status: string;
  } | null;
  admin: {
    id: string;
    email: string;
    role: string;
  } | null;
}

async function verifyPlayerSession(): Promise<SessionState> {
  const response = await fetch("/api/auth/me", {
    method: "GET",
    credentials: "include",
    cache: "no-store",
    headers: {
      Accept: "application/json",
    },
  });

  if (response.status === 401 || response.status === 403) {
    return "unauthenticated";
  }

  if (!response.ok) {
    return "error";
  }

  const data = (await response.json()) as AuthMeResponse;

  if (!data.player) return "unauthenticated";
  if (data.player.status !== "ACTIVE") return "unauthenticated";

  return "authenticated";
}

export function PlayerSessionGuard({
  children,
}: {
  children: React.ReactNode;
}) {
  const router = useRouter();

  const [status, setStatus] = useState<SessionState>("loading");
  const cacheApplied = useRef(false);

  useEffect(() => {
    let active = true;

    // First mount only: if the landing page just verified the session,
    // trust it and render children immediately to avoid a flash.
    // We still run the real verification in the background below.
    if (!cacheApplied.current) {
      cacheApplied.current = true;
      if (wasSessionRecentlyVerified()) {
        setStatus("authenticated");
      }
    }

    verifyPlayerSession()
      .then((result) => {
        if (!active) return;
        setStatus(result);
        if (result === "authenticated") {
          markSessionVerified();
        } else {
          clearSessionVerified();
          if (result === "unauthenticated") {
    clearPlayerWalletCache();
  }
        }
      })
      .catch(() => {
        if (!active) return;
        setStatus("error");
        clearSessionVerified();
      });

    return () => {
      active = false;
    };
  }, []);

  const retrySession = useCallback(async () => {
    setStatus("loading");

    try {
      const result = await verifyPlayerSession();
      setStatus(result);

      if (result === "authenticated") {
        markSessionVerified();
      } else {
        clearSessionVerified();
        if (result === "unauthenticated") {
    clearPlayerWalletCache();
  }
      }
    } catch {
      setStatus("error");
      clearSessionVerified();
    }
  }, []);

  const handleReturnToEntry = useCallback(() => {
    const search = window.location.search;
    router.replace(search ? `/${search}` : "/");
  }, [router]);

  // --- Loading: bare spinner, no text (kills the "authenticate" feeling) ---
  if (status === "loading") {
    return (
      <div className="player-session-screen" role="status" aria-label="Loading">
        <LoaderCircle className="player-loading-icon" size={30} />
      </div>
    );
  }

  if (status === "unauthenticated") {
    return (
      <div className="player-session-screen">
        <ShieldAlert size={34} />

        <h1>Player login required</h1>

        <p>
          Please sign in with your Telegram account to access
          TENKIR BINGO.
        </p>

        <button
          type="button"
          className="player-primary-button"
          onClick={handleReturnToEntry}
        >
          Return to entry page
        </button>
      </div>
    );
  }

  if (status === "error") {
    return (
      <div className="player-session-screen">
        <ShieldAlert size={34} />

        <h1>Unable to verify your session</h1>

        <p>
          We could not check your player account. Please check
          your connection and try again.
        </p>

        <button
          type="button"
          className="player-primary-button"
          onClick={() => void retrySession()}
        >
          <RefreshCw size={17} />
          Try again
        </button>
      </div>
    );
  }

  return <>{children}</>;
}