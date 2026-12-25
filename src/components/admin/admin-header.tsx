
"use client";

import { Bell, Menu, LogOut, ChevronDown, ShieldCheck } from "lucide-react";
import { useState } from "react";
import type { AdminRole } from "@/generated/prisma/client";

type Props = {
  email: string;
  role: AdminRole;
  onMenuClick: () => void;
};

const roleLabels: Record<AdminRole, string> = {
  OWNER: "Owner",
  FINANCE_ADMIN: "Finance Admin",
  GAME_MANAGER: "Game Manager",
  SUPPORT_AGENT: "Support Agent",
};

export default function AdminHeader({
  email,
  role,
  onMenuClick,
}: Props) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [error, setError] = useState("");

  async function handleLogout() {
    setLoggingOut(true);
    setError("");

    try {
      const response = await fetch("/api/auth/admin/logout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
      });

      if (!response.ok) {
        throw new Error("Could not sign out. Please try again.");
      }

      window.location.assign("/admin/login");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Sign out failed.",
      );
      setLoggingOut(false);
    }
  }

  return (
    <header className="sticky top-0 z-30 flex h-[76px] items-center justify-between border-b border-slate-800 bg-slate-950/95 px-4 backdrop-blur md:px-7">
      <div className="flex min-w-0 items-center gap-3">
        <button
          type="button"
          onClick={onMenuClick}
          aria-label="Open navigation"
          className="rounded-lg p-2 text-slate-300 hover:bg-slate-800 lg:hidden"
        >
          <Menu size={21} />
        </button>

        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-white">
            Administration
          </p>
          <p className="mt-1 hidden text-xs text-slate-500 sm:block">
            TENKIR BINGO management workspace
          </p>
        </div>
      </div>

      <div className="flex items-center gap-2 sm:gap-4">
        <div className="hidden items-center gap-2 rounded-full border border-emerald-500/20 bg-emerald-500/10 px-3 py-1.5 sm:flex">
          <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
          <span className="text-[11px] font-semibold text-emerald-300">
            Secure session
          </span>
        </div>

        <button
          type="button"
          aria-label="Notifications"
          title="Notifications will be available in Stage 9.2"
          disabled
          className="relative rounded-xl p-2.5 text-slate-500"
        >
          <Bell size={19} />
        </button>

        <div className="relative">
          <button
            type="button"
            onClick={() => setMenuOpen((open) => !open)}
            aria-expanded={menuOpen}
            className="flex max-w-[220px] items-center gap-2 rounded-xl border border-slate-800 bg-slate-900 p-2 text-left hover:border-slate-700"
          >
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-amber-400/10 text-amber-300">
              <ShieldCheck size={18} />
            </div>

            <div className="hidden min-w-0 sm:block">
              <p className="max-w-[125px] truncate text-xs font-semibold text-white">
                {email}
              </p>
              <p className="mt-1 text-[10px] text-slate-400">
                {roleLabels[role]}
              </p>
            </div>

            <ChevronDown size={15} className="hidden text-slate-500 sm:block" />
          </button>

          {menuOpen && (
            <>
              <button
                type="button"
                aria-label="Close account menu"
                onClick={() => setMenuOpen(false)}
                className="fixed inset-0 z-40 cursor-default"
              />

              <div className="absolute right-0 top-full z-50 mt-2 w-64 rounded-xl border border-slate-800 bg-slate-900 p-3 shadow-2xl">
                <p className="truncate px-2 text-xs font-semibold text-white">
                  {email}
                </p>
                <p className="px-2 pb-3 pt-1 text-[11px] text-slate-500">
                  {roleLabels[role]}
                </p>

                <div className="border-t border-slate-800 pt-2">
                  <button
                    type="button"
                    disabled={loggingOut}
                    onClick={handleLogout}
                    className="flex w-full items-center gap-2 rounded-lg px-2 py-2.5 text-left text-xs font-semibold text-red-300 hover:bg-red-500/10 disabled:opacity-50"
                  >
                    <LogOut size={15} />
                    {loggingOut ? "Signing out..." : "Sign out"}
                  </button>

                  {error && (
                    <p role="alert" className="px-2 pt-2 text-xs text-red-300">
                      {error}
                    </p>
                  )}
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
