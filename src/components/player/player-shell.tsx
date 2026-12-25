
"use client";

import type { ReactNode } from "react";
import { usePathname } from "next/navigation";
import { PlayerHeader } from "./player-header";
import { BottomNavigation } from "./bottom-navigation";

interface PlayerShellProps {
  children: ReactNode;
}

export function PlayerShell({ children }: PlayerShellProps) {
  const pathname = usePathname();

  const isGamePage = pathname === "/game" || pathname?.startsWith("/game/");
  const isHomePage = pathname === "/home";

  return (
    <div className="player-app flex min-h-dvh flex-col gap-0">
      {!isGamePage && <PlayerHeader />}

      <main
        className={
          isGamePage
            ? "flex-1 min-h-0 pt-0 pb-16"
            : isHomePage
              ? "player-main flex-1 min-h-0 !m-0 !gap-0 !p-0"
              : "player-main flex-1 min-h-0"
        }
      >
        {children}
      </main>

      <BottomNavigation />
    </div>
  );
}
