
"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import {
  Search,
  RefreshCw,
  Users,
  ChevronLeft,
  ChevronRight,
  Eye,
} from "lucide-react";

type PlayerStatus = "ACTIVE" | "RESTRICTED" | "SUSPENDED" | "CLOSED";

interface PlayerWallet {
  type: "PLAY" | "MAIN";
  balance: string;
  reservedAmount: string;
  status: string;
}

interface Player {
  id: string;
  firstName: string | null;
  lastName: string | null;
  telegramUsername: string | null;
  preferredLanguage: string;
  status: PlayerStatus;
  createdAt: string;
  wallets: PlayerWallet[];
  counts: {
    cards: number;
    deposits: number;
    withdrawals: number;
  };
}

interface DirectoryResponse {
  players: Player[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

const STATUS_OPTIONS = [
  "ALL",
  "ACTIVE",
  "RESTRICTED",
  "SUSPENDED",
  "CLOSED",
] as const;

function formatMoney(value: string | undefined) {
  return `${Number(value ?? 0).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })} ETB`;
}

function statusStyle(status: PlayerStatus) {
  switch (status) {
    case "ACTIVE":
      return "bg-emerald-500/10 text-emerald-400 border-emerald-500/20";
    case "RESTRICTED":
      return "bg-amber-500/10 text-amber-400 border-amber-500/20";
    case "SUSPENDED":
      return "bg-orange-500/10 text-orange-400 border-orange-500/20";
    case "CLOSED":
      return "bg-red-500/10 text-red-400 border-red-500/20";
    default:
      return "bg-slate-500/10 text-slate-400 border-slate-500/20";
  }
}

export default function AdminPlayersPage() {
  const [data, setData] = useState<DirectoryResponse | null>(null);
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<(typeof STATUS_OPTIONS)[number]>("ALL");
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadPlayers = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const params = new URLSearchParams({
        page: String(page),
        limit: "20",
        status,
      });

      if (search) {
        params.set("search", search);
      }

      const response = await fetch(
        `/api/admin/players?${params.toString()}`,
        { cache: "no-store" },
      );

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error ?? "Unable to load players.");
      }

      setData(result as DirectoryResponse);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to load players.",
      );
    } finally {
      setLoading(false);
    }
  }, [page, search, status]);

