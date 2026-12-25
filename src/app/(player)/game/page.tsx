"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  AlertCircle,
  CheckCircle2,
  LoaderCircle,
  Ticket,
  Volume2,
  VolumeX,
} from "lucide-react";

import { usePlayerLanguage } from "@/hooks/use-player-language";

/* =========================================================
   TYPES
========================================================= */

type Language = "en" | "am";

type RoundStatus =
  | "SCHEDULED"
  | "SALES_OPEN"
  | "DRAWING"
  | "PAUSED"
  | "SETTLING"
  | "COMPLETED"
  | "CANCELLED"
  | "INTEGRITY_HOLD";

type Draw = {
  sequence: number;
  number: number;
  letter: string;
  drawnAt: string;
};

type RoundWinner = {
  id: string;
  name: string;
  phone: string;
  cardNumber: number;
  amount: string;
  rankName: string;
  numbers?: number[][];
};

type ActiveRound = {
  id: string;
  roundNumber: string;
  status: RoundStatus;
  lastConfirmedDraw: number;
  cardCount: number;
  config?: {
    cardPrice: string;
    maxCardsPerPlayer: number;
    salesDurationSeconds: number;
    drawIntervalMs: number;
    maxDrawCount: number;
  };
  draws: Draw[];
  latestDraw: Draw | null;
  winners?: RoundWinner[];
};

type PlayerCard = {
  id: string;
  roundId: string;
  roundNumber: string;
  roundStatus: RoundStatus;
  lastConfirmedDraw: number;
  cardNumber: number;
  numbers: number[][];
  status: string;
  purchasePrice: string;
  purchasedAt: string;
};

type PrizeHistory = {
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
  currentRound: {
    id: string;
    number: string;
    status: RoundStatus;
    totalPrizePool: string;
    ranks: unknown[];
  } | null;
  history: PrizeHistory[];
};

/* =========================================================
   CONSTANTS
========================================================= */

const LETTERS = ["B", "I", "N", "G", "O"] as const;

const COLUMN_RANGES: Record<
  (typeof LETTERS)[number],
  [number, number]
> = {
  B: [1, 15],
  I: [16, 30],
  N: [31, 45],
  G: [46, 60],
  O: [61, 75],
};

const TOTAL_BALLS = 75;
const POLL_INTERVAL_MS = 2500;

// Early-stop / forced-winner tuning (client-side detection)
const EARLY_STOP_WINNER_THRESHOLD = 3;
const EARLY_STOP_MIN_DRAWS = 17;
const FORCE_WINNER_GRACE_DRAWS = 4;

// Statuses where the game page should NOT stay open
const AUTO_EXIT_STATUSES: RoundStatus[] = [
  "SCHEDULED",
  "SALES_OPEN",
  "PAUSED",
  "CANCELLED",
  "INTEGRITY_HOLD",
];

const AMHARIC_LETTERS: Record<string, string> = {
  B: "ቢ", I: "አይ", N: "ኤን", G: "ጂ", O: "ኦ",
};

const ENGLISH_NUMBERS: Record<number, string> = {
  1: "One", 2: "Two", 3: "Three", 4: "Four", 5: "Five", 6: "Six", 7: "Seven", 8: "Eight", 9: "Nine", 10: "Ten",
  11: "Eleven", 12: "Twelve", 13: "Thirteen", 14: "Fourteen", 15: "Fifteen", 16: "Sixteen", 17: "Seventeen", 18: "Eighteen", 19: "Nineteen", 20: "Twenty",
  21: "Twenty One", 22: "Twenty Two", 23: "Twenty Three", 24: "Twenty Four", 25: "Twenty Five", 26: "Twenty Six", 27: "Twenty Seven", 28: "Twenty Eight", 29: "Twenty Nine", 30: "Thirty",
  31: "Thirty One", 32: "Thirty Two", 33: "Thirty Three", 34: "Thirty Four", 35: "Thirty Five", 36: "Thirty Six", 37: "Thirty Seven", 38: "Thirty Eight", 39: "Thirty Nine", 40: "Forty",
  41: "Forty One", 42: "Forty Two", 43: "Forty Three", 44: "Forty Four", 45: "Forty Five", 46: "Forty Six", 47: "Forty Seven", 48: "Forty Eight", 49: "Forty Nine", 50: "Fifty",
  51: "Fifty One", 52: "Fifty Two", 53: "Fifty Three", 54: "Fifty Four", 55: "Fifty Five", 56: "Fifty Six", 57: "Fifty Seven", 58: "Fifty Eight", 59: "Fifty Nine", 60: "Sixty",
  61: "Sixty One", 62: "Sixty Two", 63: "Sixty Three", 64: "Sixty Four", 65: "Sixty Five", 66: "Sixty Six", 67: "Sixty Seven", 68: "Sixty Eight", 69: "Sixty Nine", 70: "Seventy",
  71: "Seventy One", 72: "Seventy Two", 73: "Seventy Three", 74: "Seventy Four", 75: "Seventy Five",
};

