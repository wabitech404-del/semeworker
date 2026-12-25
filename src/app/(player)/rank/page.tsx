"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Award,
  Crown,
  Medal,
  RefreshCw,
  Trophy,
  Users,
} from "lucide-react";

// ✅ relative import (up 3 from src/app/(player)/rank)
import { usePlayerLanguage } from "../../../hooks/use-player-language";

type Period = "TODAY" | "WEEK" | "MONTH" | "ALL_TIME";

type Standing = {
  rank: number;
  userId: string;
  username: string | null;
  firstName: string | null;
  lastName: string | null;
  totalPrizeAmount: string;
  winningCardCount: number;
  cardsPurchased: number;
  isCurrentPlayer: boolean;
  configuredReward: string | null;
};

type RankingsResponse = {
  period: Period;
  periodStart: string;
  totalPlayers: number;
  standings: Standing[];
  currentPlayer: {
    rank: number | null;
    totalPrizeAmount: string;
    winningCardCount: number;
    cardsPurchased: number;
    configuredReward: string | null;
    rewardPayout: {
      rank: number;
      amount: string;
      status: string;
      paidAt: string | null;
    } | null;
  };
  rewardConfiguration: Array<{
    rank: number;
    amount: string;
  }>;
  serverTime: string;
};

// ─────────────────────────────────────────────────────────────
// Translations
// ─────────────────────────────────────────────────────────────
const translations = {
  en: {
    brand: "TENKIR BINGO",
    title: "Rankings",
    subtitle: "See how you rank and track your leaderboard rewards.",
    refreshRankings: "Refresh rankings",

    // stat cards
    totalPrizes: "Your total prizes",
    winningCards: "Cards purchased",
    cardsPurchased: "Cards purchased",
    purchasedCardSingular: (n: number) => `${n} card purchased`,
    purchasedCardPlural: (n: number) => `${n} cards purchased`,

    // current position
    currentPosition: "Your current position",
    amongPlayers: (n: number) => `Among ${n} ranked players`,
    notRanked: "You are not ranked in this period yet.",
    configuredReward: "Configured reward for your rank",
    configuredRewardNote:
      "This is a configured reward, not confirmation of payment.",
    rewardPayout: "Your leaderboard reward payout",
    status: "Status:",
    paid: "Paid:",

    // leaderboard
    leaderboard: "Leaderboard",
    players: (n: number) => `${n} players`,
    loadingRankings: "Loading rankings...",
    tryAgain: "Try again",
    noRankings: "No rankings yet",
    noRankingsDesc: "Completed and paid prizes will appear here.",
    colRank: "Rank",
    colPlayer: "Player",
    colPrizes: "Prizes",
    you: "You",
    reward: "Reward:",
    footer:
      "Showing up to 50 players.",

    // reward structure
    rewardStructure: "Leaderboard reward structure",
    rewardStructureDesc: "Configured rewards for this period.",
    rankNumber: (rank: number) => `Rank #${rank}`,

    // periods
    periodToday: "Today",
    periodWeek: "This Week",
    periodMonth: "This Month",
    periodAllTime: "All Time",

    // fallback / errors
    player: "Player",
    unableToLoad: "Unable to load leaderboard.",
    somethingWentWrong: "Something went wrong. Please try again.",
    unableToRefresh: "Unable to refresh rankings.",
  },

  am: {
    brand: "ተንኪር ቢንጎ",
    title: "ደረጃዎች",
    subtitle: "ደረጃዎን ይመልከቱ እና የመሪ ሰሌዳ ሽልማቶችዎን ይከታተሉ።",
    refreshRankings: "ደረጃዎችን አድስ",

    totalPrizes: "ጠቅላላ ሽልማቶችዎ",
    winningCards: "የተገዙ ካርዶች",
    cardsPurchased: "የተገዙ ካርዶች",
    purchasedCardSingular: (n: number) => `${n} ካርድ ተገዝቷል`,
    purchasedCardPlural: (n: number) => `${n} ካርዶች ተገዝተዋል`,

    currentPosition: "የአሁኑ ቦታዎ",
    amongPlayers: (n: number) => `ከ ${n} ተመዝጋቢ ተጫዋቾች መካከል`,
    notRanked: "በዚህ ጊዜ ውስጥ ገና አልተመዘገቡም።",
    configuredReward: "ለደረጃዎ የተዘጋጀ ሽልማት",
    configuredRewardNote:
      "ይህ የተዘጋጀ ሽልማት ነው፣ የክፍያ ማረጋገጫ አይደለም።",
    rewardPayout: "የመሪ ሰሌዳ ሽልማትዎ ክፍያ",
    status: "ሁኔታ:",
    paid: "ተከፍሏል:",

    leaderboard: "መሪ ሰሌዳ",
    players: (n: number) => `${n} ተጫዋቾች`,
    loadingRankings: "ደረጃዎችን በመጫን ላይ...",
    tryAgain: "እንደገና ይሞክሩ",
    noRankings: "እስካሁን ደረጃዎች የሉም",
    noRankingsDesc: "የተጠናቀቁ እና የተከፈሉ ሽልማቶች እዚህ ይታያሉ።",
    colRank: "ደረጃ",
    colPlayer: "ተጫዋች",
    colPrizes: "ሽልማቶች",
    you: "እርስዎ",
    reward: "ሽልማት:",
    footer:
      "እስከ 50 ተጫዋቾች ይታያሉ።",

    rewardStructure: "የመሪ ሰሌዳ ሽልማት አወቃቀር",
    rewardStructureDesc: "ለዚህ ጊዜ የተዘጋጁ ሽልማቶች።",
    rankNumber: (rank: number) => `ደረጃ #${rank}`,

    periodToday: "ዛሬ",
    periodWeek: "በዚህ ሳምንት",
    periodMonth: "በዚህ ወር",
    periodAllTime: "ሁልጊዜ",

    player: "ተጫዋች",
    unableToLoad: "መሪ ሰሌዳውን መጫን አልተቻለም።",
    somethingWentWrong: "የሆነ ችግር ተከስቷል። እባክዎ እንደገና ይሞክሩ።",
    unableToRefresh: "ደረጃዎችን ማደስ አልተቻለም።",
  },
} as const;

