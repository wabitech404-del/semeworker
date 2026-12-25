"use client";

import Link from "next/link";
import { Home, Construction } from "lucide-react";
import { usePlayerLanguage } from "../hooks/use-player-language";
import { PlayerHeader } from "../components/player/player-header";
import { BottomNavigation } from "../components/player/bottom-navigation";

const translations = {
  en: {
    badge: "404 - Demo Page",
    title: "Not Implemented Yet",
    desc: "This is a demo page. The content you are looking for has not been implemented yet or is currently under construction.",
    backHome: "Return to Home",
  },
  am: {
    badge: "404 - የማሳያ ገጽ",
    title: "ገና አልተሰራም",
    desc: "ይህ የማሳያ (Demo) ገጽ ነው። እርስዎ የሚፈልጉት ገጽ ገና አልተሰራም ወይም በግንባታ ላይ ነው።",
    backHome: "ወደ መነሻ ገጽ ተመለስ",
  },
} as const;

export default function NotFound() {
  const { language } = usePlayerLanguage();
  const t = translations[language];

  return (
    <div className="flex min-h-screen flex-col bg-slate-950 text-white pb-20">
      <PlayerHeader />

      <main className="flex flex-1 flex-col items-center justify-center px-4 text-center">
        {/* Warning/Construction Icon */}
        <div className="flex h-20 w-20 items-center justify-center rounded-full bg-amber-500/10 text-amber-400 mb-6">
          <Construction size={40} />
        </div>
        
        {/* Badge */}
        <span className="mb-3 inline-flex rounded-full bg-slate-800 px-3 py-1 text-xs font-bold text-slate-300">
          {t.badge}
        </span>

        <h1 className="text-2xl font-extrabold text-white mb-2">{t.title}</h1>
        <p className="text-sm text-slate-400 max-w-md mb-8">{t.desc}</p>

        <Link
          href="/home"
          className="flex items-center gap-2 rounded-xl bg-amber-400 px-6 py-3.5 text-sm font-bold text-slate-950 transition hover:bg-amber-300"
        >
          <Home size={18} />
          {t.backHome}
        </Link>
      </main>

      <BottomNavigation />
    </div>
  );
}