
"use client";

import {
  AlertCircle,
  Bot,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Loader2,
  RefreshCw,
  Search,
  Settings2,
  ShieldCheck,
  Ticket,
  UserMinus,
  UserPlus,
  Users,
  XCircle,
} from "lucide-react";
import { useCallback, useEffect, useState } from "react";

type Config = {
  isEnabled: boolean;
  minPlayersPerRound: number;
  maxPlayersPerRound: number;
  minCardsPerPlayer: number;
  maxCardsPerPlayer: number;
  minRealPlayersThreshold: number;
  joinCheckDelayPercent: number;
  updatedAt?: string;
};

type BotRow = {
  id: string;
  firstName: string | null;
  lastName: string | null;
  phoneNumber: string | null;
  status: string;
  createdAt: string;
  totalCardsPurchased: number;
};

function formatDate(value: string | null | undefined) {
  if (!value) return "—";

  return new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}

function getStatusStyle(status: string) {
  switch (status.toUpperCase()) {
    case "ACTIVE":
      return "bg-emerald-500/10 text-emerald-400 ring-emerald-500/20";

    case "RESTRICTED":
      return "bg-amber-500/10 text-amber-400 ring-amber-500/20";

    case "CLOSED":
    case "INACTIVE":
      return "bg-slate-500/10 text-slate-400 ring-slate-500/20";

    case "SUSPENDED":
      return "bg-red-500/10 text-red-400 ring-red-500/20";

    default:
      return "bg-blue-500/10 text-blue-400 ring-blue-500/20";
  }
}

function getInitials(
  firstName: string | null,
  lastName: string | null,
) {
  const first = firstName?.trim().charAt(0) ?? "";
  const last = lastName?.trim().charAt(0) ?? "";

  return `${first}${last}`.toUpperCase() || "SP";
}

