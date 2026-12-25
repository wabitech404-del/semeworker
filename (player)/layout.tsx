import type { ReactNode } from "react";
import { PlayerShell } from "@/components/player/player-shell";
import { PlayerSessionGuard } from "@/components/player/player-session-guard";

export default function PlayerLayout({
  children,
}: {
  children: ReactNode;
}) {
  return (
    <PlayerSessionGuard>
      <PlayerShell>{children}</PlayerShell>
    </PlayerSessionGuard>
  );
}