
"use client";

import Link from "next/link";
import type { ElementType } from "react";
import { usePathname } from "next/navigation";
import {
  Activity,
  ArrowUpRight,
  BarChart3,
  ChevronRight,
  CircleDollarSign,
  ClipboardList,
  Gift,
  LayoutDashboard,
  LockKeyhole,
  Settings,
  ShieldCheck,
  Ticket,
  Trophy,
  Users,
  Wallet,
  X,
} from "lucide-react";
import type { AdminRole } from "@/generated/prisma/client";
import { adminNavigation } from "./admin-navigation";

const icons: Record<string, ElementType> = {
  Dashboard: LayoutDashboard,
  "Player management": Users,
  Deposits: CircleDollarSign,
  Withdrawals: ArrowUpRight,
  "Wallets & ledger": Wallet,
  Rounds: Activity,
  "Prize configuration": Trophy,
  "Promos & referrals": Gift,
  Leaderboards: BarChart3,
  "Admin users": ShieldCheck,
  "Audit & reports": ClipboardList,
  "System settings": Settings,
};

type Props = {
  role: AdminRole;
  mobileOpen: boolean;
  onClose: () => void;
};

export default function AdminSidebar({
  role,
  mobileOpen,
  onClose,
}: Props) {
  const pathname = usePathname();

  return (
    <>
      {mobileOpen && (
        <button
          type="button"
          aria-label="Close navigation"
          onClick={onClose}
          className="fixed inset-0 z-40 bg-black/60 lg:hidden"
        />
      )}

      <aside
        className={[
          "fixed inset-y-0 left-0 z-50 flex w-[270px] flex-col",
          "border-r border-slate-800 bg-slate-950 text-slate-200",
          "transition-transform duration-200 lg:translate-x-0",
          mobileOpen ? "translate-x-0" : "-translate-x-full",
        ].join(" ")}
      >
        <div className="flex h-[76px] items-center justify-between border-b border-slate-800 px-5">
          <Link
            href="/admin"
            onClick={onClose}
            className="flex items-center gap-3"
          >
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-400 text-lg font-black text-slate-950">
              T
            </div>

            <div>
              <p className="text-sm font-extrabold tracking-wide text-white">
                TENKIR BINGO
              </p>
              <p className="mt-0.5 text-[10px] font-semibold uppercase tracking-[0.2em] text-slate-500">
                Administration
              </p>
            </div>
          </Link>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close sidebar"
            className="rounded-lg p-2 text-slate-400 hover:bg-slate-800 lg:hidden"
          >
            <X size={19} />
          </button>
        </div>

        <div className="border-b border-slate-800/80 px-5 py-4">
          <div className="flex items-center gap-2">
            <span className="h-2 w-2 rounded-full bg-emerald-400" />
            <span className="text-xs font-medium text-slate-400">
              Admin workspace
            </span>
          </div>
          <p className="mt-2 text-xs leading-5 text-slate-500">
            Manage players, finances, game operations, and platform settings.
          </p>
        </div>

        <nav className="flex-1 space-y-6 overflow-y-auto px-3 py-5">
          {adminNavigation.map((group) => {
            const visibleItems = group.items.filter((item) =>
              item.roles.includes(role),
            );

            if (visibleItems.length === 0) return null;

            return (
              <div key={group.title}>
                <p className="mb-2 px-3 text-[10px] font-bold uppercase tracking-[0.18em] text-slate-500">
                  {group.title}
                </p>

                <div className="space-y-1">
                  {visibleItems.map((item) => {
                    const Icon = icons[item.label] ?? Ticket;
                    const active =
                      item.href === "/admin"
                        ? pathname === "/admin"
                        : pathname === item.href ||
                          pathname.startsWith(`${item.href}/`);

                    if (!item.available) {
                      return (
                        <div
                          key={item.href}
                          title="This section will be available in a later implementation stage."
                          className="flex cursor-not-allowed items-center gap-3 rounded-xl px-3 py-2.5 text-slate-600"
                        >
                          <Icon size={17} className="shrink-0" />
                          <span className="min-w-0 flex-1 truncate text-[13px] font-medium">
                            {item.label}
                          </span>
                          <LockKeyhole size={13} className="shrink-0" />
                        </div>
                      );
                    }

                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        onClick={onClose}
                        title={item.description}
                        className={[
                          "flex items-center gap-3 rounded-xl px-3 py-2.5",
                          "transition-colors",
                          active
                            ? "bg-amber-400/10 text-amber-300 ring-1 ring-inset ring-amber-400/20"
                            : "text-slate-400 hover:bg-slate-900 hover:text-white",
                        ].join(" ")}
                      >
                        <Icon size={17} className="shrink-0" />
                        <span className="min-w-0 flex-1 truncate text-[13px] font-semibold">
                          {item.label}
                        </span>
                        {active && <ChevronRight size={15} />}
                      </Link>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </nav>

        <div className="border-t border-slate-800 p-4">
          <div className="flex items-center gap-3 rounded-xl bg-slate-900 p-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-slate-800 text-amber-300">
              <ShieldCheck size={18} />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-semibold text-slate-200">
                Protected workspace
              </p>
              <p className="mt-1 text-[10px] text-slate-500">
                Role-based access
              </p>
            </div>
          </div>
        </div>
      </aside>
    </>
  );
}
