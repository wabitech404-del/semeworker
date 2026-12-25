"use client";

import {
  memo,
  startTransition,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  CheckCircle2,
  Clock3,
  LoaderCircle,
  Ticket,
  UserRound,
  Wifi,
  Trophy,
} from "lucide-react";

import { usePlayerLanguage } from "../../../hooks/use-player-language";
import { PlayerLanguageSwitcher } from "../../../components/player/player-language-switcher";

/* =========================================================
   TYPES
========================================================= */

type Draw = {
  sequence: number;
  number: number;
  letter: string;
  drawnAt: string;
};

type HomeData = {
  success: boolean;
  player: {
    id: string;
    firstName: string | null;
    lastName: string | null;
    telegramUsername: string | null;
    phoneNumber: string | null;
    preferredLanguage: string;
  };
  wallets: {
    play: { balance: string; currency: string; status: string };
    main: { balance: string; currency: string; status: string };
  };
  round: null | {
    id: string;
    roundNumber: string;
    status: string;
    salesOpensAt: string | null;
    salesClosesAt: string | null;
    drawStartedAt: string | null;
    completedAt: string | null;
    remainingSalesMs: number | null;
    cardCount: number;
    cardPrice: string;
    prizePoolPercent: string;
    salesTotal: string;
    carryForwardAmount: string;
    estimatedPrizePool: string;
    latestDraw: Draw | null;
    draws: Draw[];
    maxCardsPerPlayer: number;
    maxCardsPerRound: number;
    soldCardNumbers: number[];
    myCardNumbers?: number[];
    myCardCount?: number;
    drawIntervalMs: number;
  };
  recentTransactions: Array<{
    id: string;
    type: string;
    amount: string;
    description: string;
    walletType: string;
    createdAt: string;
  }>;
  serverTime: string;
};

/* =========================================================
   TRANSLATIONS
========================================================= */

const translations = {
  en: {
    welcome: "Welcome back",
    playWallet: "PLAY WALLET",
    mainWallet: "MAIN WALLET",
    round: "ROUND",
    cardPrice: "CARD PRICE",
    prize: "PRIZE POOL",
    liveRound: "LIVE ROUND",
    live: "LIVE",
    salesOpen: "CARD SALES OPEN",
    drawing: "NUMBERS DRAWING",
    paused: "GAME PAUSED",
    settling: "CALCULATING PRIZES",
    completed: "ROUND COMPLETED",
    waiting: "WAITING FOR NEXT ROUND",
    timer: "SALES CLOSE IN",
    buyTitle: "GET YOUR BINGO CARDS",
    cardsSold: "Cards sold",
    maxCards: "Maximum per player",
    availableCards: "Available cards",
    cardAvailable: "AVAILABLE",
    cardSold: "SOLD",
    noCardsAvailable: "All cards have been sold.",
    purchaseSuccess: "Your card purchase was successful!",
    purchaseError: "Unable to complete your purchase.",
    cardLimitReached: "You have reached your card limit for this round.",
    cardAlreadySold: "This card has already been sold. Please choose another card.",
    insufficientBalance: "Insufficient play wallet balance.",
    gameStarting: "The live game is starting...",
    retry: "Try again",
    loading: "Loading your dashboard...",
    connectionError: "Unable to load your dashboard.",
    player: "Player",
    etb: "ETB",
    noRound: "There is no active round right now.",
    waitingDescription: "Please wait. The next round will appear here when it is available.",
    purchaseLimitNote: "You can buy only within your allowed card limit.",
    nextRound: "Next Round",
    myCards: "MY CARDS",
  },
  am: {
    welcome: "እንኳን ደህና መጡ",
    playWallet: "የጨዋታ ቦርሳ",
    mainWallet: "ዋና ቦርሳ",
    round: "ዙር",
    cardPrice: "የካርድ ዋጋ",
    prize: "የሽልማት ገንዘብ",
    liveRound: "ቀጥታ ጨዋታ",
    live: "ቀጥታ",
    salesOpen: "የካርድ ሽያጭ ክፍት ነው",
    drawing: "ቁጥሮች እየወጡ ነው",
    paused: "ጨዋታው ቆሟል",
    settling: "ሽልማቶች እየተሰሉ ነው",
    completed: "ዙሩ ተጠናቅቋል",
    waiting: "ቀጣዩን ዙር በመጠበቅ ላይ",
    timer: "ሽያጩ የሚዘጋበት ጊዜ",
    buyTitle: "የቢንጎ ካርዶችን ይግዙ",
    cardsSold: "የተሸጡ ካርዶች",
    maxCards: "ከፍተኛ የተጫዋች ገደብ",
    availableCards: "ያሉ ካርዶች",
    cardAvailable: "ክፍት",
    cardSold: "ተሽጧል",
    noCardsAvailable: "ሁሉም ካርዶች ተሽጠዋል።",
    purchaseSuccess: "የካርድ ግዢዎ ተሳክቷል!",
    purchaseError: "ግዢውን ማጠናቀቅ አልተቻለም።",
    cardLimitReached: "የዚህን ዙር የካርድ ገደብዎን ደርሰዋል።",
    cardAlreadySold: "ይህ ካርድ ተሽጧል። እባክዎ ሌላ ካርድ ይምረጡ።",
    insufficientBalance: "በቦርሳዎ ውስጥ በቂ ገንዘብ የለም።",
    gameStarting: "ቀጥታ ጨዋታው በመጀመር ላይ ነው...",
    retry: "እንደገና ይሞክሩ",
    loading: "ዳሽቦርድዎ በመጫን ላይ...",
    connectionError: "ዳሽቦርዱን መጫን አልተቻለም።",
    player: "ተጫዋች",
    etb: "ብር",
    noRound: "አሁን ንቁ ዙር የለም።",
    waitingDescription: "ቀጣዩ ዙር ሲዘጋጅ እዚህ ይታያል።",
    purchaseLimitNote: "በተፈቀደልዎት የካርድ ገደብ ውስጥ ብቻ መግዛት ይችላሉ።",
    nextRound: "ቀጣይ ዙር",
    myCards: "የእኔ ካርዶች",
  },
} as const;

