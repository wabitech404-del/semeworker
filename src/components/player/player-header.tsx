"use client";

import { memo, useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { UserRound } from "lucide-react";

import { usePlayerLanguage } from "../../hooks/use-player-language";
import { PlayerLanguageSwitcher } from "./player-language-switcher";

/* =========================================================
   TYPES
========================================================= */

type HeaderData = {
  player: {
    firstName: string | null;
    lastName: string | null;
    telegramUsername: string | null;
    phoneNumber: string | null;
  };
  wallets: {
    play: { balance: string };
    main: { balance: string };
  };
};

/* =========================================================
   CACHE
========================================================= */

const HEADER_CACHE_KEY = "tenkir_header_cache";
const HEADER_CACHE_TTL_MS = 30_000;

function money(value: string | number) {
  return new Intl.NumberFormat("en-ET", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number(value) || 0);
}

function readCache(): HeaderData | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(HEADER_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { data: HeaderData; at: number };
    if (Date.now() - parsed.at > HEADER_CACHE_TTL_MS) return null;
    return parsed.data;
  } catch {
    return null;
  }
}

function writeCache(data: HeaderData) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(
      HEADER_CACHE_KEY,
      JSON.stringify({ data, at: Date.now() }),
    );
  } catch {
    /* ignore quota */
  }
}

/* =========================================================
   HEADER
========================================================= */

export const PlayerHeader = memo(function PlayerHeader() {
  const { language } = usePlayerLanguage();
  const currentLanguage = language === "am" ? "am" : "en";

  const [data, setData] = useState<HeaderData | null>(() => readCache());
  const requestInFlight = useRef(false);
  const dataRef = useRef<HeaderData | null>(data);
  dataRef.current = data;

  const load = useCallback(async () => {
    if (requestInFlight.current) return;
    requestInFlight.current = true;

    try {
      const res = await fetch("/api/player/home", {
        method: "GET",
        cache: "no-store",
        credentials: "include",
      });

      if (!res.ok) return;

      const result = await res.json();
      if (!result?.success) return;

      const headerData: HeaderData = {
        player: result.player,
        wallets: result.wallets,
      };

      setData(headerData);
      writeCache(headerData);
    } catch {
      /* keep existing cached data on network failure */
    } finally {
      requestInFlight.current = false;
    }
  }, []);

  useEffect(() => {
    void load();

    const id = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        void load();
      }
    }, 15_000);

    return () => window.clearInterval(id);
  }, [load]);

  const fallbackName = currentLanguage === "am" ? "ተጫዋች" : "Player";

  const displayName = data
    ? [data.player.firstName, data.player.lastName].filter(Boolean).join(" ") ||
      data.player.telegramUsername ||
      fallbackName
    : fallbackName;

  const subtitle = data
    ? data.player.phoneNumber ||
      (data.player.telegramUsername ? `@${data.player.telegramUsername}` : "")
    : "";

  return (
    <header className="w-full bg-[#090f17] text-white">
      {/* Row 1: user + wallets */}
      <section className="flex items-center justify-between px-4 py-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-violet-500 to-purple-600 shadow-lg">
            <UserRound className="h-5 w-5 text-white" />
          </div>
          <div className="min-w-0">
            <p className="truncate text-[12px] font-black text-white">
              {displayName}
            </p>
            {subtitle && (
              <p className="truncate text-[9px] text-cyan-400">{subtitle}</p>
            )}
          </div>
        </div>

        <div className="flex shrink-0 flex-col gap-1.5">
          <Link
            href="/wallet"
            className="flex h-[24px] w-[135px] items-center justify-between rounded-full border border-slate-700 bg-[#0d141d] px-3"
          >
            <span className="text-[8px] font-black text-emerald-400">
              {currentLanguage === "am" ? "የጨዋታ ቦርሳ" : "PLAY WALLET"}
            </span>
            <span className="text-[10px] font-black tabular-nums text-white">
              {money(data?.wallets.play.balance ?? 0)}
            </span>
          </Link>

          <Link
            href="/wallet"
            className="flex h-[24px] w-[135px] items-center justify-between rounded-full border border-slate-700 bg-[#0d141d] px-3"
          >
            <span className="text-[8px] font-black text-amber-400">
              {currentLanguage === "am" ? "ዋና ቦርሳ" : "MAIN WALLET"}
            </span>
            <span className="text-[10px] font-black tabular-nums text-white">
              {money(data?.wallets.main.balance ?? 0)}
            </span>
          </Link>
        </div>
      </section>

      
    </header>
  );
});

export default PlayerHeader;