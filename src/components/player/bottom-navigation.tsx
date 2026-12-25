"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import {
  PLAYER_NAVIGATION,
  PLAYER_NAV_LABELS,
} from "../../lib/player/navigation";
import { usePlayerLanguage } from "../../hooks/use-player-language";

export function BottomNavigation() {
  const pathname = usePathname();
  const { language } = usePlayerLanguage();
  const labels = PLAYER_NAV_LABELS[language];

  return (
    <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-slate-800 bg-slate-950/95 pb-safe backdrop-blur">
      <div className="mx-auto grid max-w-lg grid-cols-5">
        {PLAYER_NAVIGATION.map((item) => {
          const Icon = item.icon;
          const active = pathname === item.href || pathname?.startsWith(`${item.href}/`);

          return (
            <Link
              key={item.key}
              href={item.href}
              className={`flex flex-col items-center gap-1.5 py-3 text-[11px] font-semibold transition-all ${
                active ? item.activeColor : "text-slate-500 hover:text-slate-300"
              }`}
            >
              {/* Icon - gets brand color, scales up slightly when active */}
              <div 
                className={`${item.color} transition-transform ${
                  active ? "scale-110 drop-shadow-md" : "opacity-75"
                }`}
              >
                <Icon size={22} strokeWidth={active ? 2.5 : 2} />
              </div>

              {/* Label */}
              <span className="truncate">{labels[item.key]}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}