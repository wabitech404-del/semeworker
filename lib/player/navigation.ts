import {
  Home,
  Ticket,
  Wallet,
  Trophy,
  UserRound,
} from "lucide-react";

export const PLAYER_NAVIGATION = [
  { 
    key: "home", 
    href: "/home", 
    icon: Home, 
    color: "text-emerald-400", 
    activeColor: "text-emerald-400" 
  },
  { 
    key: "ticket", 
    href: "/ticket", 
    icon: Ticket, 
    color: "text-orange-400", 
    activeColor: "text-orange-400" 
  },
  { 
    key: "wallet", 
    href: "/wallet", 
    icon: Wallet, 
    color: "text-yellow-400", 
    activeColor: "text-yellow-400" 
  },
  { 
    key: "rank", 
    href: "/rank", 
    icon: Trophy, 
    color: "text-amber-500", 
    activeColor: "text-amber-500" 
  },
  { 
    key: "profile", 
    href: "/profile", 
    icon: UserRound, 
    color: "text-slate-400", 
    activeColor: "text-white" 
  },
] as const;

export type PlayerNavItem = (typeof PLAYER_NAVIGATION)[number];
export type PlayerNavKey = PlayerNavItem["key"];

export const PLAYER_NAV_LABELS: Record<
  "en" | "am",
  Record<PlayerNavKey, string>
> = {
  en: {
    home: "Home",
    ticket: "Ticket",
    wallet: "Wallet",
    rank: "Rank",
    profile: "Profile",
  },
  am: {
    home: "መነሻ",
    ticket: "ቲኬት",
    wallet: "ቦርሳ",
    rank: "ደረጃ",
    profile: "መገለጫ",
  },
};