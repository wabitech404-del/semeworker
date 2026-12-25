"use client";

import Script from "next/script";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import type { FormEvent, ReactNode } from "react";
import { useRouter } from "next/navigation";
import { markSessionVerified } from "@/lib/player-session-cache";
import {
  ArrowRight,
  LoaderCircle,
  Phone,
  UserRound,
} from "lucide-react";

interface TelegramWebApp {
  initData: string;
  ready: () => void;
  expand: () => void;
}

declare global {
  interface Window {
    Telegram?: {
      WebApp?: TelegramWebApp;
    };
  }
}

type SessionCheck =
  | { authenticated: true }
  | { authenticated: false };

function getTestUserId() {
  const storageKey = "tenkir-dev-player-id";
  let id = localStorage.getItem(storageKey);
  if (!id) {
    id = `DEV-${crypto.randomUUID()}`;
    localStorage.setItem(storageKey, id);
  }
  return id;
}

async function checkSession(): Promise<SessionCheck> {
  try {
    const response = await fetch("/api/auth/me", {
      method: "GET",
      credentials: "include",
      cache: "no-store",
      headers: { Accept: "application/json" },
    });

    if (!response.ok) {
      return { authenticated: false };
    }

    const data = await response.json();
    return { authenticated: Boolean(data.player) };
  } catch {
    return { authenticated: false };
  }
}

function getTelegramWebApp(): TelegramWebApp | null {
  if (typeof window === "undefined") return null;
  return window.Telegram?.WebApp ?? null;
}

function getOpenDestination(open: string | null, action: string | null) {
  switch (open) {
    case "profile":
      return "/profile";

    case "wallet":
      if (action === "deposit") return "/wallet?action=deposit";
      if (action === "withdraw") return "/wallet?action=withdraw";
      return "/wallet";

    case "promote":
      return "/home?open=promote";

    case "promo":
      return "/home?open=promo";

    case "rules":
      return "/home?open=rules";

    case "play":
    case "home":
    default:
      return "/home";
  }
}

function redirectToDestination(router: ReturnType<typeof useRouter>) {
  if (typeof window === "undefined") return;

  const params = new URLSearchParams(window.location.search);
  router.replace(
    getOpenDestination(params.get("open"), params.get("action")),
  );
}