useEffect(() => {
  let cancelled = false;

  async function fetchDirectory() {
    try {
      const params = new URLSearchParams({
        page: String(page),
        limit: "20",
        status,
      });

      if (search) {
        params.set("search", search);
      }

      const response = await fetch(
        `/api/admin/players?${params.toString()}`,
        { cache: "no-store" },
      );

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error ?? "Unable to load players.");
      }

      if (!cancelled) {
        setData(result as DirectoryResponse);
        setError("");
      }
    } catch (err) {
      if (!cancelled) {
        setError(
          err instanceof Error
            ? err.message
            : "Unable to load players.",
        );
      }
    } finally {
      if (!cancelled) {
        setLoading(false);
      }
    }
  }

  void fetchDirectory();

  return () => {
    cancelled = true;
  };
}, [page, search, status]);

  function submitSearch(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setPage(1);
    setSearch(searchInput.trim());
  }

  function changeStatus(value: (typeof STATUS_OPTIONS)[number]) {
  setLoading(true);
  setStatus(value);
  setPage(1);
  }

  const players = data?.players ?? [];
  const pagination = data?.pagination;

  const activeCount = players.filter(
    (player) => player.status === "ACTIVE",
  ).length;

  const restrictedCount = players.filter(
    (player) => player.status === "RESTRICTED",
  ).length;

  const blockedCount = players.filter(
    (player) =>
      player.status === "SUSPENDED" || player.status === "CLOSED",
  ).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2 text-sm text-slate-400">
            <Users size={16} />
            <span>Player management</span>
          </div>
          <h1 className="mt-2 text-2xl font-bold text-white">
            Player Directory
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Search player accounts and review their account status.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadPlayers()}
          disabled={loading}
          className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-700 bg-slate-900 px-4 py-2.5 text-sm font-medium text-slate-200 transition hover:bg-slate-800 disabled:opacity-50"
        >
          <RefreshCw size={16} className={loading ? "animate-spin" : ""} />
          Refresh
        </button>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-2xl border border-slate-800 bg-slate-900 p-4">
          <p className="text-sm text-slate-400">Total players</p>
          <p className="mt-2 text-2xl font-bold text-white tabular-nums">
            {pagination?.total ?? "—"}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-800 bg-slate-900 p-4">
          <p className="text-sm text-slate-400">Active on this page</p>
          <p className="mt-2 text-2xl font-bold text-emerald-400 tabular-nums">
            {activeCount}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-800 bg-slate-900 p-4">
          <p className="text-sm text-slate-400">Restricted on this page</p>
          <p className="mt-2 text-2xl font-bold text-amber-400 tabular-nums">
            {restrictedCount}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-800 bg-slate-900 p-4">
          <p className="text-sm text-slate-400">Suspended / closed on this page</p>
          <p className="mt-2 text-2xl font-bold text-red-400 tabular-nums">
            {blockedCount}
          </p>
        </div>
      </div>

      <div className="rounded-2xl border border-slate-800 bg-slate-900 p-4">
        <div className="flex flex-col gap-3 lg:flex-row">
          <form onSubmit={submitSearch} className="flex flex-1 gap-2">
            <div className="relative flex-1">
              <Search
                size={17}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500"
              />
              <input
                value={searchInput}
                onChange={(event) => setSearchInput(event.target.value)}
                placeholder="Search name or Telegram username..."
                className="w-full rounded-xl border border-slate-700 bg-slate-950 py-2.5 pl-10 pr-3 text-sm text-white outline-none placeholder:text-slate-500 focus:border-indigo-500"
              />
            </div>
            <button
              type="submit"
              className="rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-500"
            >
              Search
            </button>
          </form>

          <select
            value={status}
            onChange={(event) =>
              changeStatus(
                event.target.value as (typeof STATUS_OPTIONS)[number],
              )
            }
            className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-white outline-none focus:border-indigo-500"
          >
            {STATUS_OPTIONS.map((option) => (
              <option key={option} value={option}>
                {option === "ALL" ? "All statuses" : option}
              </option>
            ))}
          </select>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-red-500/20 bg-red-500/10 p-4 text-sm text-red-300">
          {error}
        </div>
      )}

      <div className="overflow-hidden rounded-2xl border border-slate-800 bg-slate-900">
        <div className="flex items-center justify-between border-b border-slate-800 px-4 py-4">
          <h2 className="font-semibold text-white">Players</h2>
          <span className="text-xs text-slate-500">
            {pagination
              ? `${pagination.total} total records`
              : "Loading records"}
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[900px] text-left text-sm">
            <thead className="bg-slate-950/70 text-xs uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-4 py-3 font-medium">Player</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium">Play wallet</th>
                <th className="px-4 py-3 font-medium">Main wallet</th>
                <th className="px-4 py-3 font-medium">Cards</th>
                <th className="px-4 py-3 font-medium">Joined</th>
                <th className="px-4 py-3 text-right font-medium">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800">
              {loading ? (
                <tr>
                  <td colSpan={7} className="px-4 py-12 text-center text-slate-400">
                    Loading players...
                  </td>
                </tr>
              ) : players.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-12 text-center text-slate-400">
                    No players found.
                  </td>
                </tr>
              ) : (
                players.map((player) => {
                  const playWallet = player.wallets.find(
                    (wallet) => wallet.type === "PLAY",
                  );
                  const mainWallet = player.wallets.find(
                    (wallet) => wallet.type === "MAIN",
                  );

                  const fullName =
                    [player.firstName, player.lastName]
                      .filter(Boolean)
                      .join(" ") || "Unnamed player";

                  return (
                    <tr
                      key={player.id}
                      className="transition hover:bg-slate-800/40"
                    >
                      <td className="px-4 py-4">
                        <p className="font-medium text-white">{fullName}</p>
                        <p className="mt-1 text-xs text-slate-500">
                          {player.telegramUsername
                            ? `@${player.telegramUsername.replace(/^@/, "")}`
                            : "No Telegram username"}
                        </p>
                      </td>
                      <td className="px-4 py-4">
                        <span
                          className={`inline-flex rounded-full border px-2.5 py-1 text-xs font-medium ${statusStyle(player.status)}`}
                        >
                          {player.status}
                        </span>
                      </td>
                      <td className="px-4 py-4 text-slate-300 tabular-nums">
                        {formatMoney(playWallet?.balance)}
                      </td>
                      <td className="px-4 py-4 text-slate-300 tabular-nums">
                        {formatMoney(mainWallet?.balance)}
                      </td>
                      <td className="px-4 py-4 text-slate-300 tabular-nums">
                        {player.counts.cards.toLocaleString()}
                      </td>
                      <td className="px-4 py-4 text-slate-400">
                        {new Date(player.createdAt).toLocaleDateString()}
                      </td>
                      <td className="px-4 py-4 text-right">
                        <Link
                          href={`/admin/players/${player.id}`}
                          className="inline-flex items-center gap-2 rounded-lg border border-slate-700 px-3 py-2 text-xs font-medium text-slate-200 transition hover:border-indigo-500 hover:bg-indigo-500/10"
                        >
                          <Eye size={14} />
                          View
                        </Link>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        <div className="flex flex-col gap-3 border-t border-slate-800 px-4 py-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-xs text-slate-500">
            {pagination
              ? `Page ${pagination.page} of ${Math.max(pagination.totalPages, 1)}`
              : " "}
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={loading || page <= 1}
              onClick={() => {
              setLoading(true);
              setPage((current) => current + 1);
            }}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-700 px-3 py-2 text-xs text-slate-300 hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <ChevronLeft size={14} />
              Previous
            </button>
            <button
              type="button"
              disabled={
                loading ||
                !pagination ||
                page >= pagination.totalPages
              }
              onClick={() => setPage((current) => current + 1)}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-700 px-3 py-2 text-xs text-slate-300 hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-40"
            >
              Next
              <ChevronRight size={14} />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