// ✅ union of both languages — avoids literal-type mismatch
type RankText = (typeof translations)[keyof typeof translations];
const rankingsMemoryCache = new Map<Period, RankingsResponse>();
const rankingsInFlight = new Map<Period, Promise<RankingsResponse>>();

async function requestRankings(period: Period): Promise<RankingsResponse> {
  const existing = rankingsInFlight.get(period);
  if (existing) return existing;

  const request = fetch(`/api/player/rankings?period=${period}`, {
    method: "GET",
    cache: "no-store",
    credentials: "include",
  }).then(async (response) => {
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || "Unable to load leaderboard.");
    const parsed = result as RankingsResponse;
    rankingsMemoryCache.set(period, parsed);
    return parsed;
  }).finally(() => {
    rankingsInFlight.delete(period);
  });

  rankingsInFlight.set(period, request);
  return request;
}


function formatETB(value: string | number) {
  return `${Number(value).toLocaleString("en-ET", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })} ETB`;
}

function getPlayerName(entry: Standing, t: RankText) {
  const fullName = [entry.firstName, entry.lastName]
    .filter(Boolean)
    .join(" ")
    .trim();

  return fullName || (entry.username ? `@${entry.username}` : t.player);
}

function getRankIcon(rank: number) {
  if (rank === 1) return <Crown size={19} />;
  if (rank === 2) return <Medal size={19} />;
  if (rank === 3) return <Award size={19} />;
  return <span className="text-sm font-bold">{rank}</span>;
}

