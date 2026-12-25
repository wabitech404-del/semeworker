"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  LoaderCircle,
  Ticket,
  ChevronUp,
  ChevronDown,
} from "lucide-react";
import Link from "next/link";

import { usePlayerLanguage } from "@/hooks/use-player-language";

// --- TYPES ---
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

type ActiveRound = {
  id: string;
  roundNumber: string;
  status: RoundStatus;
  lastConfirmedDraw: number;
  config: {
    maxDrawCount: number;
  };
  draws: Draw[];
};

type PlayerCard = {
  id: string;
  roundId: string;
  roundNumber: string | null;
  status: string;
  cardNumber: number;
  numbers: unknown; // 2D array
};

type PrizeHistory = {
  id: string;
  amount: string;
  roundNumber: string;
  cardNumber: number;
  rankName: string;
};

type PrizeResponse = {
  currentRound: any | null;
  history: PrizeHistory[];
};

type HomeData = {
  success: boolean;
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
  round: {
    estimatedPrizePool: string;
    [key: string]: any;
  } | null;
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

const LETTERS = ["B", "I", "N", "G", "O"];
const COLUMN_RANGES: Record<string, [number, number]> = {
  B: [1, 15], I: [16, 30], N: [31, 45], G: [46, 60], O: [61, 75],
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

const translations = {
  en: {
    brand: "TENKIR BINGO",
    balls: "Balls",
    prize: "PRIZE",
    masterBoard: "Master Board",
    noCardsTitle: "No cards purchased yet",
    noCardsDesc: "Your purchased cards will appear here.",
    currentRound: "Current Round",
    history: "Past Tickets",
    waiting: "Waiting...",
    playWallet: "PLAY WALLET",
    mainWallet: "MAIN WALLET",
    winner: "WINNER",
    congratulations: "CONGRATULATIONS!",
    totalPrize: "TOTAL PRIZE",
    noWin: "No prize was recorded for your cards.",
    prizes: "PRIZES",
    back: "Back to Home",
    noActiveRound: "No active round currently. Showing past tickets.",
  },
  am: {
    brand: "ተንክር ቢንጎ",
    balls: "የወጡ ቁጥሮች",
    prize: "ሽልማት",
    masterBoard: "ሙሉ ካርድ አይን (Master Board)",
    noCardsTitle: "እስካሁን ምንም ካርድ አልገዙም",
    noCardsDesc: "የተገዙ ካርዶችዎ እዚህ ይታያሉ።",
    currentRound: "የአሁኑ ዙር",
    history: "ያለፉ ቲኬቶች",
    waiting: "በመጠባበቅ ላይ...",
    playWallet: "የጨዋታ ቦርሳ",
    mainWallet: "ዋና ቦርሳ",
    winner: "አሸናፊ",
    congratulations: "እንኳን ደስ አለዎት!",
    totalPrize: "ጠቅላላ ሽልማት",
    noWin: "ለካርዶችዎ ሽልማት አልተመዘገበም።",
    prizes: "ሽልማቶች",
    back: "ወደ ዋና ገጽ ተመለስ",
    noActiveRound: "አሁን ንቁ ዙር የለም። ያለፉ ቲኬቶች እየታዩ ነው።",
  },
};

function money(value: string | number) {
  return new Intl.NumberFormat("en-ET", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number(value) || 0);
}

function isBingoGrid(value: unknown): value is number[][] {
  return (
    Array.isArray(value) &&
    value.length === 5 &&
    value.every(
      (row) => Array.isArray(row) && row.length === 5 && row.every((cell) => typeof cell === "number")
    )
  );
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

export default function TicketPage() {
  const { language } = usePlayerLanguage();
  const t = translations[language === "am" ? "am" : "en"];

  // States
  const [round, setRound] = useState<ActiveRound | null>(null);
  const [cards, setCards] = useState<PlayerCard[]>([]);
  const [homeData, setHomeData] = useState<HomeData | null>(null);
  const [prizeData, setPrizeData] = useState<PrizeResponse | null>(null);
  
  const [error, setError] = useState("");
  const [muted, setMuted] = useState(false);
  
  // UI States
  const [showMasterBoard, setShowMasterBoard] = useState(true);
  const [viewMode, setViewMode] = useState<"current" | "history">("current");
  
  // Popup States
  const [roundCompleted, setRoundCompleted] = useState(false);
  const [completionResultsLoading, setCompletionResultsLoading] = useState(false);
  const [roundWinners, setRoundWinners] = useState<RoundWinner[]>([]);
  
  // Refs
  const availableVoicesRef = useRef<SpeechSynthesisVoice[]>([]);
  const lastAnnouncedSequence = useRef<number | null>(null);
  const completionHandledRef = useRef(false);

  // --- VOICE SETUP ---
  useEffect(() => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    const loadVoices = () => {
      availableVoicesRef.current = window.speechSynthesis.getVoices();
    };
    loadVoices();
    window.speechSynthesis.addEventListener("voiceschanged", loadVoices);
    return () => {
      window.speechSynthesis.removeEventListener("voiceschanged", loadVoices);
    };
  }, []);

  useEffect(() => {
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
  }, [language]);

  // --- FETCH DATA (Fast Load) ---
  const loadData = useCallback(async () => {
    try {
      const [roundRes, cardsRes, homeRes, prizeRes] = await Promise.all([
        fetch("/api/game/active-round", { cache: "no-store" }),
        fetch("/api/game/cards?limit=50&page=1", { cache: "no-store" }),
        fetch("/api/player/home", { cache: "no-store" }),
        fetch("/api/player/prizes?page=1&limit=20", { cache: "no-store" }),
      ]);

      const roundData = await roundRes.json();
      const cardsData = await cardsRes.json();
      const homeDataRes = await homeRes.json();
      const prizeDataRes = await prizeRes.json();

      const currentRound = roundData.round as ActiveRound;
      const nextDraws = currentRound?.draws ?? [];

      setRound(currentRound || null);
      setCards(cardsData.cards ?? []);
      setHomeData(homeDataRes);
      setPrizeData(prizeDataRes);
      setError("");

      // Fallback to history if no active round
      if (!currentRound) {
        setViewMode("history");
      }

      // Winner Popup Logic
      if (currentRound?.status === "COMPLETED") {
        if (!completionHandledRef.current) {
          completionHandledRef.current = true;
          setRoundCompleted(true);
          
          if (!muted && typeof window !== "undefined" && "speechSynthesis" in window) {
            window.speechSynthesis.cancel();
            const utt = new SpeechSynthesisUtterance(language === "am" ? "ቢንጎ!" : "Bingo!");
            utt.lang = language === "am" ? "am-ET" : "en-US";
            const voice = language === "am" 
              ? availableVoicesRef.current.find(v => v.lang.toLowerCase().startsWith("am"))
              : availableVoicesRef.current.find(v => v.lang.toLowerCase().startsWith("en"));
            if (voice) utt.voice = voice;
            window.speechSynthesis.speak(utt);
          }
        }
      } else {
        completionHandledRef.current = false;
        setRoundCompleted(false);
      }

      // --- VOICE ANNOUNCEMENT FOR NEW DRAWS ---
      const latestSeq = nextDraws.reduce((max, draw) => Math.max(max, draw.sequence), 0);
      
      if (lastAnnouncedSequence.current === null && nextDraws.length > 0) {
        // Initialize on first load so it doesn't read old numbers
        lastAnnouncedSequence.current = latestSeq;
      } else if (
        latestSeq > 0 &&
        lastAnnouncedSequence.current !== null &&
        latestSeq > lastAnnouncedSequence.current
      ) {
        const newDraws = nextDraws
          .filter(d => d.sequence > lastAnnouncedSequence.current!)
          .sort((a, b) => a.sequence - b.sequence);

        if (!muted && typeof window !== "undefined" && "speechSynthesis" in window) {
          window.speechSynthesis.cancel();
          
          const preferredVoice = language === "am"
            ? availableVoicesRef.current.find(v => v.lang.toLowerCase().startsWith("am"))
            : availableVoicesRef.current.find(v => v.lang.toLowerCase().startsWith("en"));

          for (const draw of newDraws) {
            const spokenLetter = language === "am"
              ? ({ B: "ቢ", I: "አይ", N: "ኤን", G: "ጂ", O: "ኦ" }[draw.letter] ?? draw.letter)
              : draw.letter;
            const spokenNumber = language === "am" ? AMHARIC_NUMBERS[draw.number] ?? draw.number : draw.number;

            const utterance = new SpeechSynthesisUtterance(`${spokenLetter} ${spokenNumber}`);
            utterance.lang = language === "am" ? "am-ET" : "en-US";
            if (preferredVoice) utterance.voice = preferredVoice;
            utterance.rate = language === "am" ? 0.85 : 0.95;
            
            window.speechSynthesis.speak(utterance);
          }
        }
        lastAnnouncedSequence.current = latestSeq;
      }

    } catch (err: any) {
      setError("Failed to sync live game data. Retrying...");
    }
  }, [language, muted]);

  // Poll every 3 seconds without allowing overlapping requests.
  useEffect(() => {
    let isLoading = false;

    const syncData = async () => {
      if (isLoading || document.visibilityState !== "visible") return;

      isLoading = true;
      try {
        await loadData();
      } finally {
        isLoading = false;
      }
    };

    void syncData();
    const intervalId = window.setInterval(() => {
      void syncData();
    }, 3000);

    return () => window.clearInterval(intervalId);
  }, [loadData]);

  // --- DERIVED STATE ---
  const drawnNumbers = useMemo(() => new Set(round?.draws.map((d) => d.number) ?? []), [round?.draws]);
  const latestDraws = useMemo(() => (round?.draws ?? []).slice(-10).reverse(), [round?.draws]);
  
  const currentRoundCards = useMemo(() => cards.filter((c) => c.roundId === round?.id), [cards, round?.id]);
  const historyCards = useMemo(() => cards.filter((c) => c.roundId !== round?.id), [cards, round?.id]);
  const cardsToDisplay = viewMode === "current" && round ? currentRoundCards : historyCards;

  const dynamicPrize = homeData?.round?.estimatedPrizePool ?? "0";

  const displayName = homeData
    ? [homeData.player.firstName, homeData.player.lastName].filter(Boolean).join(" ") || homeData.player.telegramUsername || "Player"
    : "Player";
  const displayPhone = homeData?.player.phoneNumber || (homeData?.player.telegramUsername ? `@${homeData.player.telegramUsername}` : "");

  // Winner Data
  const myRoundWins = prizeData?.history.filter((item) => item.roundNumber === round?.roundNumber) ?? [];
  const totalMyWin = myRoundWins.reduce((sum, item) => sum + Number(item.amount), 0);
  
  const displayWinners: RoundWinner[] = roundWinners.length > 0 ? roundWinners : myRoundWins.map(w => ({
    id: w.id,
    name: displayName,
    phone: displayPhone,
    cardNumber: w.cardNumber,
    amount: w.amount,
    rankName: w.rankName,
    numbers: cards.find(c => c.cardNumber === w.cardNumber)?.numbers as number[][]
  }));

  const hasSingleWinner = displayWinners.length === 1;

return (
  <div className="w-full min-w-0 min-h-0 bg-[#070d16] text-white pb-0">
    <div className="relative w-full min-w-0 max-w-none bg-[#080f19]">
        
       

        <div className="space-y-3">
          {error && (
            <div className="rounded-xl bg-red-500/10 p-3 text-xs text-red-200 flex gap-2">
              <AlertCircle className="h-4 w-4 shrink-0" /> {error}
            </div>
          )}

          {/* IF NO ACTIVE ROUND, SHOW INFO BANNER INSTEAD OF DEAD SCREEN */}
          {!round && (
            <div className="rounded-xl bg-blue-500/10 p-3 text-xs text-blue-200 flex gap-2">
              <AlertCircle className="h-4 w-4 shrink-0" /> {t.noActiveRound}
            </div>
          )}

          {round && (
            <>
              {/* ROUND INFO & DYNAMIC PRIZE */}
              <div className="flex items-center justify-between">
                <div>
                  <h1 className="text-xl font-black text-emerald-400">{t.brand}</h1>
                  <p className="text-xs font-bold text-slate-400">
                    {t.balls}: {round.lastConfirmedDraw}/{round.config.maxDrawCount}
                  </p>
                </div>
                <div className="rounded-lg bg-blue-500/10 px-4 py-2 text-right">
                  <p className="text-[9px] font-bold text-blue-300">{t.prize}:</p>
                  <p className="text-sm font-black text-white">{money(dynamicPrize)} ETB</p>
                </div>
              </div>

              {/* LIVE DRAW TICKER */}
              <div className="rounded-xl bg-[#0c1522] p-2 flex gap-2 overflow-x-auto" style={{ scrollbarWidth: "none" }}>
                {latestDraws.length === 0 ? (
                  <div className="flex h-12 w-full items-center justify-center text-xs font-bold text-slate-500">
                    {t.waiting}
                  </div>
                ) : (
                  latestDraws.map((draw, idx) => (
                    <div 
                      key={draw.sequence} 
                      className={`flex h-12 min-w-[50px] shrink-0 items-center justify-center rounded-full  font-black text-xs ${
                        idx === 0 
                          ? " bg-emerald-500 text-white shadow-[0_0_15px_rgba(16,185,129,.5)]" 
                          : " bg-[#101a27] text-emerald-400"
                      }`}
                    >
                      {draw.letter}-{draw.number}
                    </div>
                  ))
                )}
              </div>

              {/* MASTER BOARD TOGGLE */}
              <button
                onClick={() => setShowMasterBoard(!showMasterBoard)}
                className="flex w-full items-center justify-between rounded-xl bg-[#0e1a26] px-4 py-3 text-sm font-bold text-emerald-400"
              >
                <div className="flex items-center gap-2">
                  {showMasterBoard ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  {t.masterBoard}
                </div>
                {showMasterBoard ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
              </button>

              {/* MASTER BOARD GRID */}
              {showMasterBoard && (
                <div className="overflow-hidden rounded-xl bg-[#0e1623]">
                  <div className="grid grid-cols-5">
                    {LETTERS.map((letter) => (
                      <div key={letter} className={`py-2 text-center text-xs font-black text-white ${
                        letter === "B" ? "bg-blue-500" : letter === "I" ? "bg-indigo-500" : letter === "N" ? "bg-purple-500" : letter === "G" ? "bg-emerald-500" : "bg-orange-500"
                      }`}>
                        {letter}
                      </div>
                    ))}
                  </div>
                  <div className="grid grid-cols-5">
                    {Array.from({ length: 15 }).flatMap((_, rowIndex) => {
                      return LETTERS.map((letter) => {
                        const [start] = COLUMN_RANGES[letter];
                        const number = start + rowIndex;
                        const isCalled = drawnNumbers.has(number);
                        return (
                          <div
                            key={`${letter}-${number}`}
                            className={`flex h-8 items-center justify-center    text-[11px] font-bold tabular-nums ${
                              isCalled 
                                ? "bg-emerald-500 text-white" 
                                : letter === "B" ? "bg-[#0e1726] text-blue-400"
                                : letter === "I" ? "bg-[#0e1726] text-indigo-400"
                                : letter === "N" ? "bg-[#0e1726] text-purple-400"
                                : letter === "G" ? "bg-[#0e1726] text-emerald-400"
                                : "bg-[#0e1726] text-orange-400"
                            }`}
                          >
                            {number}
                          </div>
                        );
                      });
                    })}
                  </div>
                </div>
              )}
            </>
          )}

          {/* TABS: Current vs History (Show if round exists) */}
          {round && (
            <div className="flex gap-2 mt-4">
              <button
                onClick={() => setViewMode("current")}
                className={`flex-1 rounded-lg py-2 text-xs font-bold transition ${
                  viewMode === "current" ? "bg-emerald-500/20 text-emerald-400  " : "bg-white/5 text-slate-400"
                }`}
              >
                {t.currentRound}
              </button>
              <button
                onClick={() => setViewMode("history")}
                className={`flex-1 rounded-lg py-2 text-xs font-bold transition ${
                  viewMode === "history" ? "bg-emerald-500/20 text-emerald-400  " : "bg-white/5 text-slate-400"
                }`}
              >
                {t.history}
              </button>
            </div>
          )}

          {/* CARDS DISPLAY */}
          <div className="mt-2">
            {cardsToDisplay.length === 0 ? (
              <div className="rounded-xl bg-[#121622] p-6 text-center">
                <Ticket className="mx-auto h-6 w-6 text-slate-500 mb-2" />
                <p className="text-sm font-bold text-white">{t.noCardsTitle}</p>
                <p className="text-xs text-slate-400 mt-1">{t.noCardsDesc}</p>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                {cardsToDisplay.map((card) => {
                  const grid = isBingoGrid(card.numbers) ? card.numbers : null;
                  return (
                    <div key={card.id} className="rounded-lg bg-[#0e1623] p-2">
                      <div className="flex items-center justify-between mb-1.5">
                        <span className="text-[9px] font-bold text-slate-400">Round #{card.roundNumber}</span>
                        <span className="text-[9px] font-black text-emerald-400">#{card.cardNumber}</span>
                      </div>
                      
                      {grid ? (
                        <div className="grid grid-cols-5 gap-[1px]">
                           {LETTERS.map((l) => (
                             <div key={l} className="text-center text-[7px] font-black text-white">{l}</div>
                           ))}
                           {grid.map((row, rI) => row.map((num, cI) => {
                             const isFree = rI === 2 && cI === 2;
                             const isDrawn = drawnNumbers.has(num);
                             return (
                               <div 
                                 key={`${rI}-${cI}`} 
                                 className={`flex aspect-square items-center justify-center rounded-sm text-[8px] font-bold ${
                                   isFree ? "bg-amber-400 text-slate-950" 
                                   : isDrawn ? "bg-emerald-500 text-white" 
                                   : "bg-white/5 text-slate-400"
                                 }`}
                               >
                                 {isFree ? "★" : num}
                               </div>
                             );
                           }))}
                        </div>
                      ) : (
                        <div className="text-[10px] text-red-400 text-center py-4">Invalid Data</div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* ================================================== */}
        {/* WINNER POPUP                                       */}
        {/* ================================================== */}
        {roundCompleted && (
          <div className="fixed inset-0 z-[100] overflow-y-auto bg-[#050a12]/95 backdrop-blur-md">
            <div className="flex min-h-screen items-center justify-center px-4 py-8">
              <div className="relative w-full max-w-[380px] overflow-hidden rounded-[28px] bg-[#080f18] shadow-[0_0_80px_rgba(16,185,129,.2)]">
                <div className="pointer-events-none absolute left-1/2 top-8 h-52 w-52 -translate-x-1/2 rounded-full bg-white/10 blur-3xl" />

                <div className="relative px-5 pb-6 pt-7 text-center">
                  <p className="text-[9px] font-black text-slate-300">✨ {t.congratulations} ✨</p>
                  <p className="mt-7 text-[11px] font-black tracking-[0.3em] text-white">{t.winner}</p>
                  
                  <div className="mt-3 flex justify-center gap-2">
                    {LETTERS.map((l) => (
                      <span key={l} className="text-[37px] font-black leading-none text-white drop-shadow-[0_0_18px_rgba(255,255,255,.9)]">{l}</span>
                    ))}
                  </div>
                  <div className="mt-1 text-[58px] font-black leading-none text-white drop-shadow-[0_0_20px_rgba(255,255,255,.85)]">!</div>

                  {completionResultsLoading ? (
                    <div className="mt-5 rounded-2xl bg-white/[0.03] p-6">
                      <LoaderCircle className="mx-auto h-7 w-7 animate-spin text-emerald-400" />
                      <p className="mt-3 text-sm font-bold text-slate-300">Loading final results...</p>
                    </div>
                  ) : displayWinners.length > 0 ? (
                    <>
                      {hasSingleWinner ? (
                        <div className="mt-4">
                          <div className="mx-auto w-full max-w-[280px] rounded-xl bg-white p-2 shadow-xl">
                            <div className="grid grid-cols-5 gap-1 mb-1">
                               {LETTERS.map((l) => (
                                 <div key={l} className={`py-1 text-center text-[10px] font-black text-white rounded-t-sm ${l === "B" ? "bg-blue-500" : l === "I" ? "bg-indigo-500" : l === "N" ? "bg-purple-500" : l === "G" ? "bg-emerald-500" : "bg-orange-500"}`}>{l}</div>
                               ))}
                            </div>
                            <div className="grid grid-cols-5 gap-1">
                              {displayWinners[0].numbers ? (
                                displayWinners[0].numbers.map((row, rI) => 
                                  row.map((num, cI) => (
                                    <div key={`${rI}-${cI}`} className={`flex aspect-square items-center justify-center rounded-full text-[11px] font-bold ${rI === 2 && cI === 2 ? "bg-blue-100 text-blue-500 text-lg" : drawnNumbers.has(num) ? "bg-emerald-500 text-white" : "bg-slate-100 text-slate-800"}`}>
                                      {rI === 2 && cI === 2 ? "★" : num}
                                    </div>
                                  ))
                                )
                              ) : (
                                <div className="col-span-5 py-8 text-slate-400 text-xs text-center">Card Data Missing</div>
                              )}
                            </div>
                          </div>

                          <div className="mt-4 text-2xl font-black text-white">{displayWinners[0].name}</div>
                          <div className="mt-1 text-[11px] font-bold text-slate-400">Phone: {maskPhone(displayWinners[0].phone)}</div>
                          <div className="mt-1 text-[11px] font-bold text-cyan-400">Card: #{displayWinners[0].cardNumber}</div>
                          
                          <div className="mt-4 rounded-2xl bg-[#101722] px-5 py-3">
                            <p className="text-[9px] font-black text-slate-400">{t.totalPrize}</p>
                            <p className="mt-1 text-2xl font-black text-white">{money(displayWinners[0].amount)} ETB</p>
                          </div>
                        </div>
                      ) : (
                        <>
                          <div className="mt-4 text-xl font-black text-amber-400">{t.congratulations}</div>
                          <div className="mt-3 rounded-2xl bg-[#101722] px-5 py-4">
                            <p className="text-[9px] font-black text-slate-400">{t.totalPrize}</p>
                            <p className="mt-1 text-3xl font-black text-white">
                              {money(totalMyWin)} ETB
                            </p>
                          </div>

                          <div className="mt-5 rounded-2xl bg-[#08120f] p-3 text-left">
                            <div className="mb-3 text-center text-xs font-black text-emerald-400">
                              ✨ {t.prizes} ({displayWinners.length}) ✨
                            </div>
                            <div className="max-h-48 space-y-2 overflow-y-auto pr-1" style={{ scrollbarWidth: "thin" }}>
                              {displayWinners.map((win, idx) => (
                                <div key={idx} className="flex items-center justify-between rounded-lg bg-[#111923] px-3 py-3">
                                  <div>
                                    <p className="text-[11px] font-black text-white">👤 {win.name}</p>
                                    <p className="mt-1 text-[9px] text-slate-400">
                                      Phone: {maskPhone(win.phone)} | Card: #{win.cardNumber}
                                    </p>
                                  </div>
                                  <p className="text-[11px] font-black text-amber-400">{money(win.amount)} ETB</p>
                                </div>
                              ))}
                            </div>
                          </div>
                        </>
                      )}
                    </>
                  ) : (
                    <div className="mt-5 rounded-2xl bg-white/[0.03] p-5">
                      <p className="text-sm font-bold text-slate-300">{t.noWin}</p>
                    </div>
                  )}

                  <Link href="/home" className="mt-6 flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-400 px-5 py-3.5 text-sm font-black text-slate-950">
                    <CheckCircle2 className="h-4 w-4" /> {t.back}
                  </Link>
                </div>
              </div>
            </div>
          </div>
        )}

      </div>
    </div>
  );
}