"use client";

import Link from "next/link";
import { Home, RefreshCw, AlertTriangle } from "lucide-react";
import { usePlayerLanguage } from "../hooks/use-player-language";
import { PlayerHeader } from "../components/player/player-header";
import { BottomNavigation } from "../components/player/bottom-navigation";

const translations = {
  en: {
    title: "Something went wrong",
    desc: "We encountered an unexpected error. Please try again.",
    tryAgain: "Try Again",
    backHome: "Return to Home",
  },
  am: {
    title: "የሆነ ችግር ተከስቷል",
    desc: "ያልተጠበቀ ስህተት አጋጥሞናል። እባክዎ እንደገና ይሞክሩ።",
    tryAgain: "እንደገና ይሞክሩ",
    backHome: "ወደ መነሻ ገጽ ተመለስ",
  },
} as const;

export default function ErrorBoundary({

  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const { language } = usePlayerLanguage();
  const t = translations[language];

  return (
    <div className="flex min-h-screen flex-col bg-slate-950 text-white pb-20">
      <PlayerHeader />

      <main className="flex flex-1 flex-col items-center justify-center px-4 text-center">
        <div className="flex h-20 w-20 items-center justify-center rounded-full bg-rose-500/10 text-rose-400 mb-6">
          <AlertTriangle size={40} />
        </div>
        
        <h2 className="text-xl font-bold text-slate-200 mb-2">{t.title}</h2>
        <p className="text-sm text-slate-400 max-w-sm mb-8">{t.desc}</p>

        <div className="flex flex-col gap-3 w-full max-w-xs">
          <button
            onClick={() => reset()}
            className="flex items-center justify-center gap-2 rounded-xl bg-slate-800 px-6 py-3.5 text-sm font-bold text-white transition hover:bg-slate-700"
          >
            <RefreshCw size={18} />
            {t.tryAgain}
          </button>
          
          <Link
            href="/home"
            className="flex items-center justify-center gap-2 rounded-xl bg-amber-400 px-6 py-3.5 text-sm font-bold text-slate-950 transition hover:bg-amber-300"
          >
            <Home size={18} />
            {t.backHome}
          </Link>
        </div>
      </main>

      <BottomNavigation />
    </div>
  );
}