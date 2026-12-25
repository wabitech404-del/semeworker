
import type { AdminRole } from "@/generated/prisma/client";

export type AdminNavItem = {
  label: string;
  href: string;
  description: string;
  roles: AdminRole[];
  available: boolean;
};

export type AdminNavGroup = {
  title: string;
  items: AdminNavItem[];
};

const ALL_ROLES: AdminRole[] = [
  "OWNER",
  "FINANCE_ADMIN",
  "GAME_MANAGER",
  "SUPPORT_AGENT",
];

const OWNER_FINANCE: AdminRole[] = ["OWNER", "FINANCE_ADMIN"];
const OWNER_GAME: AdminRole[] = ["OWNER", "GAME_MANAGER"];
const OWNER_ONLY: AdminRole[] = ["OWNER"];

export const adminNavigation: AdminNavGroup[] = [
  {
    title: "Overview",
    items: [
      {
        label: "Dashboard",
        href: "/admin",
        description: "System overview and alerts",
        roles: ALL_ROLES,
        available: true,
      },
    ],
  },
  {
    title: "Players",
    items: [
      {
        label: "Player management",
        href: "/admin/players",
        description: "Player accounts and activity",
        roles: ALL_ROLES,
        available: true,
      },
    ],
  },
  {
    title: "Finance",
    items: [
      {
        label: "Deposits",
        href: "/admin/deposits",
        description: "Review player deposits",
        roles: OWNER_FINANCE,
        available: true,
      },
      {
        label: "Payment accounts",
        href: "/admin/payment-accounts",
        description: "Manage Telebirr and CBE receiving accounts",
        roles: OWNER_ONLY,
        available: true,
      },
      {
        label: "Withdrawals",
        href: "/admin/withdrawals",
        description: "Process withdrawal requests",
        roles: OWNER_FINANCE,
        available: true,
      },
      {
        label: "Wallets & ledger",
        href: "/admin/finance",
        description: "Balances and financial records",
        roles: OWNER_FINANCE,
        available: true,
      },
      {
        label: "Bridge devices",
        href: "/admin/bridge-devices",
        description: "Android SMS bridge devices and connection status",
        roles: OWNER_FINANCE,   // or OWNER_ONLY if you want it more restricted
        available: true,
      },
    ],
  },
  {
    title: "Game management",
    items: [
      {
        label: "Game settings",
        href: "/admin/game-settings",
        description: "Configure card prices, limits, sales and drawing rules",
        roles: OWNER_ONLY,
        available: true,
      },
      {
        label: "Prize configuration",
        href: "/admin/prizes",
        description: "Prize ranks and allocations",
        roles: OWNER_ONLY,
        available: true,
      },
      {
        label: "Rounds",
        href: "/admin/rounds",
        description: "Live rounds and game controls",
        roles: OWNER_GAME,
        available: true,
      },
      {
      label: "System players",
      href: "/admin/system-players",
      description: "Bot accounts that fill rounds when few real players join",
      roles: OWNER_ONLY,
      available: true,
    },
    ],
  },
  {
    title: "Growth",
    items: [
      {
        label: "Promos & referrals",
        href: "/admin/promotions",
        description: "Promotional codes and referrals",
        roles: OWNER_ONLY,
        available: true,
      },
      {
        label: "Leaderboards",
        href: "/admin/leaderboards",
        description: "Rankings and reward payouts",
        roles: OWNER_GAME,
        available: true,
      },
    ],
  },
  {
    title: "Administration",
    items: [
      {
        label: "Admin users",
        href: "/admin/admin-users",
        description: "Admin accounts and permissions",
        roles: OWNER_ONLY,
        available: true,
      },
      {
        label: "Audit logs",
        href: "/admin/audit",
        description: "Security events and administrative activity",
        roles: OWNER_ONLY,
        available: true,
      },
      {
        label: "Reports",
        href: "/admin/reports",
        description: "Financial, player and game performance reports",
        roles: OWNER_ONLY,
        available: true,
      },
      {
        label: "System settings",
        href: "/admin/settings",
        description: "Central application configuration",
        roles: OWNER_ONLY,
        available: true,
      },
    ],
  },
];