const AMHARIC_NUMBERS: Record<number, string> = {
  1: "አንድ", 2: "ሁለት", 3: "ሶስት", 4: "አራት", 5: "አምስት", 6: "ስድስት", 7: "ሰባት", 8: "ስምንት", 9: "ዘጠኝ", 10: "አስር",
  11: "አስራ አንድ", 12: "አስራ ሁለት", 13: "አስራ ሶስት", 14: "አስራ አራት", 15: "አስራ አምስት", 16: "አስራ ስድስት", 17: "አስራ ሰባት", 18: "አስራ ስምንት", 19: "አስራ ዘጠኝ", 20: "ሃያ",
  21: "ሃያ አንድ", 22: "ሃያ ሁለት", 23: "ሃያ ሶስት", 24: "ሃያ አራት", 25: "ሃያ አምስት", 26: "ሃያ ስድስት", 27: "ሃያ ሰባት", 28: "ሃያ ስምንት", 29: "ሃያ ዘጠኝ", 30: "ሰላሳ",
  31: "ሰላሳ አንድ", 32: "ሰላሳ ሁለት", 33: "ሰላሳ ሶስት", 34: "ሰላሳ አራት", 35: "ሰላሳ አምስት", 36: "ሰላሳ ስድስት", 37: "ሰላሳ ሰባት", 38: "ሰላሳ ስምንት", 39: "ሰላሳ ዘጠኝ", 40: "አርባ",
  41: "አርባ አንድ", 42: "አርባ ሁለት", 43: "አርባ ሶስት", 44: "አርባ አራት", 45: "አርባ አምስት", 46: "አርባ ስድስት", 47: "አርባ ሰባት", 48: "አርባ ስምንት", 49: "አርባ ዘጠኝ", 50: "ሃምሳ",
  51: "ሃምሳ አንድ", 52: "ሃምሳ ሁለት", 53: "ሃምሳ ሶስት", 54: "ሃምሳ አራት", 55: "ሃምሳ አምስት", 56: "ሃምሳ ስድስት", 57: "ሃምሳ ሰባት", 58: "ሃምሳ ስምንት", 59: "ሃምሳ ዘጠኝ", 60: "ስልሳ",
  61: "ስልሳ አንድ", 62: "ስልሳ ሁለት", 63: "ስልሳ ሶስት", 64: "ስልሳ አራት", 65: "ስልሳ አምስት", 66: "ስልሳ ስድስት", 67: "ስልሳ ሰባት", 68: "ስልሳ ስምንት", 69: "ስልሳ ዘጠኝ", 70: "ሰባ",
  71: "ሰባ አንድ", 72: "ሰባ ሁለት", 73: "ሰባ ሶስት", 74: "ሰባ አራት", 75: "ሰባ አምስት",
};

const TEXT = {
  en: {
    round: "Round",
    card: "Card",
    prize: "Prize",
    balls: "Balls",
    myTicket: "My Ticket",
    noCards: "No ticket purchased",
    waiting: "Waiting...",
    loading: "Loading game...",
    error: "Unable to load game.",
    retry: "Try again",
    back: "Back",
    winner: "WINNER",
    congratulations: "CONGRATULATIONS!",
    loadingResults: "Loading final results...",
    totalPrize: "TOTAL PRIZE",
    noWin: "No prize was recorded for your cards.",
    prizes: "PRIZES",
    cardNumber: "Card",
    phone: "Phone",
    live: "LIVE",
    youAreWinner: "YOU ARE THE WINNER!",
    otherWinner: "WINNER",
    othersWon: "OTHER PLAYERS WON",
    youWon: "YOU WON",
    yourPrize: "YOUR PRIZE",
    noActiveGame: "No active game right now.",
  },
  am: {
    round: "ዙር",
    card: "ካርድ",
    prize: "ሽልማት",
    balls: "ቁጥሮች",
    myTicket: "የእኔ ቲኬት",
    noCards: "የተገዛ ቲኬት የለም",
    waiting: "በመጠባበቅ ላይ...",
    loading: "ጨዋታው በመጫን ላይ...",
    error: "የጨዋታ መረጃ መጫን አልተቻለም።",
    retry: "እንደገና ሞክር",
    back: "ተመለስ",
    winner: "አሸናፊ",
    congratulations: "እንኳን ደስ አለዎት!",
    loadingResults: "የመጨረሻ ውጤት በመጫን ላይ...",
    totalPrize: "ጠቅላላ ሽልማት",
    noWin: "ለካርዶችዎ ሽልማት አልተመዘገበም።",
    prizes: "ሽልማቶች",
    cardNumber: "ካርድ",
    phone: "ስልክ",
    live: "ቀጥታ",
    youAreWinner: "እርስዎ አሸናፊ ነዎት!",
    otherWinner: "አሸናፊ",
    othersWon: "ሌሎች ተጫዋቾች አሸንፈዋል",
    youWon: "እርስዎ አሸንፈዋል",
    yourPrize: "የእርስዎ ሽልማት",
    noActiveGame: "አሁን ንቁ ጨዋታ የለም።",
  },
} as const;

/* =========================================================
   HELPERS
========================================================= */

function formatETB(value: string | number) {
  const amount = Number(value);
  if (!Number.isFinite(amount)) return `${value} ETB`;
  return `${amount.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })} ETB`;
}

function formatCompact(value: string | number) {
  const amount = Number(value);
  if (!Number.isFinite(amount)) return String(value);
  return amount.toLocaleString("en-US", { maximumFractionDigits: 0 });
}

function maskPhone(phone: string): string {
  if (!phone) return "";
  const digits = phone.replace(/\D/g, "");
  let local = digits;
  if (local.startsWith("251") && local.length >= 12) local = "0" + local.slice(3);
  if (local.startsWith("9") && local.length === 9) local = "0" + local;
  if (local.length < 6) return phone;
  return `${local.slice(0, 4)}****${local.slice(-2)}`;
}

function getEnglishSpokenNumber(number: number) { return ENGLISH_NUMBERS[number] ?? String(number); }
function getAmharicSpokenNumber(number: number) { return AMHARIC_NUMBERS[number] ?? String(number); }
function getAmharicLetter(letter: string) { return AMHARIC_LETTERS[letter] ?? letter; }

function isSameDrawList(a: Draw[], b: Draw[]) {
  if (a.length !== b.length) return false;
  if (a.length === 0) return true;
  return a[a.length - 1]?.sequence === b[b.length - 1]?.sequence;
}

/* Cookie helpers for fast winner cache */
function setCookie(name: string, value: string, maxAgeSeconds = 3600) {
  if (typeof document === "undefined") return;
  try {
    document.cookie = `${encodeURIComponent(name)}=${encodeURIComponent(value)}; max-age=${maxAgeSeconds}; path=/; SameSite=Lax`;
  } catch { /* ignore */ }
}

function getCookie(name: string): string | null {
  if (typeof document === "undefined") return null;
  try {
    const key = encodeURIComponent(name) + "=";
    const parts = document.cookie.split("; ");
    for (const part of parts) {
      if (part.startsWith(key)) return decodeURIComponent(part.slice(key.length));
    }
  } catch { /* ignore */ }
  return null;
}