export default function RankingsPage() {
  const { language } = usePlayerLanguage();
  const t = translations[language];

  const periods: Array<{ value: Period; label: string }> = [
    { value: "TODAY", label: t.periodToday },
    { value: "WEEK", label: t.periodWeek },
    { value: "MONTH", label: t.periodMonth },
    { value: "ALL_TIME", label: t.periodAllTime },
  ];

  const [period, setPeriod] = useState<Period>("TODAY");
  const [data, setData] = useState<RankingsResponse | null>(() => rankingsMemoryCache.get("TODAY") ?? null);
  const [loading, setLoading] = useState(() => !rankingsMemoryCache.has("TODAY"));
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");

  const loadRankings = useCallback(
    async (selectedPeriod: Period) => {
      const result = await requestRankings(selectedPeriod);
      setData(result);
      setError("");
    },
    [],
  );

  useEffect(() => {
    let cancelled = false;
    const cached = rankingsMemoryCache.get(period);
    if (cached) {
      setData(cached);
      setLoading(false);
      return () => { cancelled = true; };
    }

    setLoading(true);
    requestRankings(period)
      .then((result) => {
        if (!cancelled) {
          setData(result);
          setError("");
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : t.somethingWentWrong);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
          setRefreshing(false);
        }
      });

    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [period]);

  const handleRefresh = async () => {
    setRefreshing(true);

    try {
      await loadRankings(period);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : t.unableToRefresh,
      );
    } finally {
      setRefreshing(false);
    }
  };

  const currentPlayer = data?.currentPlayer;
  const payout = currentPlayer?.rewardPayout;

  return (
    <main className="w-full space-y-2 px-0 py-2 pb-4">
      <section className="flex items-start justify-between gap-3">
        <div>
          <p className="text-sm font-semibold uppercase tracking-wider text-amber-400">
            {t.brand}
          </p>

          <h1 className="mt-1 text-2xl font-bold text-white sm:text-3xl">
            {t.title}
          </h1>

          <p className="mt-1 text-sm text-slate-400">{t.subtitle}</p>
        </div>

        <button
          type="button"
          onClick={handleRefresh}
          disabled={refreshing || loading}
          aria-label={t.refreshRankings}
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-900 text-slate-300 transition hover:bg-slate-800 disabled:opacity-50"
        >
          <RefreshCw
            size={18}
            className={refreshing ? "animate-spin" : ""}
          />
        </button>
      </section>

      <section className="grid grid-cols-2 gap-2">
        <div className="rounded-2xl bg-slate-900 p-3">
          <div className="flex items-center gap-2 text-sm text-slate-400">
            <Trophy size={17} className="text-amber-400" />
            {t.totalPrizes}
          </div>

          <p className="mt-3 text-xl font-bold text-white">
            {formatETB(currentPlayer?.totalPrizeAmount ?? "0.00")}
          </p>
        </div>

        <div className="rounded-2xl bg-slate-900 p-3">
          <div className="flex items-center gap-2 text-sm text-slate-400">
            <Award size={17} className="text-amber-400" />
            {t.cardsPurchased}
          </div>

          <p className="mt-3 text-xl font-bold text-white">
            {currentPlayer?.cardsPurchased ?? 0}
          </p>
        </div>
      </section>

      {payout && (
        <section className="rounded-xl bg-slate-900 px-3 py-2 text-xs text-slate-400">
          {t.rewardPayout}: <span className="font-semibold text-white">{formatETB(payout.amount)}</span>
          <span className="ml-2">{t.status} {payout.status.replaceAll("_", " ")}</span>
        </section>
      )}

      <section className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-lg font-bold text-white">
            {t.leaderboard}
          </h2>

          <div className="flex items-center gap-1 text-xs text-slate-400">
            <Users size={15} />
            {t.players(data?.totalPlayers ?? 0)}
          </div>
        </div>

        <div className="grid grid-cols-4 gap-1 rounded-xl bg-slate-900 p-1">
          {periods.map((item) => (
            <button
              key={item.value}
              type="button"
              onClick={() => setPeriod(item.value)}
              className={`rounded-lg px-1 py-2 text-xs font-semibold transition sm:text-sm ${
                period === item.value
                  ? "bg-amber-400 text-slate-950"
                  : "text-slate-400 hover:bg-slate-800 hover:text-white"
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {loading && (
          <div className="rounded-2xl bg-slate-900 p-5 text-center text-sm text-slate-400">
            {t.loadingRankings}
          </div>
        )}

        {!loading && error && (
          <div className="rounded-2xl bg-red-500/10 p-3 text-center">
            <p className="text-sm text-red-300">{error}</p>
            <button
              type="button"
              onClick={handleRefresh}
              className="mt-3 rounded-lg bg-red-500/20 px-4 py-2 text-sm font-semibold text-red-200"
            >
              {t.tryAgain}
            </button>
          </div>
        )}

        {!loading && !error && data?.standings.length === 0 && (
          <div className="rounded-2xl bg-slate-900 p-5 text-center">
            <Trophy size={35} className="mx-auto text-slate-600" />
            <h3 className="mt-3 font-semibold text-white">
              {t.noRankings}
            </h3>
            <p className="mt-1 text-sm text-slate-400">
              {t.noRankingsDesc}
            </p>
          </div>
        )}

        {!loading && !error && data && data.standings.length > 0 && (
          <div className="overflow-hidden rounded-2xl bg-slate-900">
            <div className="grid grid-cols-[48px_minmax(0,1fr)_auto] gap-2 px-4 py-3 text-xs font-semibold uppercase tracking-wide text-slate-500">
              <span>{t.colRank}</span>
              <span>{t.colPlayer}</span>
              <span className="text-right">{t.colPrizes}</span>
            </div>

            <div className="divide-y divide-slate-800">
              {data.standings.map((entry) => (
                <div
                  key={entry.userId}
                  className={`grid grid-cols-[48px_minmax(0,1fr)_auto] items-center gap-2 px-4 py-4 ${
                    entry.isCurrentPlayer ? "bg-amber-400/10" : ""
                  }`}
                >
                  <div className="flex h-9 w-9 items-center justify-center rounded-full bg-slate-800 text-amber-300">
                    {getRankIcon(entry.rank)}
                  </div>

                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-white">
                      {getPlayerName(entry, t)}
                      {entry.isCurrentPlayer && (
                        <span className="ml-2 text-xs font-medium text-amber-400">
                          {t.you}
                        </span>
                      )}
                    </p>

                    <p className="mt-1 text-xs text-slate-400">
                      {entry.cardsPurchased === 1
                        ? t.purchasedCardSingular(entry.cardsPurchased)
                        : t.purchasedCardPlural(entry.cardsPurchased)}
                    </p>

                    {entry.configuredReward && (
                      <p className="mt-1 text-xs text-amber-300">
                        {t.reward}{" "}
                        {formatETB(entry.configuredReward)}
                      </p>
                    )}
                  </div>

                  <p className="whitespace-nowrap text-right text-sm font-bold text-white">
                    {formatETB(entry.totalPrizeAmount)}
                  </p>
                </div>
              ))}
            </div>

            <div className=" px-4 py-3 text-center text-xs text-slate-500">
              {t.footer}
            </div>
          </div>
        )}
      </section>

      {data && data.rewardConfiguration.length > 0 && (
        <section className="rounded-2xl bg-slate-900 p-3">
          <h2 className="font-bold text-white">{t.rewardStructure}</h2>
          <p className="mt-1 text-xs text-slate-400">
            {t.rewardStructureDesc}
          </p>

          <div className="mt-3 divide-slate-800">
            {data.rewardConfiguration.map((reward) => (
              <div
                key={reward.rank}
                className="flex items-center justify-between py-3 text-sm"
              >
                <span className="text-slate-300">
                  {t.rankNumber(reward.rank)}
                </span>
                <span className="font-semibold text-amber-300">
                  {formatETB(reward.amount)}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}
    </main>
  );
}