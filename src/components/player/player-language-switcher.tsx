"use client";

import { usePlayerLanguage } from "@/hooks/use-player-language";

export function PlayerLanguageSwitcher() {
  const { language, setLanguage } = usePlayerLanguage();

  return (
    <div className="flex shrink-0 items-center gap-1 rounded-full border border-slate-700 bg-slate-900 p-1">
      <button
        type="button"
        onClick={() => setLanguage("am")}
        aria-label="Change language to Amharic"
        className={`rounded-full px-3 py-1.5 text-xs font-bold ${
          language === "am"
            ? "bg-amber-400 text-slate-950"
            : "text-slate-400"
        }`}
      >
        አማ
      </button>
      <button
        type="button"
        onClick={() => setLanguage("en")}
        aria-label="Change language to English"
        className={`rounded-full px-3 py-1.5 text-xs font-bold ${
          language === "en"
            ? "bg-amber-400 text-slate-950"
            : "text-slate-400"
        }`}
      >
        EN
      </button>
    </div>
  );
}