/* =========================================================
   GAME PAGE
========================================================= */

export default function GamePage() {
  const { language } = usePlayerLanguage() as { language: Language };
  const t = TEXT[language];
  const router = useRouter();

  /* STATE */
  const [round, setRound] = useState<ActiveRound | null>(null);
  const [cards, setCards] = useState<PlayerCard[]>([]);
  const [prizeData, setPrizeData] = useState<PrizeResponse | null>(null);
  const [draws, setDraws] = useState<Draw[]>([]);
  const [muted, setMuted] = useState(false);
  const [hasError, setHasError] = useState(false);
  const [roundCompleted, setRoundCompleted] = useState(false);
  const [completionResultsLoading, setCompletionResultsLoading] = useState(false);
  const [roundWinners, setRoundWinners] = useState<RoundWinner[]>([]);
  const [hasLoadedInitial, setHasLoadedInitial] = useState(false);

  /* REFS */
  const availableVoicesRef = useRef<SpeechSynthesisVoice[]>([]);
  const lastAnnouncedSequence = useRef<number>(0);
  const requestInProgress = useRef(false);
  const roundIdRef = useRef<string | null>(null);
  const completionHandledRef = useRef(false);
  const audioQueueRef = useRef<Promise<void>>(Promise.resolve());
  const earlyStopSentRef = useRef(false);
  const forceWinnerSentRef = useRef(false);
  const winnersFetchedRef = useRef(false);
  const exitRedirectedRef = useRef(false);

  /* VOICE LOADING */
  useEffect(() => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    const loadVoices = () => { availableVoicesRef.current = window.speechSynthesis.getVoices(); };
    loadVoices();
    window.speechSynthesis.addEventListener("voiceschanged", loadVoices);
    return () => { window.speechSynthesis.removeEventListener("voiceschanged", loadVoices); };
  }, []);

  useEffect(() => {
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
  }, [language]);

  const toggleMute = () => {
    setMuted((prev) => {
      const next = !prev;
      if (next && typeof window !== "undefined") {
        window.speechSynthesis?.cancel();
      }
      return next;
    });
  };

  const getAmharicVoice = useCallback(() => {
    const voices = availableVoicesRef.current;
    return voices.find((voice) => voice.lang.toLowerCase().startsWith("am")) ??
      voices.find((voice) => voice.name.toLowerCase().includes("amharic")) ?? null;
  }, []);

  const getEnglishVoice = useCallback(() => {
    const voices = availableVoicesRef.current;
    return voices.find((voice) => voice.lang.toLowerCase().startsWith("en")) ?? null;
  }, []);

  const playAmharicAudio = useCallback((draw: Draw) => {
    return new Promise<void>((resolve) => {
      if (typeof window === "undefined") { resolve(); return; }
      const audio = new Audio(`/sounds/amharic/${draw.letter}-${draw.number}.mp3`);
      audio.preload = "auto";
      audio.volume = 1;
      const finish = () => { audio.onended = null; audio.onerror = null; resolve(); };
      audio.onended = finish;
      audio.onerror = finish;
      void audio.play().catch(() => finish());
    });
  }, []);

  const speakOneDraw = useCallback(async (draw: Draw) => {
    if (muted || typeof window === "undefined") return;
    if (language === "am") {
      const amharicVoice = getAmharicVoice();
      if (amharicVoice) {
        const spokenText = `${getAmharicLetter(draw.letter)} ${getAmharicSpokenNumber(draw.number)}`;
        await new Promise<void>((resolve) => {
          const utterance = new SpeechSynthesisUtterance(spokenText);
          utterance.lang = amharicVoice.lang;
          utterance.voice = amharicVoice;
          utterance.rate = 0.82; utterance.pitch = 1; utterance.volume = 1;
          utterance.onend = () => resolve();
          utterance.onerror = () => resolve();
          window.speechSynthesis.speak(utterance);
        });
        return;
      }
      await playAmharicAudio(draw);
      return;
    }
    if (!("speechSynthesis" in window)) return;
    const englishVoice = getEnglishVoice();
    const spokenText = `${draw.letter} ${getEnglishSpokenNumber(draw.number)}`;
    await new Promise<void>((resolve) => {
      const utterance = new SpeechSynthesisUtterance(spokenText);
      utterance.lang = englishVoice?.lang ?? "en-US";
      if (englishVoice) utterance.voice = englishVoice;
      utterance.rate = 0.9; utterance.pitch = 1; utterance.volume = 1;
      utterance.onend = () => resolve();
      utterance.onerror = () => resolve();
      window.speechSynthesis.speak(utterance);
    });
  }, [getAmharicVoice, getEnglishVoice, language, muted, playAmharicAudio]);

  const speakDraws = useCallback((newDraws: Draw[]) => {
    if (muted || newDraws.length === 0) return;
    audioQueueRef.current = audioQueueRef.current.then(async () => {
      for (const draw of newDraws) {
        if (muted) break;
        await speakOneDraw(draw);
      }
    }).catch((error) => console.error("Draw speech error:", error));
  }, [muted, speakOneDraw]);

  const loadPrizeData = useCallback(async () => {
    try {
      const response = await fetch("/api/player/prizes?page=1&limit=20", { cache: "no-store" });
      if (!response.ok) return;
      const data = (await response.json()) as PrizeResponse;
      setPrizeData((previous) => {
        if (JSON.stringify(previous?.currentRound) === JSON.stringify(data.currentRound) && previous?.history.length === data.history.length) return previous;
        return data;
      });
    } catch (error) { console.error("Prize load error:", error); }
  }, []);

  const loadCards = useCallback(async (roundId: string, signal?: AbortSignal) => {
    try {
      const response = await fetch(`/api/game/cards?roundId=${encodeURIComponent(roundId)}&page=1&limit=50`, { cache: "no-store", signal });
      if (!response.ok) return;
      const data = await response.json();
      setCards(Array.isArray(data.cards) ? (data.cards as PlayerCard[]) : []);
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return;
      console.error("Card load error:", error);
    }
  }, []);

  // Fast, cookie/session-cached fetch of ALL round winners.

  // Fast, cookie/session-cached fetch of ALL round winners.
  const fetchRoundWinners = useCallback(async (roundId: string): Promise<RoundWinner[] | null> => {
    const cookieKey = `round_winners_${roundId}`;

    try {
      // 1) Cookie cache
      const cookieRaw = getCookie(cookieKey);

      if (cookieRaw) {
        const parsed = JSON.parse(cookieRaw) as RoundWinner[];
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }

      // 2) Session storage cache
      if (typeof window !== "undefined") {
        const cached = window.sessionStorage.getItem(`round-winners:${roundId}`);

        if (cached) {
          const parsed = JSON.parse(cached) as RoundWinner[];
          if (Array.isArray(parsed) && parsed.length > 0) return parsed;
        }
      }

      // 3) Primary winners endpoint
      let response = await fetch(
        `/api/game/rounds/${encodeURIComponent(roundId)}/winners`,
        { cache: "no-store" }
      );

      if (response.ok) {
        const data = await response.json();

        const winners = (
          data.winners ??
          data.round?.winners ??
          []
        ) as RoundWinner[];

        if (Array.isArray(winners) && winners.length > 0) {
          setCookie(cookieKey, JSON.stringify(winners));

          if (typeof window !== "undefined") {
            window.sessionStorage.setItem(
              `round-winners:${roundId}`,
              JSON.stringify(winners)
            );
          }

          return winners;
        }
      }

      // 4) Fallback to the main round endpoint
      response = await fetch(
        `/api/game/rounds/${encodeURIComponent(roundId)}`,
        { cache: "no-store" }
      );

      if (response.ok) {
        const data = await response.json();

        const winners = (
          data.winners ??
          data.round?.winners ??
          []
        ) as RoundWinner[];

        if (Array.isArray(winners) && winners.length > 0) {
          setCookie(cookieKey, JSON.stringify(winners));

          if (typeof window !== "undefined") {
            window.sessionStorage.setItem(
              `round-winners:${roundId}`,
              JSON.stringify(winners)
            );
          }

          return winners;
        }
      }
    } catch (error) {
      console.error("Round winners fetch error:", error);
    }

    return null;
  }, []);


  const loadInitialData = useCallback(async () => {
    setHasError(false);
    const controller = new AbortController();
    try {
      const [roundResponse, prizeResponse] = await Promise.all([
        fetch("/api/game/active-round", { cache: "no-store", signal: controller.signal }),
        fetch("/api/player/prizes?page=1&limit=20", { cache: "no-store", signal: controller.signal }),
      ]);
      if (!roundResponse.ok) throw new Error("ROUND_LOAD_FAILED");

      const roundData = await roundResponse.json();
      const activeRound = roundData.round as ActiveRound | null;
      if (prizeResponse.ok) setPrizeData((await prizeResponse.json()) as PrizeResponse);

      if (!activeRound) {
        setRound(null); setCards([]); setDraws([]);
        roundIdRef.current = null; setRoundCompleted(false);
        completionHandledRef.current = false;
        setHasLoadedInitial(true);
        router.replace("/home");
        return;
      }

      // Game page is only active from DRAWING to COMPLETED.
      if (AUTO_EXIT_STATUSES.includes(activeRound.status)) {
        setHasLoadedInitial(true);
        router.replace("/home");
        return;
      }

      const initialDraws = activeRound.draws ?? [];
      setRound(activeRound); setDraws(initialDraws);
      roundIdRef.current = activeRound.id;
      setRoundCompleted(activeRound.status === "COMPLETED");
      lastAnnouncedSequence.current = initialDraws.reduce((max, draw) => Math.max(max, draw.sequence), 0);
      completionHandledRef.current = activeRound.status === "COMPLETED";
      winnersFetchedRef.current = false;
      earlyStopSentRef.current = false;
      forceWinnerSentRef.current = false;
      exitRedirectedRef.current = false;
      setHasLoadedInitial(true);
      await loadCards(activeRound.id, controller.signal);
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return;
      console.error("Game load error:", error);
      setHasError(true);
      setHasLoadedInitial(true);
    }
    return () => controller.abort();
  }, [loadCards, router]);

  const requestEarlyStop = useCallback(async (roundId: string, reason: "early-winners" | "force-winner") => {
    try {
      await fetch(`/api/game/rounds/${encodeURIComponent(roundId)}/force-stop`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason }),
      });
    } catch (error) {
      console.error("Early stop request failed:", error);
    }
  }, []);

  const refreshDraws = useCallback(async () => {
    const roundId = roundIdRef.current;
    if (!roundId || requestInProgress.current) return;
    requestInProgress.current = true;
    const controller = new AbortController();

    try {
      const response = await fetch(
        `/api/game/rounds/${encodeURIComponent(roundId)}`,
        { cache: "no-store", signal: controller.signal }
      );
      if (!response.ok) return;
      const data = await response.json();
      const updatedRound = data.round as ActiveRound | null;
      if (!updatedRound) return;

      // If the round moved to a non-drawing status, auto exit to home.
      if (AUTO_EXIT_STATUSES.includes(updatedRound.status) && !roundCompleted) {
        if (!exitRedirectedRef.current) {
          exitRedirectedRef.current = true;
          router.replace("/home");
        }
        return;
      }

      const nextDraws = updatedRound.draws ?? [];
      setDraws((previous) => isSameDrawList(previous, nextDraws) ? previous : nextDraws);

      setRound((previous) => {
        if (!previous) return previous;
        if (previous.status === updatedRound.status && previous.lastConfirmedDraw === updatedRound.lastConfirmedDraw && previous.draws.length === nextDraws.length) return previous;
        return { ...previous, status: updatedRound.status, lastConfirmedDraw: updatedRound.lastConfirmedDraw, draws: nextDraws, latestDraw: nextDraws[nextDraws.length - 1] ?? null };
      });

      const latestSequence = nextDraws.reduce((max, draw) => Math.max(max, draw.sequence), 0);
      const lastSequence = lastAnnouncedSequence.current;

      if (latestSequence > lastSequence) {
        const newDraws = nextDraws.filter((draw) => draw.sequence > lastSequence).sort((a, b) => a.sequence - b.sequence);
        if (newDraws.length > 0) speakDraws(newDraws);
        lastAnnouncedSequence.current = latestSequence;
      }

      // FIX #1: guard config before reading maxDrawCount
      if (updatedRound.status === "DRAWING") {
  const maxDraw = updatedRound.config?.maxDrawCount;
  if (typeof maxDraw === "number") {
    const drawCount = nextDraws.length;
    const winnersNow =
      (updatedRound as unknown as { winnerCount?: number }).winnerCount ??
      updatedRound.winners?.length ??
      0;

    const stopBeforeMax =
      winnersNow >= EARLY_STOP_WINNER_THRESHOLD &&
      drawCount < maxDraw &&
      !earlyStopSentRef.current;

    if (stopBeforeMax) {
      earlyStopSentRef.current = true;
      void requestEarlyStop(roundId, "early-winners");
    }
    // 1 or 2 winners before max → do nothing, let it keep drawing.
    // At/after max with 0 winners → do nothing, let it keep drawing.
    // At/after max with >=1 winners → server will settle on its own.
  }
}

      if (updatedRound.status === "COMPLETED" && !completionHandledRef.current) {
        completionHandledRef.current = true;
        setRoundCompleted(true);
        setCompletionResultsLoading(true);
        if (!muted && typeof window !== "undefined" && "speechSynthesis" in window) {
          window.speechSynthesis.cancel();
          const text = language === "am" ? "ቢንጎ!" : "Bingo!";
          const utterance = new SpeechSynthesisUtterance(text);
          const voice = language === "am" ? getAmharicVoice() : getEnglishVoice();
          utterance.lang = voice?.lang ?? (language === "am" ? "am-ET" : "en-US");
          if (voice) utterance.voice = voice;
          utterance.rate = 0.9; utterance.pitch = 1; utterance.volume = 1;
          window.speechSynthesis.speak(utterance);
        }
        try {
          await loadPrizeData();
          const allWinners = await fetchRoundWinners(roundId);
          if (allWinners && allWinners.length > 0) {
            setRoundWinners(allWinners);
            winnersFetchedRef.current = true;
          } else if (updatedRound.winners) {
            setRoundWinners(updatedRound.winners);
            winnersFetchedRef.current = true;
          }
        } catch (error) { console.error("Final result error:", error); } finally { setCompletionResultsLoading(false); }
      }
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return;
      console.error("Draw refresh error:", error);
    } finally {
      requestInProgress.current = false;
    }
  }, [fetchRoundWinners, getAmharicVoice, getEnglishVoice, language, loadPrizeData, muted, requestEarlyStop, router, speakDraws]);

  useEffect(() => { void loadInitialData(); }, [loadInitialData]);

  useEffect(() => {
    if (!round?.id || roundCompleted) return;
    const interval = window.setInterval(() => {
      if (document.visibilityState === "visible") void refreshDraws();
    }, POLL_INTERVAL_MS);
    return () => window.clearInterval(interval);
  }, [round?.id, roundCompleted, refreshDraws]);

  // Auto redirect to home after prize popup finishes
  useEffect(() => {
    if (!roundCompleted || completionResultsLoading) return;
    const timeout = window.setTimeout(() => {
      router.replace("/home");
    }, 6000);
    return () => window.clearTimeout(timeout);
  }, [roundCompleted, completionResultsLoading, router]);

  // If loaded on a COMPLETED round, still fetch full winners
  useEffect(() => {
    const roundId = round?.id;
    if (!roundId || round.status !== "COMPLETED" || winnersFetchedRef.current) return;
    winnersFetchedRef.current = true;
    let cancelled = false;
    (async () => {
      const allWinners = await fetchRoundWinners(roundId);
      if (!cancelled && allWinners) setRoundWinners(allWinners);
    })();
    return () => { cancelled = true; };
  }, [round?.id, round?.status, fetchRoundWinners]);

  useEffect(() => {
    return () => { if (typeof window !== "undefined" && "speechSynthesis" in window) window.speechSynthesis.cancel(); };
  }, []);

  /* DERIVED DATA */
  const drawnNumbers = useMemo(() => new Set(draws.map((draw) => draw.number)), [draws]);
  const latestDraw = useMemo(() => draws.length > 0 ? draws[draws.length - 1] : null, [draws]);
  const sortedDraws = useMemo(() => draws.slice().sort((a, b) => b.sequence - a.sequence), [draws]);

  const prizeRound = useMemo(() => {
    if (!prizeData?.currentRound || prizeData.currentRound.id !== round?.id) return null;
    return prizeData.currentRound;
  }, [prizeData, round?.id]);

  const myRoundWins = useMemo(() => prizeData?.history.filter((item) => item.roundNumber === round?.roundNumber) ?? [], [prizeData, round?.roundNumber]);
  const totalMyWin = useMemo(() => myRoundWins.reduce((sum, item) => sum + Number(item.amount), 0), [myRoundWins]);

  const displayWinners = useMemo<RoundWinner[]>(() => {
    if (roundWinners.length > 0) return roundWinners;
    return myRoundWins.map((winner) => ({
      id: winner.id, name: "You", phone: "", cardNumber: winner.cardNumber, amount: winner.amount, rankName: winner.rankName,
      numbers: cards.find((card) => card.cardNumber === winner.cardNumber)?.numbers,
    }));
  }, [cards, myRoundWins, roundWinners]);

  const hasSingleWinner = displayWinners.length === 1;
  const isCurrentPlayerWinner = myRoundWins.length > 0;
  const totalOtherWin = useMemo(
    () => displayWinners.reduce((sum, w) => sum + Number(w.amount), 0),
    [displayWinners]
  );

  const singleWinnerIsMe = useMemo(() => {
    if (displayWinners.length !== 1) return false;
    const w = displayWinners[0];
    if (w.name === "You") return true;
    return cards.some((c) => c.cardNumber === w.cardNumber);
  }, [cards, displayWinners]);

  const displayedCards = cards.slice(0, 2);

  if (hasLoadedInitial && !round && !hasError) {
    return (
      <main className="flex h-[100dvh] w-full items-center justify-center bg-[#070d16] px-4 text-white">
        <div className="w-full max-w-sm rounded-2xl border border-white/10 bg-[#101722] p-6 text-center">
          <LoaderCircle className="mx-auto mb-3 h-8 w-8 animate-spin text-emerald-400" />
          <p className="text-sm text-slate-300">{t.noActiveGame}</p>
        </div>
      </main>
    );
  }

  if (hasError && !round) {
    return (
      <main className="flex h-[100dvh] w-full items-center justify-center bg-[#070d16] px-4 text-white">
        <div className="w-full max-w-sm rounded-2xl border border-red-500/20 bg-[#101722] p-6 text-center">
          <AlertCircle className="mx-auto mb-3 h-9 w-9 text-red-400" />
          <p className="mb-5 text-sm text-slate-300">{t.error}</p>
          <button type="button" onClick={() => void loadInitialData()} className="rounded-xl bg-emerald-400 px-5 py-3 text-sm font-black text-slate-950">
            {t.retry}
          </button>
        </div>
      </main>
    );
  }

  /* MAIN GAME RENDER */
  return (
    <main className="h-[calc(100dvh-var(--player-nav-height))] min-h-0 w-full overflow-hidden bg-[#070d16] text-white">
      <div className="relative mx-auto flex h-full min-h-0 w-full max-w-[480px] flex-col overflow-hidden bg-[#080f19] shadow-2xl">

        {/* GAME CONTENT */}
        <div className="flex min-h-0 flex-1 flex-col p-1.5">

          {/* TOP STATS */}
          <section className="grid shrink-0 grid-cols-4 gap-1.5">
            <InfoBox label={`#${t.round}`} value={`#${round?.roundNumber ?? "---"}`} />
            <InfoBox label={t.card} value={round?.config ? formatCompact(round.config.cardPrice) : "0.00"} />
            <InfoBox label={t.prize} value={prizeRound ? formatCompact(prizeRound.totalPrizePool) : "0.00"} active />
            <InfoBox label={t.balls} value={`${draws.length}/${TOTAL_BALLS}`} />
          </section>

          {/* DRAW HISTORY */}
          <section className="mt-1.5 shrink-0 rounded-lg border border-emerald-400/20 bg-[#101a27] p-1 shadow-inner">
            <div className="flex gap-1.5 overflow-x-auto py-0.5" style={{ scrollbarWidth: "none" }}>
              {sortedDraws.length === 0 ? (
                <div className="flex h-8 w-full items-center justify-center text-[10px] font-bold text-slate-500">
                  {t.waiting}
                </div>
              ) : (
                sortedDraws.map((draw) => {
                  const isLatest = draw.sequence === latestDraw?.sequence;
                  return (
                    <div
                      key={`${draw.sequence}-${draw.number}`}
                      className={`flex h-8 min-w-[40px] shrink-0 items-center justify-center rounded-full border transition-all ${
                        isLatest
                          ? "border-white bg-emerald-500 text-white shadow-[0_0_12px_rgba(16,185,129,.6)]"
                          : "border-emerald-500/30 bg-[#142031] text-emerald-300"
                      }`}
                    >
                      <span className="text-[10px] font-black">{draw.letter}-{draw.number}</span>
                    </div>
                  );
                })
              )}
            </div>
          </section>

          {/* MAIN AREA */}
          <section className="mt-1.5 flex min-h-0 flex-1 gap-1.5">

            {/* BINGO BOARD */}
            <div className="flex flex-[1.1] flex-col overflow-hidden rounded-lg border border-white/10 bg-[#0e1623] shadow-lg">
              <div className="grid shrink-0 grid-cols-5 border-b border-white/10">
                {LETTERS.map((letter) => (
                  <div key={letter} className={`py-1 text-center text-[10px] font-black text-white ${
                    letter === "B" ? "bg-blue-500" : letter === "I" ? "bg-indigo-500" : letter === "N" ? "bg-purple-500" : letter === "G" ? "bg-emerald-500" : "bg-orange-500"
                  }`}>
                    {letter}
                  </div>
                ))}
              </div>
              <div className="grid min-h-0 flex-1 grid-cols-5">
                {Array.from({ length: 15 }).flatMap((_, rowIndex) =>
                  LETTERS.map((letter) => {
                    const [start] = COLUMN_RANGES[letter];
                    const number = start + rowIndex;
                    const called = drawnNumbers.has(number);
                    const isLatest = latestDraw?.number === number;

                    return (
                      <div key={`${letter}-${number}`} className={`flex items-center justify-center border-b border-r border-white/5 text-[10px] font-bold tabular-nums ${
                        isLatest ? "bg-white text-slate-950 shadow-[inset_0_0_0_2px_#22c55e]" : called ? "bg-emerald-500 text-white" : letter === "B" ? "bg-[#0e1726] text-blue-400" : letter === "I" ? "bg-[#0e1726] text-indigo-400" : letter === "N" ? "bg-[#0e1726] text-purple-400" : letter === "G" ? "bg-[#0e1726] text-emerald-400" : "bg-[#0e1726] text-orange-400"
                      }`}>
                        {number}
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            {/* RIGHT PANEL */}
            <div className="flex flex-[1] flex-col gap-1.5">

              {/* CURRENT DRAW */}
              <div className="relative flex h-[120px] shrink-0 items-center justify-center overflow-hidden rounded-lg border border-emerald-400/30 bg-[#101a28] shadow-md">
                {latestDraw ? (
                  <div className="flex h-[86px] w-[86px] flex-col items-center justify-center rounded-full border-[4px] border-emerald-400 bg-white text-slate-950 shadow-[0_0_25px_rgba(16,185,129,.5)]">
                    <span className="text-[14px] font-black leading-none">{latestDraw.letter}</span>
                    <span className="mt-0.5 text-[32px] font-black leading-none">{latestDraw.number}</span>
                  </div>
                ) : (
                  <span className="text-xs font-bold text-slate-500">{t.waiting}</span>
                )}

                <button
                  onClick={toggleMute}
                  className="absolute right-2 top-2 flex h-7 w-7 items-center justify-center rounded-full bg-black/40 text-white transition hover:bg-black/60"
                  aria-label={muted ? "Unmute" : "Mute"}
                >
                  {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
                </button>
              </div>

              {/* MY TICKET */}
              <div className="flex flex-1 flex-col min-h-0 overflow-hidden rounded-lg border border-white/10 bg-[#101827] shadow-md">
                <div className="flex h-[28px] shrink-0 items-center justify-between border-b border-white/5 bg-white/[0.02] px-2.5">
                  <p className="text-[9px] font-black text-emerald-400">{t.myTicket}</p>
                  <span className="rounded-full bg-emerald-400/10 px-2 py-0.5 text-[8px] font-black text-emerald-400">{cards.length}</span>
                </div>

                <div className="flex min-h-0 flex-1 overflow-hidden p-1.5">
                  {displayedCards.length === 0 ? (
                    <div className="flex h-full w-full flex-col items-center justify-center text-center opacity-60">
                      <Ticket className="mb-2 h-6 w-6 text-slate-500" />
                      <p className="text-[10px] text-slate-400">{t.noCards}</p>
                    </div>
                  ) : (
                    <div className={`grid min-h-0 min-w-0 h-full w-full gap-1.5 ${cards.length === 1 ? "grid-cols-1 grid-rows-1" : "grid-cols-2 grid-rows-1"}`}>
                      {displayedCards.map((card) => (
                        <MiniTicket key={card.id} card={card} drawnNumbers={drawnNumbers} />
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* LIVE PRIZE */}
              <div className="flex h-[80px] shrink-0 items-center justify-center">
                <div className="relative flex h-[68px] w-[68px] shrink-0 flex-col items-center justify-center rounded-full border-[2px] border-cyan-400/60 bg-[#091522] shadow-[0_0_20px_rgba(34,211,238,.25)]">
                  <div className="absolute top-1 flex items-center gap-1">
                    <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-red-500" />
                    <span className="text-[7px] font-black text-slate-400">{t.live}</span>
                  </div>
                  <span className="mt-2.5 text-[7px] font-bold text-slate-500">{t.prize}</span>
                  <span className="text-[14px] font-black text-cyan-300">
                    {prizeRound ? formatCompact(prizeRound.totalPrizePool) : "0"}
                  </span>
                  <span className="text-[6px] font-bold text-slate-500">ETB</span>
                </div>
              </div>

            </div>
          </section>
        </div>

        {/* WINNER POPUP */}
        {roundCompleted && (
          <div className="fixed inset-0 z-[100] overflow-y-auto bg-[#050a12]/95 backdrop-blur-md">
            <div className="flex min-h-screen items-center justify-center px-4 py-8">
              <div className="relative w-full max-w-[380px] overflow-hidden rounded-[28px] border border-emerald-400/30 bg-[#080f18] shadow-[0_0_80px_rgba(16,185,129,.2)]">
                <div className="pointer-events-none absolute left-1/2 top-8 h-52 w-52 -translate-x-1/2 rounded-full bg-white/10 blur-3xl" />
                <div className="relative px-5 pb-6 pt-7 text-center">
                  <p className="text-[9px] font-black text-slate-300">✨ {t.congratulations} ✨</p>
                  <p className="mt-7 text-[11px] font-black tracking-[0.3em] text-white">{t.winner}</p>

                  <div className="mt-3 flex justify-center gap-2">
                    {LETTERS.map((letter) => (
                      <span key={letter} className="text-[37px] font-black leading-none text-white drop-shadow-[0_0_18px_rgba(255,255,255,.9)]">{letter}</span>
                    ))}
                  </div>
                  <div className="mt-1 text-[58px] font-black leading-none text-white drop-shadow-[0_0_20px_rgba(255,255,255,.85)]">!</div>

                  {completionResultsLoading ? (
                    <div className="mt-5 rounded-2xl border border-white/10 bg-white/[0.03] p-6">
                      <LoaderCircle className="mx-auto h-7 w-7 animate-spin text-emerald-400" />
                      <p className="mt-3 text-sm font-bold text-slate-300">{t.loadingResults}</p>
                    </div>
                  ) : displayWinners.length > 0 ? (
                    <>
                      {hasSingleWinner ? (
                        <div className="mt-4">
                          <div className={`mb-2 text-[11px] font-black ${singleWinnerIsMe ? "text-emerald-400" : "text-amber-400"}`}>
                            {singleWinnerIsMe ? `🎉 ${t.youAreWinner}` : `🏆 ${t.otherWinner}`}
                          </div>
                          <div className="mx-auto w-full max-w-[280px] rounded-xl border-2 border-white/20 bg-white p-2 shadow-xl">
                            <div className="mb-1 grid grid-cols-5 gap-1">
                              {LETTERS.map((letter) => (
                                <div key={letter} className={`rounded-t-sm py-1 text-center text-[10px] font-black text-white ${
                                  letter === "B" ? "bg-blue-500" : letter === "I" ? "bg-indigo-500" : letter === "N" ? "bg-purple-500" : letter === "G" ? "bg-emerald-500" : "bg-orange-500"
                                }`}>{letter}</div>
                              ))}
                            </div>
                            <div className="grid grid-cols-5 gap-1">
                              {displayWinners[0].numbers ? (
                                displayWinners[0].numbers.map((row, rowIndex) =>
                                  row.map((number, columnIndex) => {
                                    const free = rowIndex === 2 && columnIndex === 2;
                                    return (
                                      <div key={`${rowIndex}-${columnIndex}`} className={`flex aspect-square items-center justify-center rounded-full text-[11px] font-bold ${
                                        free ? "bg-blue-100 text-lg text-blue-500" : drawnNumbers.has(number) ? "bg-emerald-500 text-white" : "bg-slate-100 text-slate-800"
                                      }`}>
                                        {free ? "★" : number}
                                      </div>
                                    );
                                  })
                                )
                              ) : (
                                <div className="col-span-5 py-8 text-center text-xs text-slate-400">Bingo Card Data Loading...</div>
                              )}
                            </div>
                          </div>
                          <div className="mt-4 text-2xl font-black text-white">{displayWinners[0].name}</div>
                          <div className="mt-1 text-[11px] font-bold text-slate-400">{t.phone}: {maskPhone(displayWinners[0].phone)}</div>
                          <div className="mt-1 text-[11px] font-bold text-cyan-400">{t.cardNumber}: #{displayWinners[0].cardNumber}</div>
                          <div className="mt-4 rounded-2xl border border-amber-400 bg-[#101722] px-5 py-3">
                            <p className="text-[9px] font-black text-slate-400">{t.totalPrize} ({t.prize})</p>
                            <p className="mt-1 text-2xl font-black text-white">{formatETB(displayWinners[0].amount)}</p>
                          </div>
                        </div>
                      ) : (
                        <>
                          <div className={`mt-4 text-xl font-black ${isCurrentPlayerWinner ? "text-emerald-400" : "text-amber-400"}`}>
                            {isCurrentPlayerWinner ? `🎉 ${t.youWon}` : `🏆 ${t.othersWon}`}
                          </div>
                          <div className="mt-3 rounded-2xl border border-amber-400 bg-[#101722] px-5 py-4">
                            <p className="text-[9px] font-black text-slate-400">
                              {isCurrentPlayerWinner ? t.yourPrize : t.totalPrize}
                            </p>
                            <p className="mt-1 text-3xl font-black text-white">
                              {isCurrentPlayerWinner ? formatETB(totalMyWin) : formatETB(totalOtherWin)}
                            </p>
                          </div>
                          <div className="mt-5 rounded-2xl border border-emerald-400 bg-[#08120f] p-3 text-left">
                            <div className="mb-3 text-center text-xs font-black text-emerald-400">✨ {t.prizes} ({displayWinners.length}) ✨</div>
                            <div className="max-h-48 space-y-2 overflow-y-auto pr-1" style={{ scrollbarWidth: "thin" }}>
                              {displayWinners.map((winner, index) => {
                                const isMe = winner.name === "You" || cards.some((c) => c.cardNumber === winner.cardNumber);
                                return (
                                  <div key={`${winner.id}-${index}`} className={`flex items-center justify-between rounded-lg border px-3 py-3 ${isMe ? "border-emerald-400 bg-emerald-500/10" : "border-white/10 bg-[#111923]"}`}>
                                    <div>
                                      <p className="text-[11px] font-black text-white">
                                        👤 {isMe ? `${winner.name} (${t.youWon})` : winner.name}
                                      </p>
                                      <p className="mt-1 text-[9px] text-slate-400">{t.phone}: {maskPhone(winner.phone)} | {t.cardNumber}: #{winner.cardNumber}</p>
                                    </div>
                                    <p className="text-[11px] font-black text-amber-400">{formatETB(winner.amount)}</p>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        </>
                      )}
                    </>
                  ) : (
                    <div className="mt-5 rounded-2xl border border-white/10 bg-white/[0.03] p-5">
                      <p className="text-sm font-bold text-slate-300">{t.noWin}</p>
                    </div>
                  )}

                  <Link href="/home" className="mt-6 flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-400 px-5 py-3.5 text-sm font-black text-slate-950 transition hover:bg-emerald-500">
                    <CheckCircle2 className="h-4 w-4" />{t.back}
                  </Link>
                </div>
              </div>
            </div>
          </div>
        )}

      </div>
    </main>
  );
}

/* =========================================================
   MINI TICKET
========================================================= */
function MiniTicket({ card, drawnNumbers }: { card: PlayerCard; drawnNumbers: Set<number> }) {
  return (
    <div className="flex h-full w-full flex-col overflow-hidden rounded-md border border-white/10 bg-[#0b1320] p-1 shadow-sm">
      <div className="mb-1 flex shrink-0 items-center justify-between border-b border-white/5 pb-1">
        <span className="text-[8px] font-bold text-slate-400">#{card.cardNumber}</span>
      </div>
      <div className="grid flex-1 grid-cols-5 grid-rows-6 gap-[1px]">
        {LETTERS.map((letter) => (
          <div key={letter} className={`flex items-center justify-center text-[7px] font-black text-white rounded-[2px] ${
            letter === "B" ? "bg-blue-500" : letter === "I" ? "bg-indigo-500" : letter === "N" ? "bg-purple-500" : letter === "G" ? "bg-emerald-500" : "bg-orange-500"
          }`}>{letter}</div>
        ))}
        {card.numbers.map((row, rowIndex) =>
          row.map((number, columnIndex) => {
            const free = rowIndex === 2 && columnIndex === 2;
            const called = !free && drawnNumbers.has(number);
            return (
              <div key={`${card.id}-${rowIndex}-${columnIndex}`} className={`flex items-center justify-center text-[8px] font-bold rounded-[2px] ${
                free ? "bg-amber-400 text-slate-950" : called ? "bg-emerald-500 text-white" : "bg-white/[0.04] text-slate-400"
              }`}>
                {free ? "★" : number}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}

/* =========================================================
   INFO BOX
========================================================= */
function InfoBox({ label, value, active = false }: { label: string; value: string; active?: boolean; }) {
  return (
    <div className={`min-w-0 rounded-lg border px-1 py-1.5 text-center shadow-sm ${
      active ? "border-cyan-400/60 bg-[#102238]" : "border-white/10 bg-[#101827]"
    }`}>
      <p className={`truncate text-[8px] font-bold ${active ? "text-cyan-300" : "text-slate-500"}`}>{label}</p>
      <p className={`mt-0.5 truncate text-[12px] font-black ${active ? "text-cyan-300" : "text-white"}`}>{value}</p>
    </div>
  );
}