export default function SystemPlayersPage() {
  const [config, setConfig] = useState<Config | null>(null);

  const [saving, setSaving] = useState(false);
  const [toggling, setToggling] = useState(false);
  const [generating, setGenerating] = useState(false);

  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const [generateCount, setGenerateCount] = useState(100);

  const [rows, setRows] = useState<BotRow[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);

  const [search, setSearch] = useState("");
  const [searchInput, setSearchInput] = useState("");

  const [loadingConfig, setLoadingConfig] = useState(true);
  const [loadingPlayers, setLoadingPlayers] = useState(true);

  const [deletingId, setDeletingId] = useState<string | null>(null);

  const clearMessages = useCallback(() => {
    setError(null);
    setMessage(null);
  }, []);

  const loadConfig = useCallback(async () => {
    setLoadingConfig(true);
    setError(null);

    try {
      const res = await fetch(
        "/api/admin/system-players/config",
        {
          method: "GET",
          cache: "no-store",
        },
      );

      if (!res.ok) {
        const data = await res.json().catch(() => null);

        throw new Error(
          data?.error ?? "Failed to load configuration.",
        );
      }

      const data = await res.json();

      setConfig(data.config);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Failed to load configuration.",
      );
    } finally {
      setLoadingConfig(false);
    }
  }, []);

  const loadPlayers = useCallback(
    async (
      p: number = 1,
      s: string = search,
      showLoader = true,
    ) => {
      if (showLoader) {
        setLoadingPlayers(true);
      }

      try {
        const res = await fetch(
          `/api/admin/system-players?page=${p}&pageSize=50&search=${encodeURIComponent(
            s,
          )}`,
          {
            method: "GET",
            cache: "no-store",
          },
        );

        if (!res.ok) {
          const data = await res.json().catch(() => null);

          throw new Error(
            data?.error ?? "Failed to load system players.",
          );
        }

        const data = await res.json();

        setRows(data.players ?? []);
        setPage(data.page ?? p);
        setTotalPages(Math.max(1, data.totalPages ?? 1));
        setTotal(data.total ?? 0);
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : "Failed to load system players.",
        );
      } finally {
        if (showLoader) {
          setLoadingPlayers(false);
        }
      }
    },
    [search],
  );

  useEffect(() => {
    void loadConfig();
    void loadPlayers(1, "");
  }, [loadConfig, loadPlayers]);

  async function saveConfig() {
    if (!config || saving) return;

    setSaving(true);
    clearMessages();

    try {
      const res = await fetch(
        "/api/admin/system-players/config",
        {
          method: "PUT",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify(config),
        },
      );

      const data = await res.json().catch(() => null);

      if (!res.ok) {
        throw new Error(data?.error ?? "Save failed.");
      }

      setConfig(data.config);

      setMessage(
        data.message ??
          "System player configuration saved successfully.",
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to save configuration.",
      );
    } finally {
      setSaving(false);
    }
  }

  async function toggleSystemPlayers(nextEnabled: boolean) {
    if (toggling || !config) return;

    setToggling(true);
    clearMessages();

    // Optimistic flip for instant feedback.
    const previousConfig = config;

    setConfig({
      ...config,
      isEnabled: nextEnabled,
    });

    try {
      const res = await fetch(
        "/api/admin/system-players/config",
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            isEnabled: nextEnabled,
          }),
        },
      );

      const data = await res.json().catch(() => null);

      if (!res.ok) {
        throw new Error(
          data?.error ??
            "Unable to update system player status.",
        );
      }

      setConfig(data.config);

      setMessage(
        data?.message ??
          `System players ${
            nextEnabled ? "enabled" : "disabled"
          }.`,
      );
    } catch (err) {
      // Roll back optimistic flip.
      setConfig(previousConfig);

      setError(
        err instanceof Error
          ? err.message
          : "Unable to update system player status.",
      );
    } finally {
      setToggling(false);
    }
  }

  async function generateBots() {
    if (generating) return;

    const count = Math.min(
      300,
      Math.max(1, Number(generateCount) || 1),
    );

    setGenerateCount(count);
    setGenerating(true);
    clearMessages();

    try {
      const res = await fetch(
        "/api/admin/system-players/generate",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            count,
          }),
        },
      );

      const data = await res.json().catch(() => null);

      if (!res.ok) {
        throw new Error(
          data?.error ?? "Generation failed.",
        );
      }

      setMessage(
        data?.message ??
          `${count} system players generated successfully.`,
      );

      await loadPlayers(1, search);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to generate system players.",
      );
    } finally {
      setGenerating(false);
    }
  }

  async function deleteBot(id: string) {
    if (deletingId) return;

    const confirmed = window.confirm(
      "Close this system player?\n\nThey will no longer join future rounds.",
    );

    if (!confirmed) return;

    setDeletingId(id);
    clearMessages();

    try {
      const res = await fetch(
        `/api/admin/system-players/${id}`,
        {
          method: "DELETE",
        },
      );

      const data = await res.json().catch(() => null);

      if (!res.ok) {
        throw new Error(
          data?.error ?? "Unable to close system player.",
        );
      }

      setMessage(
        data?.message ??
          "System player closed successfully.",
      );

      await loadPlayers(page, search, false);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to close system player.",
      );
    } finally {
      setDeletingId(null);
    }
  }

  function handleSearch() {
    const value = searchInput.trim();

    setSearch(value);
    void loadPlayers(1, value);
  }

  function handleSearchKeyDown(
    event: React.KeyboardEvent<HTMLInputElement>,
  ) {
    if (event.key === "Enter") {
      handleSearch();
    }
  }

  function updateConfig<K extends keyof Config>(
    key: K,
    value: Config[K],
  ) {
    setConfig((current) =>
      current
        ? {
            ...current,
            [key]: value,
          }
        : current,
    );
  }

  if (loadingConfig && !config) {
    return (
      <div className="flex min-h-64 items-center justify-center gap-3 text-sm text-slate-400">
        <Loader2 className="h-5 w-5 animate-spin" />
        Loading system player management...
      </div>
    );
  }

  if (!config) {
    return (
      <div className="space-y-4 pb-10">
        <div className="flex items-start gap-3 rounded-2xl border border-red-500/20 bg-red-500/10 p-5 text-sm text-red-300">
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" />

          <span>
            {error ??
              "Unable to load system player configuration."}
          </span>
        </div>

        <button
          type="button"
          onClick={() => {
            void loadConfig();
            void loadPlayers(1, search);
          }}
          className="inline-flex items-center gap-2 rounded-xl bg-indigo-500 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-400"
        >
          <RefreshCw className="h-4 w-4" />
          Try again
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6 pb-10">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2 text-sm text-slate-400">
            <Bot className="h-4 w-4" />
            Game management
          </div>

          <h1 className="mt-1 text-2xl font-bold text-white">
            System players
          </h1>

          <p className="mt-1 max-w-2xl text-sm text-slate-400">
            Manage automated players, configure round participation,
            and generate system accounts.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => {
              clearMessages();
              void loadConfig();
              void loadPlayers(page, search);
            }}
            disabled={loadingConfig || loadingPlayers}
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/5 px-4 py-2.5 text-sm font-medium text-slate-200 transition hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <RefreshCw
              className={`h-4 w-4 ${
                loadingConfig || loadingPlayers
                  ? "animate-spin"
                  : ""
              }`}
            />
            Refresh
          </button>
        </div>
      </div>

      {/* Alerts */}
      {error && (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-xl border border-red-500/20 bg-red-500/10 p-4 text-sm text-red-300"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />

          <span>{error}</span>

          <button
            type="button"
            onClick={() => setError(null)}
            className="ml-auto rounded-md p-1 text-red-300/70 transition hover:bg-red-500/10 hover:text-red-200"
            aria-label="Dismiss error"
          >
            <XCircle className="h-4 w-4" />
          </button>
        </div>
      )}

      {message && (
        <div
          role="status"
          className="flex items-start gap-3 rounded-xl border border-emerald-500/20 bg-emerald-500/10 p-4 text-sm text-emerald-300"
        >
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />

          <span>{message}</span>

          <button
            type="button"
            onClick={() => setMessage(null)}
            className="ml-auto rounded-md p-1 text-emerald-300/70 transition hover:bg-emerald-500/10 hover:text-emerald-200"
            aria-label="Dismiss message"
          >
            <XCircle className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Overview cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-white/10 bg-slate-900 p-5">
          <div className="flex items-center justify-between">
            <p className="text-sm text-slate-400">
              System players
            </p>

            <Bot className="h-5 w-5 text-indigo-400" />
          </div>

          <p className="mt-3 text-3xl font-bold text-white">
            {total.toLocaleString()}
          </p>

          <p className="mt-1 text-xs text-slate-500">
            Generated system accounts
          </p>
        </div>

        <div className="rounded-2xl border border-white/10 bg-slate-900 p-5">
          <div className="flex items-center justify-between">
            <p className="text-sm text-slate-400">
              Cards per player
            </p>

            <Ticket className="h-5 w-5 text-amber-400" />
          </div>

          <p className="mt-3 text-3xl font-bold text-white">
            {config.minCardsPerPlayer}
            <span className="mx-1 text-slate-600">–</span>
            {config.maxCardsPerPlayer}
          </p>

          <p className="mt-1 text-xs text-slate-500">
            Allowed cards per system player
          </p>
        </div>

        <div className="rounded-2xl border border-white/10 bg-slate-900 p-5">
          <div className="flex items-center justify-between">
            <p className="text-sm text-slate-400">
              Round player range
            </p>

            <Users className="h-5 w-5 text-emerald-400" />
          </div>

          <p className="mt-3 text-3xl font-bold text-white">
            {config.minPlayersPerRound}
            <span className="mx-1 text-slate-600">–</span>
            {config.maxPlayersPerRound}
          </p>

          <p className="mt-1 text-xs text-slate-500">
            Maximum system players per round
          </p>
        </div>
      </div>

      {/* System players on/off — kill-switch */}
      <section className="overflow-hidden rounded-2xl border border-white/10 bg-slate-900">
        <div className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <div
              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ring-1 ${
                config.isEnabled
                  ? "bg-emerald-500/10 text-emerald-400 ring-emerald-500/20"
                  : "bg-slate-700/40 text-slate-400 ring-slate-600/40"
              }`}
            >
              {config.isEnabled ? (
                <ShieldCheck className="h-5 w-5" />
              ) : (
                <XCircle className="h-5 w-5" />
              )}
            </div>

            <div className="min-w-0">
              <h2 className="font-semibold text-white">
                System players{" "}
                <span
                  className={
                    config.isEnabled
                      ? "text-emerald-400"
                      : "text-slate-400"
                  }
                >
                  {config.isEnabled ? "enabled" : "disabled"}
                </span>
              </h2>

              <p className="mt-1 max-w-2xl text-sm text-slate-400">
                {config.isEnabled
                  ? "System players will join rounds automatically when real player count is below the threshold."
                  : "System players are paused. No bot will join any new round until you turn this back on."}
              </p>

              {!config.isEnabled && (
                <p className="mt-2 text-xs text-amber-400/90">
                  Note: bots already seated in an in-progress round
                  will finish that round normally.
                </p>
              )}
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-3">
            {toggling && (
              <Loader2 className="h-4 w-4 animate-spin text-slate-400" />
            )}

            <button
              type="button"
              role="switch"
              aria-checked={config.isEnabled}
              aria-label="Enable or disable system players"
              disabled={toggling}
              onClick={() =>
                void toggleSystemPlayers(!config.isEnabled)
              }
              className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition ${
                config.isEnabled
                  ? "bg-emerald-500"
                  : "bg-slate-700"
              } ${
                toggling
                  ? "cursor-not-allowed opacity-60"
                  : "cursor-pointer"
              }`}
            >
              <span
                className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition ${
                  config.isEnabled
                    ? "translate-x-6"
                    : "translate-x-1"
                }`}
              />
            </button>
          </div>
        </div>

        {config.isEnabled && (
          <div className="border-t border-white/5 bg-emerald-500/[0.03] px-5 py-3 text-xs text-emerald-400/80">
            <CheckCircle2 className="mr-1.5 inline h-3.5 w-3.5" />
            Next worker cycle will check every round still in its
            sales window.
          </div>
        )}
      </section>

      {/* Configuration */}
      <section className="overflow-hidden rounded-2xl border border-white/10 bg-slate-900">
        <div className="border-b border-white/10 px-5 py-4">
          <div className="flex items-center gap-2">
            <Settings2 className="h-5 w-5 text-indigo-400" />

            <div>
              <h2 className="font-semibold text-white">
                Per-round configuration
              </h2>

              <p className="mt-1 text-xs text-slate-400">
                Control how system players participate in game
                rounds.
              </p>
            </div>
          </div>
        </div>

        <div className="space-y-5 p-5">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <label className="block">
              <span className="mb-2 block text-sm font-medium text-slate-300">
                Min bots per round
              </span>

              <input
                type="number"
                min={0}
                value={config.minPlayersPerRound}
                onChange={(e) =>
                  updateConfig(
                    "minPlayersPerRound",
                    Number(e.target.value),
                  )
                }
                className="w-full rounded-xl border border-white/10 bg-slate-950 px-3 py-2.5 text-sm text-white outline-none transition placeholder:text-slate-600 focus:border-indigo-500/50 focus:ring-2 focus:ring-indigo-500/20"
              />

              <span className="mt-1.5 block text-xs text-slate-500">
                Minimum system players added to a round.
              </span>
            </label>

            <label className="block">
              <span className="mb-2 block text-sm font-medium text-slate-300">
                Max bots per round
              </span>

              <input
                type="number"
                min={0}
                value={config.maxPlayersPerRound}
                onChange={(e) =>
                  updateConfig(
                    "maxPlayersPerRound",
                    Number(e.target.value),
                  )
                }
                className="w-full rounded-xl border border-white/10 bg-slate-950 px-3 py-2.5 text-sm text-white outline-none transition focus:border-indigo-500/50 focus:ring-2 focus:ring-indigo-500/20"
              />

              <span className="mt-1.5 block text-xs text-slate-500">
                Maximum system players allowed per round.
              </span>
            </label>

            <label className="block">
              <span className="mb-2 block text-sm font-medium text-slate-300">
                Real-player threshold
              </span>

              <input
                type="number"
                min={0}
                value={config.minRealPlayersThreshold}
                onChange={(e) =>
                  updateConfig(
                    "minRealPlayersThreshold",
                    Number(e.target.value),
                  )
                }
                className="w-full rounded-xl border border-white/10 bg-slate-950 px-3 py-2.5 text-sm text-white outline-none transition focus:border-indigo-500/50 focus:ring-2 focus:ring-indigo-500/20"
              />

              <span className="mt-1.5 block text-xs text-slate-500">
                Skip bots when real players reach this number.
              </span>
            </label>

            <label className="block">
              <span className="mb-2 block text-sm font-medium text-slate-300">
                Min cards per bot
              </span>

              <input
                type="number"
                min={1}
                value={config.minCardsPerPlayer}
                onChange={(e) =>
                  updateConfig(
                    "minCardsPerPlayer",
                    Number(e.target.value),
                  )
                }
                className="w-full rounded-xl border border-white/10 bg-slate-950 px-3 py-2.5 text-sm text-white outline-none transition focus:border-indigo-500/50 focus:ring-2 focus:ring-indigo-500/20"
              />

              <span className="mt-1.5 block text-xs text-slate-500">
                Minimum cards purchased by each bot.
              </span>
            </label>

            <label className="block">
              <span className="mb-2 block text-sm font-medium text-slate-300">
                Max cards per bot
              </span>

              <input
                type="number"
                min={1}
                value={config.maxCardsPerPlayer}
                onChange={(e) =>
                  updateConfig(
                    "maxCardsPerPlayer",
                    Number(e.target.value),
                  )
                }
                className="w-full rounded-xl border border-white/10 bg-slate-950 px-3 py-2.5 text-sm text-white outline-none transition focus:border-indigo-500/50 focus:ring-2 focus:ring-indigo-500/20"
              />

              <span className="mt-1.5 block text-xs text-slate-500">
                Maximum cards purchased by each bot.
              </span>
            </label>

            <label className="block">
              <span className="mb-2 block text-sm font-medium text-slate-300">
                Join check percentage
              </span>

              <div className="relative">
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={config.joinCheckDelayPercent}
                  onChange={(e) =>
                    updateConfig(
                      "joinCheckDelayPercent",
                      Number(e.target.value),
                    )
                  }
                  className="w-full rounded-xl border border-white/10 bg-slate-950 px-3 py-2.5 pr-10 text-sm text-white outline-none transition focus:border-indigo-500/50 focus:ring-2 focus:ring-indigo-500/20"
                />

                <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sm text-slate-500">
                  %
                </span>
              </div>

              <span className="mt-1.5 block text-xs text-slate-500">
                When bots check whether they should join the sales
                window.
              </span>
            </label>
          </div>

          <div className="flex flex-col gap-3 border-t border-white/5 pt-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-2 text-xs text-slate-500">
              <Clock3 className="h-4 w-4" />

              <span>
                {config.updatedAt
                  ? `Last updated ${formatDate(config.updatedAt)}`
                  : "Configuration has not reported an update time."}
              </span>
            </div>

            <button
              type="button"
              onClick={saveConfig}
              disabled={saving}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-500 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-400 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {saving ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <ShieldCheck className="h-4 w-4" />
              )}

              {saving ? "Saving..." : "Save configuration"}
            </button>
          </div>
        </div>
      </section>

      {/* Generate */}
      <section className="rounded-2xl border border-white/10 bg-slate-900 p-5">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <UserPlus className="h-5 w-5 text-emerald-400" />

              <h2 className="font-semibold text-white">
                Generate system players
              </h2>
            </div>

            <p className="mt-2 max-w-2xl text-sm text-slate-400">
              Creates Ethiopian-named system player accounts with
              phone numbers. You can generate up to 300 players in
              one request.
            </p>

            <p className="mt-2 text-xs text-slate-500">
              Generated players can participate automatically
              according to the configuration above.
            </p>
          </div>

          <div className="flex shrink-0 flex-col gap-2 sm:flex-row">
            <input
              type="number"
              min={1}
              max={300}
              value={generateCount}
              onChange={(e) => {
                const value = Number(e.target.value);

                setGenerateCount(
                  Number.isFinite(value) ? value : 1,
                );
              }}
              className="w-full rounded-xl border border-white/10 bg-slate-950 px-3 py-2.5 text-sm text-white outline-none transition focus:border-indigo-500/50 focus:ring-2 focus:ring-indigo-500/20 sm:w-28"
              aria-label="Number of system players to generate"
            />

            <button
              type="button"
              onClick={generateBots}
              disabled={
                generating ||
                generateCount < 1 ||
                generateCount > 300
              }
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-500 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {generating ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <UserPlus className="h-4 w-4" />
              )}

              {generating ? "Generating..." : "Generate"}
            </button>
          </div>
        </div>
      </section>

      {/* Players */}
      <section className="overflow-hidden rounded-2xl border border-white/10 bg-slate-900">
        <div className="flex flex-col gap-4 border-b border-white/10 px-5 py-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <Users className="h-5 w-5 text-indigo-400" />

              <h2 className="font-semibold text-white">
                System players
              </h2>

              <span className="rounded-full bg-white/5 px-2.5 py-1 text-xs font-semibold text-slate-400">
                {total.toLocaleString()}
              </span>
            </div>

            <p className="mt-1 text-xs text-slate-400">
              Manage generated players and review their activity.
            </p>
          </div>

          <div className="flex w-full flex-col gap-2 sm:flex-row lg:w-auto">
            <div className="relative min-w-0 flex-1 sm:min-w-[260px]">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />

              <input
                type="text"
                placeholder="Search name or phone..."
                value={searchInput}
                onChange={(e) =>
                  setSearchInput(e.target.value)
                }
                onKeyDown={handleSearchKeyDown}
                className="w-full rounded-xl border border-white/10 bg-slate-950 py-2.5 pl-9 pr-3 text-sm text-white outline-none transition placeholder:text-slate-600 focus:border-indigo-500/50 focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>

            <button
              type="button"
              onClick={handleSearch}
              disabled={loadingPlayers}
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/5 px-4 py-2.5 text-sm font-medium text-slate-200 transition hover:bg-white/10 disabled:opacity-50"
            >
              <Search className="h-4 w-4" />
              Search
            </button>
          </div>
        </div>

        {loadingPlayers ? (
          <div className="flex min-h-64 items-center justify-center gap-3 text-sm text-slate-400">
            <Loader2 className="h-5 w-5 animate-spin" />
            Loading system players...
          </div>
        ) : rows.length === 0 ? (
          <div className="flex min-h-64 flex-col items-center justify-center px-6 text-center">
            <Bot className="h-10 w-10 text-slate-600" />

            <h3 className="mt-3 font-semibold text-white">
              No system players found
            </h3>

            <p className="mt-1 max-w-md text-sm text-slate-400">
              {search
                ? "No system players matched your search."
                : "Generate system players to start automatically populating your game rounds."}
            </p>

            {search && (
              <button
                type="button"
                onClick={() => {
                  setSearch("");
                  setSearchInput("");
                  void loadPlayers(1, "");
                }}
                className="mt-4 inline-flex items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-4 py-2 text-sm text-slate-300 transition hover:bg-white/10"
              >
                Clear search
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[900px] text-sm">
              <thead>
                <tr className="border-b border-white/10 bg-slate-950/50">
                  <th className="px-5 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Player
                  </th>

                  <th className="px-5 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Phone
                  </th>

                  <th className="px-5 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Status
                  </th>

                  <th className="px-5 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Cards bought
                  </th>

                  <th className="px-5 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Created
                  </th>

                  <th className="px-5 py-3 text-right text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Action
                  </th>
                </tr>
              </thead>

              <tbody className="divide-y divide-white/5">
                {rows.map((row) => {
                  const deleting =
                    deletingId === row.id;

                  return (
                    <tr
                      key={row.id}
                      className="transition hover:bg-white/[0.02]"
                    >
                      <td className="px-5 py-4">
                        <div className="flex items-center gap-3">
                          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-indigo-500/10 text-xs font-bold text-indigo-400 ring-1 ring-indigo-500/20">
                            {getInitials(
                              row.firstName,
                              row.lastName,
                            )}
                          </div>

                          <div className="min-w-0">
                            <p className="font-medium text-white">
                              {row.firstName || "System"}{" "}
                              {row.lastName || "Player"}
                            </p>

                            <p className="mt-0.5 truncate text-xs text-slate-500">
                              ID: {row.id.slice(0, 10)}
                            </p>
                          </div>
                        </div>
                      </td>

                      <td className="px-5 py-4 text-slate-300">
                        {row.phoneNumber ?? "—"}
                      </td>

                      <td className="px-5 py-4">
                        <span
                          className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset ${getStatusStyle(
                            row.status,
                          )}`}
                        >
                          {row.status.replaceAll(
                            "_",
                            " ",
                          )}
                        </span>
                      </td>

                      <td className="px-5 py-4">
                        <div className="flex items-center gap-2">
                          <Ticket className="h-4 w-4 text-amber-400" />

                          <span className="font-medium text-slate-200">
                            {row.totalCardsPurchased.toLocaleString()}
                          </span>
                        </div>
                      </td>

                      <td className="px-5 py-4">
                        <div className="flex items-center gap-2 text-slate-400">
                          <Clock3 className="h-4 w-4" />

                          <span>
                            {formatDate(row.createdAt)}
                          </span>
                        </div>
                      </td>

                      <td className="px-5 py-4 text-right">
                        <button
                          type="button"
                          onClick={() =>
                            void deleteBot(row.id)
                          }
                          disabled={deleting}
                          className="inline-flex items-center justify-center gap-2 rounded-lg border border-red-500/20 bg-red-500/5 px-3 py-2 text-xs font-semibold text-red-400 transition hover:bg-red-500/10 hover:text-red-300 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          {deleting ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <UserMinus className="h-3.5 w-3.5" />
                          )}

                          {deleting
                            ? "Closing..."
                            : "Close"}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination */}
        <div className="flex flex-col gap-3 border-t border-white/10 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="text-xs text-slate-500">
            Page {page} of {Math.max(1, totalPages)}
            {" · "}
            {total.toLocaleString()} players
          </div>

          <div className="flex gap-2">
            <button
              type="button"
              onClick={() =>
                void loadPlayers(page - 1, search)
              }
              disabled={
                loadingPlayers || page <= 1
              }
              className="inline-flex items-center gap-1 rounded-lg border border-white/10 px-3 py-2 text-xs text-slate-300 transition hover:bg-white/5 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <ChevronLeft className="h-4 w-4" />
              Previous
            </button>

            <button
              type="button"
              onClick={() =>
                void loadPlayers(page + 1, search)
              }
              disabled={
                loadingPlayers ||
                page >= totalPages
              }
              className="inline-flex items-center gap-1 rounded-lg border border-white/10 px-3 py-2 text-xs text-slate-300 transition hover:bg-white/5 disabled:cursor-not-allowed disabled:opacity-40"
            >
              Next
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