export default function LandingPage() {
  const router = useRouter();

  // Phase 1 — verify session *before* showing any auth UI.
  // Returning players see only a spinner and land straight on /home.
  const [booting, setBooting] = useState(true);

  // Phase 2 — Telegram Mini App detection + auth.
  const [telegramScriptLoaded, setTelegramScriptLoaded] = useState(false);
  const [telegramLoading, setTelegramLoading] = useState(false);
  const [telegramError, setTelegramError] = useState("");
  const [telegramPhoneRequired, setTelegramPhoneRequired] = useState(false);
  const [authSucceeded, setAuthSucceeded] = useState(false);

  const telegramAuthStarted = useRef(false);

  // Dev registration form state.
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  // --- 1. Boot: check session once. If authenticated, redirect immediately.
  useEffect(() => {
    let cancelled = false;

    (async () => {
      const session = await checkSession();
      if (cancelled) return;

      if (session.authenticated) {
        markSessionVerified();
        setBooting(true); // stay on the spinner while Next navigates
        redirectToDestination(router);
        return;
      }

      setBooting(false);
    })();

    return () => {
      cancelled = true;
    };
  }, [router]);

  // --- 2. Telegram authentication (only runs when actually in the Mini App).
  const authenticateTelegram = useCallback(async () => {
    const webApp = getTelegramWebApp();

    if (!webApp?.initData) return;
    if (telegramAuthStarted.current) return;

    telegramAuthStarted.current = true;
    setTelegramLoading(true);
    setTelegramError("");

    try {
      webApp.ready();
      webApp.expand();

      const response = await fetch("/api/auth/telegram", {
        method: "POST",
        credentials: "include",
        cache: "no-store",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify({ initData: webApp.initData }),
      });

      const data = await response.json();

      if (!response.ok) {
        if (response.status === 409 && data.code === "PHONE_REQUIRED") {
          setTelegramPhoneRequired(true);
        }
        throw new Error(data.error || "Telegram authentication failed.");
      }
      markSessionVerified(); 
      setAuthSucceeded(true);
      redirectToDestination(router);
    } catch (err) {
      setTelegramError(
        err instanceof Error
          ? err.message
          : "Telegram authentication failed.",
      );
    } finally {
      setTelegramLoading(false);
    }
  }, [router]);

  // --- 3. Trigger Telegram auth after boot + script are ready.
  useEffect(() => {
    if (booting) return;
    if (!telegramScriptLoaded) return;

    const webApp = getTelegramWebApp();
    if (webApp?.initData) {
      void authenticateTelegram();
    }
  }, [booting, telegramScriptLoaded, authenticateTelegram]);

  // --- 4. Fallback: if window.Telegram already exists (script cached or
  //        injected by Telegram itself), mark the script as loaded.
  useEffect(() => {
    if (typeof window !== "undefined" && window.Telegram?.WebApp) {
      setTelegramScriptLoaded(true);
    }
  }, []);

  const handleTelegramScriptLoad = useCallback(() => {
    setTelegramScriptLoaded(true);
  }, []);

  const handleTelegramScriptError = useCallback(() => {
    // Don't block the page forever if the CDN is unreachable —
    // fall through to the dev registration form.
    setTelegramScriptLoaded(true);
  }, []);

  async function handleRegistration(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    setError("");
    setLoading(true);

    try {
      const response = await fetch("/api/auth/dev-register", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          testUserId: getTestUserId(),
          name: name.trim(),
          phone: phone.trim(),
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Registration failed.");
      }

      markSessionVerified();
      router.replace("/home");
      router.refresh();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Something went wrong. Please try again.",
      );
    } finally {
      setLoading(false);
    }
  }

  // --- RENDER ---
  // The Telegram script must be present in every branch so it can load.
  let view: ReactNode;

  const inTelegram =
    telegramScriptLoaded && Boolean(getTelegramWebApp()?.initData);

  if (authSucceeded) {
    // Auth succeeded — waiting for Next.js navigation. Just show spinner.
    view = (
      <main className="player-session-screen" role="status">
        <LoaderCircle className="player-loading-icon" size={32} />
      </main>
    );
  } else if (booting || !telegramScriptLoaded) {
    // Boot / script load — minimal spinner, no text.
    view = (
      <main className="player-session-screen" role="status">
        <LoaderCircle className="player-loading-icon" size={32} />
      </main>
    );
  } else if (inTelegram) {
    // We're inside the Telegram Mini App. Only show the Telegram screens,
    // never the dev registration form.
    if (telegramPhoneRequired) {
      view = (
        <main className="player-session-screen" role="status">
          <UserRound size={34} />
          <h1>Phone verification required</h1>
          <p>
            Please return to the TENKIR BINGO bot and press{" "}
            <strong>Share Phone Number</strong> to finish your registration
            before opening the game.
          </p>
          <p>
            After sharing your phone number, tap{" "}
            <strong>PLAY BINGO</strong> in the bot again.
          </p>
          {telegramError && (
            <div className="registration-error" role="alert">
              {telegramError}
            </div>
          )}
        </main>
      );
    } else if (telegramError) {
      view = (
        <main className="player-session-screen" role="status">
          <UserRound size={34} />
          <h1>Couldn&apos;t sign you in</h1>
          <p>
            Please close this window and tap{" "}
            <strong>PLAY BINGO</strong> in the bot again.
          </p>
          <div className="registration-error" role="alert">
            {telegramError}
          </div>
        </main>
      );
    } else {
      // Auth running or about to start.
      view = (
        <main className="player-session-screen" role="status">
          <LoaderCircle className="player-loading-icon" size={32} />
          <h1>Opening TENKIR BINGO</h1>
          <p>Connecting your Telegram account securely...</p>
        </main>
      );
    }
  } else {
    // Normal browser (development). Show the dev registration form.
    view = (
      <main className="registration-page">
        <div className="registration-container">
          <header className="registration-header">
            <div className="registration-logo">T</div>
            <div>
              <p className="registration-brand">TENKIR BINGO</p>
              <span className="registration-tagline">
                Your game starts here
              </span>
            </div>
          </header>

          <section className="registration-card">
            <div className="registration-icon">
              <UserRound size={25} />
            </div>

            <p className="registration-eyebrow">DEVELOPMENT MODE</p>
            <h1>Create your test account</h1>

            <p className="registration-description">
              This browser registration is only for development. Telegram
              users are registered automatically from the Telegram bot.
            </p>

            <form onSubmit={handleRegistration}>
              <label htmlFor="name">Full name</label>
              <div className="registration-input-wrapper">
                <UserRound size={18} />
                <input
                  id="name"
                  name="name"
                  type="text"
                  autoComplete="name"
                  placeholder="Enter your full name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  maxLength={100}
                  required
                />
              </div>

              <label htmlFor="phone">Phone number</label>
              <div className="registration-input-wrapper">
                <Phone size={18} />
                <input
                  id="phone"
                  name="phone"
                  type="tel"
                  inputMode="tel"
                  autoComplete="tel"
                  placeholder="09... or 07..."
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  maxLength={20}
                  required
                />
              </div>

              {error && (
                <div className="registration-error" role="alert">
                  {error}
                </div>
              )}

              <button
                type="submit"
                className="registration-submit"
                disabled={loading}
              >
                {loading ? "Creating account..." : "Enter TENKIR BINGO"}
                {!loading && <ArrowRight size={18} />}
              </button>
            </form>

            <div className="registration-notice">
              <Phone size={18} />
              <p>
                Telegram users are verified through Telegram and their shared
                phone number.
              </p>
            </div>
          </section>

          <footer className="registration-footer">
            <UserRound size={15} />
            <span>Register to play TENKIR BINGO</span>
          </footer>
        </div>
      </main>
    );
  }

  return (
    <>
      <Script
        src="https://telegram.org/js/telegram-web-app.js"
        strategy="afterInteractive"
        onLoad={handleTelegramScriptLoad}
        onError={handleTelegramScriptError}
      />
      {view}
    </>
  );
}