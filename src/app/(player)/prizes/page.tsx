"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Award,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Coins,
  RefreshCw,
  Sparkles,
  Trophy,
} from "lucide-react";

// ✅ relative import (up 3 from src/app/(player)/prizes)
import { usePlayerLanguage } from "../../../hooks/use-player-language";

type PrizeRank = {
  id: string;
  name: string;
  order: number;
  allocationPercent: string;
  prizePool: string;
  patterns: string[];
};

type CurrentRound = {
  id: string;
  number: string;
  status: string;
  cardsSold: number;
  grossCardSales: string;
  prizePoolPercent: string;
  totalPrizePool: string;
  ranks: PrizeRank[];
} | null;

type PrizeHistoryItem = {
  id: string;
  amount: string;
  pattern: string;
  paymentStatus: "PAID" | "PENDING";
  paidAt: string | null;
  createdAt: string;
  roundNumber: string;
  cardNumber: number;
  rankName: string;
  rankOrder: number;
};

type PrizeResponse = {
  currentRound: CurrentRound;
  history: PrizeHistoryItem[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
};

const EMPTY_DATA: PrizeResponse = {
  currentRound: null,
  history: [],
  pagination: {
    page: 1,
    limit: 10,
    total: 0,
    totalPages: 0,
  },
};

// ─────────────────────────────────────────────────────────────
// Translations
// ─────────────────────────────────────────────────────────────
const translations = {
  en: {
    brand: "TENKIR BINGO",
    title: "Prizes & Rewards",
    subtitle: "Explore prize allocations and track your winnings.",
    refreshPrizes: "Refresh prizes",
    tryAgain: "Try again",

    // current pool
    currentRoundPool: "Current Round Prize Pool",
    roundBadge: (n: string) => `Round #${n}`,
    cardsSold: (n: number) => `${n} cards sold`,
    noActiveRound: "There is no active round at the moment.",
    poolNote: (percent: string) =>
      `${percent}% of gross card sales is allocated to the prize pool.`,

    // prize distribution
    prizeDistribution: "Prize Distribution",
    prizeDistributionDesc: "Rank allocations configured for this round.",
    rankLabel: (n: number) => `Rank ${n}`,
    distributionUnavailable: "Prize distribution unavailable",
    distributionUnavailableDesc:
      "Prize ranks will appear when a round has been configured.",

    // history
    prizeHistory: "My Prize History",
    prizeHistoryDesc: "Your winning cards and prize payments.",
    cardLabel: (n: number) => `Card #${n}`,
    paid: "Paid",
    pending: "Pending",
    pageOf: (page: number, total: number) =>
      `Page ${page} of ${total}`,
    previousPage: "Previous page",
    nextPage: "Next page",
    noPrizes: "No prizes yet",
    noPrizesDesc:
      "Your winning cards and prize payments will appear here. Good luck in your next round!",

    // errors
    unableToLoad: "Unable to load prize information.",
    somethingWentWrong: "Something went wrong. Please try again.",

    // round statuses
    statusSalesOpen: "Sales open",
    statusDrawing: "Numbers drawing",
    statusPaused: "Round paused",
    statusSettling: "Prize settlement",
    statusCompleted: "Completed",
    statusCancelled: "Cancelled",

    // pattern labels
    patternOneLine: "One Line",
    patternTwoLines: "Two Lines",
    patternThreeLines: "Three Lines",
    patternFourLines: "Four Lines",
    patternFourCorners: "Four Corners",
    patternX: "X Pattern",
    patternT: "T Pattern",
    patternFullHouse: "Full House",
    patternBlackout: "Blackout",
  },

  am: {
    brand: "ተንኪር ቢንጎ",
    title: "ሽልማቶች እና ሽልማቶች",
    subtitle: "የሽልማት ድልድሎችን ያስሱ እና አሸናፊነትዎን ይከታተሉ።",
    refreshPrizes: "ሽልማቶችን አድስ",
    tryAgain: "እንደገና ይሞክሩ",

    currentRoundPool: "የአሁኑ ዙር የሽልማት ገንዘብ",
    roundBadge: (n: string) => `ዙር #${n}`,
    cardsSold: (n: number) => `${n} ካርዶች ተሽጠዋል`,
    noActiveRound: "በአሁኑ ጊዜ ንቁ ዙር የለም።",
    poolNote: (percent: string) =>
      `ከጠቅላላ የካርድ ሽያጭ ${percent}% ለሽልማት ገንዘብ ተመድቧል።`,

    prizeDistribution: "የሽልማት ስርጭት",
    prizeDistributionDesc: "ለዚህ ዙር የተዋቀሩ የደረጃ ድልድሎች።",
    rankLabel: (n: number) => `ደረጃ ${n}`,
    distributionUnavailable: "የሽልማት ስርጭት አይገኝም",
    distributionUnavailableDesc:
      "ዙር ሲዋቀር የሽልማት ደረጃዎች እዚህ ይታያሉ።",

    prizeHistory: "የሽልማት ታሪኬ",
    prizeHistoryDesc: "አሸናፊ ካርዶችዎ እና የሽልማት ክፍያዎች።",
    cardLabel: (n: number) => `ካርድ #${n}`,
    paid: "ተከፍሏል",
    pending: "በመጠባበቅ ላይ",
    pageOf: (page: number, total: number) =>
      `ገጽ ${page} ከ ${total}`,
    previousPage: "የቀድሞ ገጽ",
    nextPage: "ቀጣይ ገጽ",
    noPrizes: "እስካሁን ሽልማቶች የሉም",
    noPrizesDesc:
      "አሸናፊ ካርዶችዎ እና የሽልማት ክፍያዎች እዚህ ይታያሉ። በቀጣዩ ዙር መልካም ዕድል!",

    unableToLoad: "የሽልማት መረጃን መጫን አልተቻለም።",
    somethingWentWrong: "የሆነ ችግር ተከስቷል። እባክዎ እንደገና ይሞክሩ።",

    statusSalesOpen: "ሽያጭ ክፍት ነው",
    statusDrawing: "ቁጥሮች እየወጡ ነው",
    statusPaused: "ዙሩ ቆሟል",
    statusSettling: "የሽልማት ማስተካከያ",
    statusCompleted: "ተጠናቅቋል",
    statusCancelled: "ተሰርዟል",

    patternOneLine: "አንድ መስመር",
    patternTwoLines: "ሁለት መስመሮች",
    patternThreeLines: "ሶስት መስመሮች",
    patternFourLines: "አራት መስመሮች",
    patternFourCorners: "አራት ማዕዘኖች",
    patternX: "X ቅርጽ",
    patternT: "T ቅርጽ",
    patternFullHouse: "ሙሉ ቤት",
    patternBlackout: "ሙሉ ካርድ",
  },
} as const;

// ✅ union of both languages — avoids literal-type mismatch
type PrizeText = (typeof translations)[keyof typeof translations];

function formatETB(value: string | number) {
  return `${Number(value).toLocaleString("en-ET", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })} ETB`;
}

function formatDate(value: string, language: "en" | "am") {
  return new Intl.DateTimeFormat(
    language === "am" ? "am-ET" : "en-ET",
    {
      dateStyle: "medium",
      timeStyle: "short",
    },
  ).format(new Date(value));
}

function formatLabel(value: string) {
  return value
    .toLowerCase()
    .replaceAll("_", " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function statusLabel(status: string, t: PrizeText) {
  const map: Record<string, string> = {
    SALES_OPEN: t.statusSalesOpen,
    DRAWING: t.statusDrawing,
    PAUSED: t.statusPaused,
    SETTLING: t.statusSettling,
    COMPLETED: t.statusCompleted,
    CANCELLED: t.statusCancelled,
  };
  return map[status.toUpperCase()] ?? formatLabel(status);
}

function patternLabel(pattern: string, t: PrizeText) {
  const map: Record<string, string> = {
    ONE_LINE: t.patternOneLine,
    TWO_LINES: t.patternTwoLines,
    THREE_LINES: t.patternThreeLines,
    FOUR_LINES: t.patternFourLines,
    FOUR_CORNERS: t.patternFourCorners,
    X_PATTERN: t.patternX,
    T_PATTERN: t.patternT,
    FULL_HOUSE: t.patternFullHouse,
    BLACKOUT: t.patternBlackout,
    COVER_ALL: t.patternBlackout,
  };
  return map[pattern.toUpperCase()] ?? formatLabel(pattern);
}

// ✅ only translates the known English fallbacks — server messages pass through as-is
function translateError(error: string, t: PrizeText) {
  if (error === "Unable to load prize information.") return t.unableToLoad;
  if (error === "Something went wrong. Please try again.")
    return t.somethingWentWrong;
  return error;
}

export default function PrizesPage() {
  const { language } = usePlayerLanguage();
  const t = translations[language];

  const [data, setData] = useState<PrizeResponse>(EMPTY_DATA);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");

  const loadPrizes = useCallback(async (requestedPage: number) => {
    try {
      setError("");

      const response = await fetch(
        `/api/player/prizes?page=${requestedPage}&limit=10`,
        {
          method: "GET",
          cache: "no-store",
          credentials: "include",
        },
      );

      const result = await response.json();

      if (!response.ok) {
        throw new Error(
          result.error || "Unable to load prize information.",
        );
      }

      setData(result);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Something went wrong. Please try again.",
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;

    const fetchPrizes = async () => {
      try {
        const response = await fetch(
          `/api/player/prizes?page=${page}&limit=10`,
          {
            method: "GET",
            cache: "no-store",
            credentials: "include",
          },
        );

        const result = await response.json();

        if (!response.ok) {
          throw new Error(
            result.error || "Unable to load prize information.",
          );
        }

        if (!cancelled) {
          setData(result);
          setError("");
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message
              : "Something went wrong. Please try again.",
          );
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    };

    void fetchPrizes();

    return () => {
      cancelled = true;
    };
  }, [page]);

  function refresh() {
    setRefreshing(true);
    void loadPrizes(page);
  }

  const round = data.currentRound;

  return (
    <main className="mx-auto w-full max-w-5xl space-y-6 px-4 py-6 pb-28 sm:px-6">
      {/* Page heading */}
      <section className="flex items-center justify-between gap-4">
        <div>
          <div className="mb-2 flex items-center gap-2 text-sm font-medium text-amber-400">
            <Trophy size={16} />
            {t.brand}
          </div>

          <h1 className="text-2xl font-bold text-white sm:text-3xl">
            {t.title}
          </h1>

          <p className="mt-1 text-sm text-slate-400">{t.subtitle}</p>
        </div>

        <button
          type="button"
          onClick={refresh}
          disabled={refreshing || loading}
          aria-label={t.refreshPrizes}
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-slate-700 bg-slate-900 text-slate-300 transition hover:border-amber-400 hover:text-amber-400 disabled:opacity-50"
        >
          <RefreshCw
            size={18}
            className={refreshing ? "animate-spin" : ""}
          />
        </button>
      </section>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-300"
        >
          <p>{translateError(error, t)}</p>
          <button
            type="button"
            onClick={refresh}
            className="mt-2 font-semibold underline"
          >
            {t.tryAgain}
          </button>
        </div>
      )}

      {/* Current prize pool */}
      <section className="relative overflow-hidden rounded-2xl border border-amber-400/20 bg-gradient-to-br from-amber-500/15 via-slate-900 to-slate-950 p-5 sm:p-7">
        <div className="pointer-events-none absolute -right-12 -top-12 h-48 w-48 rounded-full bg-amber-400/10 blur-3xl" />

        <div className="relative">
          <div className="flex items-center gap-2 text-sm font-medium text-amber-300">
            <Coins size={17} />
            {t.currentRoundPool}
          </div>

          {loading ? (
            <div className="mt-4 h-10 w-48 animate-pulse rounded-lg bg-slate-700" />
          ) : (
            <h2 className="mt-3 text-3xl font-extrabold tracking-tight text-white sm:text-4xl">
              {round ? formatETB(round.totalPrizePool) : "—"}
            </h2>
          )}

          {round ? (
            <div className="mt-5 flex flex-wrap gap-3 text-xs text-slate-300">
              <span className="rounded-full border border-slate-700 bg-slate-950/50 px-3 py-1.5">
                {t.roundBadge(round.number)}
              </span>
              <span className="rounded-full border border-slate-700 bg-slate-950/50 px-3 py-1.5">
                {statusLabel(round.status, t)}
              </span>
              <span className="rounded-full border border-slate-700 bg-slate-950/50 px-3 py-1.5">
                {t.cardsSold(round.cardsSold)}
              </span>
            </div>
          ) : (
            !loading && (
              <p className="mt-3 text-sm text-slate-400">
                {t.noActiveRound}
              </p>
            )
          )}

          {round && (
            <p className="mt-4 text-xs text-slate-400">
              {t.poolNote(round.prizePoolPercent)}
            </p>
          )}
        </div>
      </section>

      {/* Prize ranks */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-bold text-white">
              {t.prizeDistribution}
            </h2>
            <p className="mt-1 text-xs text-slate-400">
              {t.prizeDistributionDesc}
            </p>
          </div>
          <Sparkles size={20} className="text-amber-400" />
        </div>

        {loading ? (
          <div className="grid gap-3 sm:grid-cols-2">
            {[1, 2].map((item) => (
              <div
                key={item}
                className="h-36 animate-pulse rounded-2xl border border-slate-800 bg-slate-900"
              />
            ))}
          </div>
        ) : round && round.ranks.length > 0 ? (
          <div className="grid gap-3 sm:grid-cols-2">
            {round.ranks.map((rank) => (
              <article
                key={rank.id}
                className="rounded-2xl border border-slate-800 bg-slate-900 p-4 transition hover:border-slate-600"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-400/10 text-amber-400">
                      <Award size={21} />
                    </div>

                    <div>
                      <h3 className="font-semibold text-white">
                        {rank.name}
                      </h3>
                      <p className="text-xs text-slate-500">
                        {t.rankLabel(rank.order)}
                      </p>
                    </div>
                  </div>

                  <span className="rounded-full bg-amber-400/10 px-3 py-1 text-sm font-bold text-amber-300">
                    {rank.allocationPercent}%
                  </span>
                </div>

                <p className="mt-4 text-xl font-bold text-white">
                  {formatETB(rank.prizePool)}
                </p>

                <div className="mt-3 flex flex-wrap gap-1.5">
                  {rank.patterns.map((pattern) => (
                    <span
                      key={pattern}
                      className="rounded-md bg-slate-800 px-2 py-1 text-xs text-slate-300"
                    >
                      {patternLabel(pattern, t)}
                    </span>
                  ))}
                </div>
              </article>
            ))}
          </div>
        ) : (
          <div className="rounded-2xl border border-slate-800 bg-slate-900 p-6 text-center">
            <Award className="mx-auto text-slate-500" size={28} />
            <p className="mt-3 font-medium text-white">
              {t.distributionUnavailable}
            </p>
            <p className="mt-1 text-sm text-slate-400">
              {t.distributionUnavailableDesc}
            </p>
          </div>
        )}
      </section>

      {/* Player history */}
      <section className="space-y-4">
        <div>
          <h2 className="text-lg font-bold text-white">
            {t.prizeHistory}
          </h2>
          <p className="mt-1 text-xs text-slate-400">
            {t.prizeHistoryDesc}
          </p>
        </div>

        {loading ? (
          <div className="space-y-3">
            {[1, 2, 3].map((item) => (
              <div
                key={item}
                className="h-24 animate-pulse rounded-xl bg-slate-900"
              />
            ))}
          </div>
        ) : data.history.length > 0 ? (
          <div className="space-y-3">
            {data.history.map((prize) => (
              <article
                key={prize.id}
                className="rounded-xl border border-slate-800 bg-slate-900 p-4"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-semibold text-white">
                        {prize.rankName}
                      </h3>

                      <span className="rounded-md bg-slate-800 px-2 py-0.5 text-xs text-slate-300">
                        {t.roundBadge(prize.roundNumber)}
                      </span>
                    </div>

                    <p className="mt-2 text-sm text-slate-400">
                      {t.cardLabel(prize.cardNumber)}
                    </p>

                    <p className="mt-1 text-xs text-slate-500">
                      {patternLabel(prize.pattern, t)}
                    </p>
                  </div>

                  <div className="shrink-0 text-right">
                    <p className="font-bold text-amber-300">
                      {formatETB(prize.amount)}
                    </p>

                    <span
                      className={`mt-2 inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium ${
                        prize.paymentStatus === "PAID"
                          ? "bg-emerald-500/10 text-emerald-400"
                          : "bg-amber-500/10 text-amber-300"
                      }`}
                    >
                      {prize.paymentStatus === "PAID" ? (
                        <Award size={12} />
                      ) : (
                        <Clock3 size={12} />
                      )}
                      {prize.paymentStatus === "PAID"
                        ? t.paid
                        : t.pending}
                    </span>
                  </div>
                </div>

                <p className="mt-3 border-t border-slate-800 pt-3 text-xs text-slate-500">
                  {formatDate(prize.createdAt, language)}
                </p>
              </article>
            ))}

            {data.pagination.totalPages > 1 && (
              <div className="flex items-center justify-between pt-2">
                <p className="text-xs text-slate-400">
                  {t.pageOf(
                    data.pagination.page,
                    data.pagination.totalPages,
                  )}
                </p>

                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={page <= 1}
                    onClick={() => setPage((current) => current - 1)}
                    className="flex h-10 w-10 items-center justify-center rounded-lg border border-slate-700 text-white disabled:opacity-30"
                    aria-label={t.previousPage}
                  >
                    <ChevronLeft size={18} />
                  </button>

                  <button
                    type="button"
                    disabled={page >= data.pagination.totalPages}
                    onClick={() => setPage((current) => current + 1)}
                    className="flex h-10 w-10 items-center justify-center rounded-lg border border-slate-700 text-white disabled:opacity-30"
                    aria-label={t.nextPage}
                  >
                    <ChevronRight size={18} />
                  </button>
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="rounded-2xl border border-slate-800 bg-slate-900 px-5 py-10 text-center">
            <Trophy className="mx-auto text-slate-500" size={32} />
            <h3 className="mt-3 font-semibold text-white">
              {t.noPrizes}
            </h3>
            <p className="mx-auto mt-1 max-w-xs text-sm text-slate-400">
              {t.noPrizesDesc}
            </p>
          </div>
        )}
      </section>
    </main>
  );
}