type Language = keyof typeof translations;

/* =========================================================
   PERSISTED STATE
========================================================= */

const OWNED_CARDS_KEY = "tenkir_owned_cards";
const OWNED_CARDS_ROUND_KEY = "tenkir_owned_cards_round";
const HOME_CACHE_KEY = "tenkir_home_cache";
const HOME_CACHE_TTL_MS = 60_000;

const DISPLAY_SAFETY_OFFSET_MS = 3_000;
const GAME_REDIRECT_COOLDOWN_MS = 8_000;

/* =========================================================
   HELPERS
========================================================= */

function money(value: string | number) {
  return new Intl.NumberFormat("en-ET", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number(value) || 0);
}

function formatCountdown(milliseconds: number | null) {
  if (milliseconds === null) return "--:--";
  const totalSeconds = Math.max(0, Math.floor(milliseconds / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

function getRoundStatus(
  status: string,
  t: {
    salesOpen: string;
    drawing: string;
    paused: string;
    settling: string;
    completed: string;
  },
) {
  switch (status) {
    case "SALES_OPEN":
      return t.salesOpen;
    case "DRAWING":
      return t.drawing;
    case "PAUSED":
      return t.paused;
    case "SETTLING":
      return t.settling;
    case "COMPLETED":
      return t.completed;
    default:
      return status;
  }
}

function readOwnedCards(): Set<number> {
  if (typeof window === "undefined") return new Set();
  try {
    const raw = sessionStorage.getItem(OWNED_CARDS_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return new Set();
    return new Set(parsed.filter((n): n is number => typeof n === "number"));
  } catch {
    return new Set();
  }
}

function writeOwnedCards(roundId: string, owned: Set<number>) {
  if (typeof window === "undefined") return;
  try {
    sessionStorage.setItem(OWNED_CARDS_KEY, JSON.stringify([...owned]));
    sessionStorage.setItem(OWNED_CARDS_ROUND_KEY, roundId);
  } catch {
    /* ignore */
  }
}

function clearOwnedCards() {
  if (typeof window === "undefined") return;
  try {
    sessionStorage.removeItem(OWNED_CARDS_KEY);
    sessionStorage.removeItem(OWNED_CARDS_ROUND_KEY);
  } catch {
    /* ignore */
  }
}

function readHomeCache(): HomeData | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(HOME_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { data: HomeData; at: number };
    if (Date.now() - parsed.at > HOME_CACHE_TTL_MS) return null;
    return parsed.data;
  } catch {
    return null;
  }
}

function writeHomeCache(data: HomeData) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(
      HOME_CACHE_KEY,
      JSON.stringify({ data, at: Date.now() }),
    );
  } catch {
    /* ignore quota */
  }
}

/* =========================================================
   CARD CELL
========================================================= */

type CardState = "available" | "owned" | "sold";

const CardCell = memo(function CardCell({
  cardNumber,
  state,
  onClick,
}: {
  cardNumber: number;
  state: CardState;
  onClick: (n: number) => void;
}) {
  const isDisabled = state !== "available";
  return (
    <button
      type="button"
      disabled={isDisabled}
      onClick={() => onClick(cardNumber)}
      className={[
        "relative flex aspect-square items-center justify-center rounded-[6px] border text-[10px] font-bold transition-all duration-150",
        state === "owned"
          ? "border-emerald-400 bg-emerald-500 text-white shadow-[0_0_10px_rgba(16,185,129,.45)]"
          : state === "sold"
            ? "cursor-not-allowed border-slate-800/50 bg-[#0a0f15] text-slate-800"
            : "border-slate-700 bg-[#131b24] text-slate-300 hover:border-emerald-400 hover:bg-emerald-400/10 hover:text-emerald-300 active:scale-95",
      ].join(" ")}
    >
      {cardNumber}
    </button>
  );
});

/* =========================================================
   HOME PAGE
========================================================= */

export default function PlayerHomePage() {
  const router = useRouter();
  const { language } = usePlayerLanguage();
  const currentLanguage: Language = language === "am" ? "am" : "en";
  const t = translations[currentLanguage];

  /* -------- DATA -------- */
  const [data, setData] = useState<HomeData | null>(() => readHomeCache());
  const [error, setError] = useState("");
  const [remainingMs, setRemainingMs] = useState<number | null>(
    data?.round?.remainingSalesMs ?? null,
  );
  const [toast, setToast] = useState<{
    type: "error" | "success";
    message: string;
  } | null>(null);

  const requestInFlight = useRef(false);
  const dataRef = useRef<HomeData | null>(data);
  dataRef.current = data;

  const lastCompletedRedirectRef = useRef<number>(0);

  /* -------- OWNED CARDS -------- */
  const [ownedCards, setOwnedCards] = useState<Set<number>>(() => readOwnedCards());
  const ownedCardsRef = useRef(ownedCards);
  ownedCardsRef.current = ownedCards;

  const purchasingRef = useRef<Set<number>>(new Set());

  /* -------- LIVE SOLD CARDS (state, monotonic) -------- */
  const [liveSoldCards, setLiveSoldCards] = useState<Set<number>>(new Set());
  const liveSoldRoundRef = useRef<string | null>(null);

  /* Round-change detection: reset owned cards */
  const lastRoundIdRef = useRef<string | null>(null);
  useEffect(() => {
    const roundId = data?.round?.id ?? null;
    const storedRoundId =
      typeof window !== "undefined"
        ? sessionStorage.getItem(OWNED_CARDS_ROUND_KEY)
        : null;

    if (!roundId) {
      lastRoundIdRef.current = null;
      return;
    }

    if (storedRoundId && storedRoundId !== roundId) {
      clearOwnedCards();
      setOwnedCards(new Set());
    } else if (lastRoundIdRef.current && lastRoundIdRef.current !== roundId) {
      clearOwnedCards();
      setOwnedCards(new Set());
    }

    lastRoundIdRef.current = roundId;
  }, [data?.round?.id]);

  /* Merge server myCardNumbers */
  useEffect(() => {
    const round = data?.round;
    if (!round?.myCardNumbers || round.myCardNumbers.length === 0) return;
    setOwnedCards((prev) => {
      const next = new Set(prev);
      for (const n of round.myCardNumbers!) next.add(n);
      return next;
    });
  }, [data?.round?.myCardNumbers]);

  /* Persist owned */
  useEffect(() => {
    const roundId = data?.round?.id;
    if (!roundId) return;
    writeOwnedCards(roundId, ownedCards);
  }, [ownedCards, data?.round?.id]);

  /* Keep `liveSoldCards` in sync with the latest server snapshot.
     Reset when the round id changes; otherwise merge monotonically. */
  useEffect(() => {
    const r = data?.round;
    if (!r) {
      liveSoldRoundRef.current = null;
      setLiveSoldCards(new Set());
      return;
    }
    const incoming = r.soldCardNumbers ?? [];
    if (liveSoldRoundRef.current !== r.id) {
      liveSoldRoundRef.current = r.id;
      setLiveSoldCards(new Set(incoming));
      return;
    }
    setLiveSoldCards((prev) => {
      let changed = false;
      const next = new Set(prev);
      for (const n of incoming) {
        if (!next.has(n)) {
          next.add(n);
          changed = true;
        }
      }
      return changed ? next : prev;
    });
  }, [data?.round]);

  /* =======================================================
     LOAD HOME
  ======================================================= */
  const loadHome = useCallback(
    async (opts?: { force?: boolean }) => {
      if (requestInFlight.current && !opts?.force) return;
      requestInFlight.current = true;

      try {
        let response = await fetch("/api/player/home", {
          method: "GET",
          cache: "no-store",
          credentials: "include",
        });

        if (response.status === 401) {
          await new Promise((r) => setTimeout(r, 400));
          response = await fetch("/api/player/home", {
            method: "GET",
            cache: "no-store",
            credentials: "include",
          });
        }

        if (!response.ok) {
          if (response.status === 401 && dataRef.current) {
            setError("");
            return;
          }
          throw new Error(t.connectionError);
        }

        const result = (await response.json()) as HomeData;
        if (!result.success) throw new Error(t.connectionError);

        const serverNow = new Date(result.serverTime).getTime();
        let computedRemaining = result.round?.remainingSalesMs ?? null;
        if (result.round?.salesClosesAt) {
          const closesAt = new Date(result.round.salesClosesAt).getTime();
          computedRemaining = Math.max(0, closesAt - serverNow);
        }

        setData(result);
        setRemainingMs(computedRemaining);
        setError("");
        writeHomeCache(result);

        if (result.round?.status === "COMPLETED") {
          lastCompletedRedirectRef.current = Date.now();
        }
      } catch (err) {
        if (dataRef.current) {
          setError("");
          return;
        }
        setError(err instanceof Error ? err.message : t.connectionError);
      } finally {
        requestInFlight.current = false;
      }
    },
    [t.connectionError],
  );

  /* Initial load */
  const roundStatus = data?.round?.status;

  useEffect(() => {
    void loadHome({ force: true });
  }, [loadHome]);

  /* Poll with a stable interval.
     Dependencies are ONLY round status and a boolean "near close",
     not the continuously-changing remainingMs, so the interval does not
     get torn down every second. */
  const isSales = roundStatus === "SALES_OPEN";
  const nearClose = isSales && remainingMs !== null && remainingMs <= 5_000;

  useEffect(() => {
    const intervalMs = nearClose ? 1_000 : isSales ? 1_500 : 5_000;

    const id = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        void loadHome({ force: true });
      }
    }, intervalMs);

    return () => window.clearInterval(id);
  }, [loadHome, isSales, nearClose]);

  /* Countdown */
  useEffect(() => {
    if (remainingMs === null || remainingMs <= 0) return;
    const timer = window.setTimeout(() => {
      setRemainingMs((current) =>
        current === null ? null : Math.max(0, current - 1000),
      );
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [remainingMs]);

  /* Auto-redirect to game — DRAWING / PAUSED only, with cooldown */
  useEffect(() => {
    const isLiveDrawing = roundStatus === "DRAWING" || roundStatus === "PAUSED";
    if (!isLiveDrawing) return;
    const now = Date.now();
    if (now - lastCompletedRedirectRef.current < GAME_REDIRECT_COOLDOWN_MS) {
      return;
    }
    lastCompletedRedirectRef.current = now;
    router.replace("/game");
  }, [roundStatus, router]);

  /* =======================================================
     DERIVED
  ======================================================= */
  const round = data?.round ?? null;

  const maxRoundCards = Math.max(0, Math.floor(round?.maxCardsPerRound ?? 0));
  const maxPerPlayer = Math.max(0, Math.floor(round?.maxCardsPerPlayer ?? 0));

  const availableCardCount = Math.max(0, maxRoundCards - liveSoldCards.size);

  const displayName = data
    ? [data.player.firstName, data.player.lastName].filter(Boolean).join(" ") ||
      data.player.telegramUsername ||
      t.player
    : t.player;

  const playBalance = Number(data?.wallets.play.balance ?? 0);

  const displayRemaining =
    remainingMs === null
      ? null
      : Math.max(0, remainingMs - DISPLAY_SAFETY_OFFSET_MS);

  const isSalesPhase = round?.status === "SALES_OPEN";
  const isLivePhase = round?.status === "DRAWING" || round?.status === "PAUSED";
  const showPrizePool = isSalesPhase || isLivePhase;
  const showSoldCount = isSalesPhase;

  /* Live prize pool from sold count */
  const livePrizePool = useMemo(() => {
    if (!round) return 0;
    const price = Number(round.cardPrice || 0);
    const percent = Number(round.prizePoolPercent || 0);
    const carry = Number(round.carryForwardAmount || 0);
    const sales = liveSoldCards.size * price;
    const pool = (sales * percent) / 100 + carry;
    return Math.round(pool * 100) / 100;
  }, [round, liveSoldCards.size]);

  /* Toast auto-dismiss */
  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 3000);
    return () => window.clearTimeout(timer);
  }, [toast]);

  /* =======================================================
     PURCHASE
  ======================================================= */
  const handlePurchase = useCallback(
    async (cardNumber: number) => {
      const current = dataRef.current;
      if (!current?.round) return;
      const r = current.round;

      if (purchasingRef.current.has(cardNumber)) return;
      if (r.status !== "SALES_OPEN") return;
      if (remainingMs === 0) return;
      if (ownedCardsRef.current.has(cardNumber)) return;

      if (playBalance < Number(r.cardPrice)) {
        setToast({ type: "error", message: t.insufficientBalance });
        return;
      }
      if (ownedCardsRef.current.size >= r.maxCardsPerPlayer) {
        setToast({ type: "error", message: t.cardLimitReached });
        return;
      }
      if (liveSoldCards.has(cardNumber)) {
        setToast({ type: "error", message: t.cardAlreadySold });
        return;
      }

      purchasingRef.current.add(cardNumber);

      // Optimistic: mark as owned + sold locally
      startTransition(() => {
        setOwnedCards((prev) => {
          if (prev.has(cardNumber)) return prev;
          const next = new Set(prev);
          next.add(cardNumber);
          return next;
        });
        setLiveSoldCards((prev) => {
          if (prev.has(cardNumber)) return prev;
          const next = new Set(prev);
          next.add(cardNumber);
          return next;
        });
      });

      try {
        const response = await fetch("/api/game/cards/purchase", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "idempotency-key": crypto.randomUUID(),
          },
          credentials: "include",
          body: JSON.stringify({ roundId: r.id, cardNumber }),
        });

        if (!response.ok) {
          const errData = await response.json().catch(() => ({}));
          setOwnedCards((prev) => {
            if (!prev.has(cardNumber)) return prev;
            const next = new Set(prev);
            next.delete(cardNumber);
            return next;
          });
          setLiveSoldCards((prev) => {
            if (!prev.has(cardNumber)) return prev;
            const next = new Set(prev);
            next.delete(cardNumber);
            return next;
          });
          setToast({
            type: "error",
            message: errData.message || errData.error || t.purchaseError,
          });
          if (response.status === 400 || response.status === 409) {
            void loadHome({ force: true });
          }
        } else {
          // Refresh immediately to sync with server truth
          void loadHome({ force: true });
        }
      } catch (err) {
        console.error("Purchase error", err);
        setOwnedCards((prev) => {
          if (!prev.has(cardNumber)) return prev;
          const next = new Set(prev);
          next.delete(cardNumber);
          return next;
        });
        setLiveSoldCards((prev) => {
          if (!prev.has(cardNumber)) return prev;
          const next = new Set(prev);
          next.delete(cardNumber);
          return next;
        });
        setToast({ type: "error", message: t.purchaseError });
      } finally {
        purchasingRef.current.delete(cardNumber);
      }
    },
    [remainingMs, playBalance, liveSoldCards, t, loadHome],
  );

  const handlePurchaseRef = useRef(handlePurchase);
  handlePurchaseRef.current = handlePurchase;
  const handleCardClick = useCallback((n: number) => {
    void handlePurchaseRef.current(n);
  }, []);

  /* =======================================================
     RENDER GUARDS
  ======================================================= */
  if (!data && error) {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center bg-[#080d13] px-5 text-center text-white">
        <AlertCircle className="mb-3 h-8 w-8 text-rose-400" />
        <p className="text-sm text-rose-300">{error || t.connectionError}</p>
        <button
          type="button"
          onClick={() => void loadHome({ force: true })}
          className="mt-5 rounded-xl bg-emerald-400 px-5 py-3 text-sm font-bold text-slate-950"
        >
          {t.retry}
        </button>
      </main>
    );
  }

  if (!data) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#080d13] px-5 text-white">
        <div className="flex items-center gap-3 text-sm text-slate-400">
          <LoaderCircle className="h-5 w-5 animate-spin text-emerald-400" />
          {t.loading}
        </div>
      </main>
    );
  }

  return (
    <div className="w-full bg-[#080d13] text-white pb-32">
      <div className="relative mx-auto w-full max-w-[480px] bg-[#090f17] shadow-2xl min-h-screen">
        

        {/* BRAND */}
        <section className="relative flex flex-col items-center px-4 py-1">
          <div className="flex w-full items-center justify-center">
            <div className="flex flex-1 justify-center pr-14">
              <div className="text-center">
                <h2 className="text-[28px] font-black leading-none text-emerald-400 tracking-wide drop-shadow-md">
                  {currentLanguage === "am" ? "ጠንክር ቢንጎ" : "Tenkir Bingo"}
                </h2>
                <p className="mt-1.5 text-[9px] font-black tracking-[0.4em] text-slate-500">
                  T E N K I R&nbsp;&nbsp; B I N G O
                </p>
              </div>
            </div>
            <div className="absolute right-4">
              <PlayerLanguageSwitcher />
            </div>
          </div>
        </section>

        {/* TOP CARDS */}
        <section className="grid grid-cols-3 gap-2 px-3 pt-2">
          <div className="flex h-[76px] flex-col items-center justify-center rounded-xl border border-emerald-500/30 bg-[#0c131c] shadow-[0_0_15px_rgba(16,185,129,0.05)]">
            <p className="text-[8px] font-bold text-slate-400 text-center px-1">{t.timer}</p>
            <p className="mt-1 text-[22px] font-black tabular-nums text-white">
              {round?.status === "SALES_OPEN" ? formatCountdown(displayRemaining) : "--:--"}
            </p>
          </div>

          <div className="flex h-[76px] flex-col items-center justify-center rounded-xl border border-cyan-400/40 bg-[#0a1b2a] shadow-[0_0_15px_rgba(34,211,238,0.1)]">
            <div className="rounded bg-cyan-400/10 px-2 py-0.5 text-[8px] font-bold text-cyan-300">
              {t.cardPrice}
            </div>
            <p className="mt-1 text-[20px] font-black tabular-nums text-cyan-300">
              {round ? money(round.cardPrice) : "0.00"}
            </p>
            <span className="text-[7px] font-bold text-slate-500">{t.etb}</span>
          </div>

          <div className="flex h-[76px] flex-col items-center justify-center rounded-xl border border-amber-500/30 bg-[#161008]">
            <div className="flex items-center gap-1">
              <Trophy className="h-2.5 w-2.5 text-amber-500" />
              <p className="text-[7px] font-bold text-slate-400">{t.prize}</p>
            </div>
            <p className="mt-1 text-[18px] font-black tabular-nums text-amber-300">
              {showPrizePool && round ? money(livePrizePool) : "0.00"}
            </p>
            <span className="text-[7px] font-bold text-slate-500">{t.etb}</span>
          </div>
        </section>

        {/* STATUS BAR */}
        <section className="mt-3 px-3">
          <div className="flex h-[44px] items-center justify-between rounded-xl bg-[#0f1620] px-3 border border-slate-800/50">
            <div className="flex min-w-0 items-center gap-2">
              <div className="flex h-6 w-6 items-center justify-center rounded-full bg-emerald-500/20">
                <Wifi className="h-3.5 w-3.5 text-emerald-400" />
              </div>
              <div className="min-w-0">
                <p className="truncate text-[10px] font-black text-white">
                  {round ? `${t.liveRound} #${round.roundNumber}` : t.waiting}
                </p>
                <p className="truncate text-[8px] text-slate-500">
                  {round ? getRoundStatus(round.status, t) : t.waitingDescription}
                </p>
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <span
                className="flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[9px] font-black text-emerald-400 tabular-nums"
                title={t.myCards}
              >
                <Ticket className="h-2.5 w-2.5" />
                {isSalesPhase ? ownedCards.size : 0}/{isSalesPhase ? maxPerPlayer : 0}
              </span>
              {showSoldCount && (
                <span className="text-[10px] font-black text-slate-400 tabular-nums">
                  {liveSoldCards.size}/{maxRoundCards}
                </span>
              )}
            </div>
          </div>
        </section>

        {/* CARD GRID / STATES */}
        {round?.status === "SALES_OPEN" ? (
          <section className="px-2 pt-3 pb-8">
            {availableCardCount > 0 ? (
              <div className="grid grid-cols-10 gap-1.5">
                {Array.from({ length: maxRoundCards }, (_, i) => i + 1).map(
                  (cardNumber) => {
                    const isOwned = ownedCards.has(cardNumber);
                    const isSoldByOther = !isOwned && liveSoldCards.has(cardNumber);
                    const state: CardState = isOwned
                      ? "owned"
                      : isSoldByOther
                        ? "sold"
                        : "available";
                    return (
                      <CardCell
                        key={cardNumber}
                        cardNumber={cardNumber}
                        state={state}
                        onClick={handleCardClick}
                      />
                    );
                  },
                )}
              </div>
            ) : (
              <div className="flex h-[120px] flex-col items-center justify-center rounded-xl border border-slate-800 bg-[#101720]">
                <Ticket className="mb-2 h-6 w-6 text-slate-600" />
                <p className="text-[10px] font-bold text-slate-500">
                  {t.noCardsAvailable}
                </p>
              </div>
            )}
          </section>
        ) : !round ? (
          <section className="px-3 pt-3 pb-8">
            <div className="flex flex-col items-center justify-center rounded-xl border border-slate-800 bg-[#101720] px-5 py-10 text-center">
              <Clock3 className="h-8 w-8 text-slate-600" />
              <h2 className="mt-3 text-sm font-black text-white">{t.noRound}</h2>
              <p className="mt-2 text-[10px] leading-relaxed text-slate-500">
                {t.waitingDescription}
              </p>
            </div>
          </section>
        ) : null}

        {/* FLOATING LIVE BUTTON */}
        {round && (
          <div className="fixed bottom-[80px] right-4 z-40">
            <button
              onClick={() => router.push("/game")}
              className="flex h-[70px] w-[70px] flex-col items-center justify-center rounded-full border-2 border-cyan-400/50 bg-[#0b1b2a] shadow-[0_0_20px_rgba(34,211,238,0.3)] transition active:scale-95"
            >
              <span className="flex items-center gap-1 text-[8px] font-black text-rose-500">
                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-rose-500" />
                LIVE
              </span>
              <span className="mt-0.5 text-[11px] font-black text-cyan-300">
                {money(livePrizePool)}
              </span>
              <span className="text-[7px] text-slate-400">ETB</span>
            </button>
          </div>
        )}

        {/* TOAST */}
        {toast && (
          <div
            className={`fixed bottom-[160px] left-1/2 z-50 flex -translate-x-1/2 items-center gap-2 rounded-xl px-4 py-2.5 text-[11px] font-black text-white shadow-2xl ${
              toast.type === "error" ? "bg-rose-500" : "bg-emerald-500"
            }`}
          >
            {toast.type === "error" ? (
              <AlertCircle className="h-4 w-4" />
            ) : (
              <CheckCircle2 className="h-4 w-4" />
            )}
            {toast.message}
          </div>
        )}
      </div>
    </div>
  );
}