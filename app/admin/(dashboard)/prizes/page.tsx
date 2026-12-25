
"use client";

import { useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  CirclePlus,
  Loader2,
  Save,
  ShieldCheck,
  Trash2,
  Trophy,
} from "lucide-react";

const PATTERN_OPTIONS = [
  { value: "HORIZONTAL_LINE", label: "Horizontal line" },
  { value: "VERTICAL_LINE", label: "Vertical line" },
  { value: "DIAGONAL", label: "Diagonal" },
  { value: "FOUR_CORNERS", label: "Four corners" },
] as const;

type PrizePattern =
  | "HORIZONTAL_LINE"
  | "VERTICAL_LINE"
  | "DIAGONAL"
  | "FOUR_CORNERS";

type PrizeRank = {
  id?: string;
  name: string;
  rankOrder: number;
  allocationPct: string;
  status: "ACTIVE" | "INACTIVE";
  patterns: PrizePattern[];
};

type ApiResponse = {
  error?: string;
  ranks?: PrizeRank[];
  success?: boolean;
};

const emptyRank = (): PrizeRank => ({
  name: "",
  rankOrder: 1,
  allocationPct: "0.00",
  status: "ACTIVE",
  patterns: [],
});

function formatPercent(value: number) {
  return `${value.toFixed(2)}%`;
}

export default function PrizesPage() {
  const [ranks, setRanks] = useState<PrizeRank[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  /**
   * Load prize ranks when the page is first opened.
   *
   * The request is placed directly inside the effect instead of
   * calling a function that synchronously updates state from the
   * effect. This avoids the React set-state-in-effect ESLint error.
   */
  useEffect(() => {
    let cancelled = false;

    async function loadInitialRanks() {
      setLoading(true);
      setError("");

      try {
        const response = await fetch("/api/admin/prizes", {
          method: "GET",
          cache: "no-store",
        });

        const data = (await response.json()) as ApiResponse;

        if (!response.ok) {
          throw new Error(data.error || "Unable to load prize ranks.");
        }

        if (!cancelled) {
          setRanks(data.ranks ?? []);
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message
              : "Unable to load prize ranks.",
          );
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    void loadInitialRanks();

    return () => {
      cancelled = true;
    };
  }, []);

  const activeRanks = useMemo(
    () => ranks.filter((rank) => rank.status === "ACTIVE"),
    [ranks],
  );

  const allocationTotal = useMemo(
    () =>
      activeRanks.reduce(
        (total, rank) => total + (Number(rank.allocationPct) || 0),
        0,
      ),
    [activeRanks],
  );

  const allocationIsValid =
    activeRanks.length > 0 &&
    Math.round(allocationTotal * 100) === 10000;

  function updateRank(index: number, changes: Partial<PrizeRank>) {
    setRanks((current) =>
      current.map((rank, rankIndex) =>
        rankIndex === index ? { ...rank, ...changes } : rank,
      ),
    );

    setError("");
    setSuccess("");
  }

  function addRank() {
    if (ranks.length >= 20) {
      setError("You can configure a maximum of 20 prize ranks.");
      return;
    }

    const nextOrder =
      Math.max(0, ...ranks.map((rank) => rank.rankOrder)) + 1;

    setRanks((current) => [
      ...current,
      {
        ...emptyRank(),
        rankOrder: nextOrder,
      },
    ]);

    setError("");
    setSuccess("");
  }

  function removeRank(index: number) {
    const rank = ranks[index];

    if (!rank) {
      return;
    }

    const confirmed = window.confirm(
      rank.id
        ? `Remove "${rank.name}" from the current configuration? Its record will be preserved and deactivated when you save.`
        : "Remove this unsaved prize rank?",
    );

    if (!confirmed) {
      return;
    }

    setRanks((current) =>
      current.filter((_, rankIndex) => rankIndex !== index),
    );

    setError("");
    setSuccess("");
  }

  function togglePattern(
    index: number,
    pattern: PrizePattern,
    checked: boolean,
  ) {
    const rank = ranks[index];

    if (!rank) {
      return;
    }

    const patterns = checked
      ? rank.patterns.includes(pattern)
        ? rank.patterns
        : [...rank.patterns, pattern]
      : rank.patterns.filter((item) => item !== pattern);

    updateRank(index, { patterns });
  }

  async function saveConfiguration() {
    setError("");
    setSuccess("");

    if (activeRanks.length === 0) {
      setError("At least one prize rank must be active.");
      return;
    }

    for (const rank of activeRanks) {
      if (!rank.name.trim()) {
        setError("Every active prize rank needs a name.");
        return;
      }

      if (rank.patterns.length === 0) {
        setError(
          `${rank.name || "An active rank"} needs a winning pattern.`,
        );
        return;
      }

      const allocation = Number(rank.allocationPct);

      if (
        !Number.isFinite(allocation) ||
        allocation <= 0 ||
        allocation > 100
      ) {
        setError(
          `${rank.name} must have an allocation between 0 and 100.`,
        );
        return;
      }
    }

    if (!allocationIsValid) {
      setError(
        `Active prize allocations must total 100%. Current total: ${formatPercent(
          allocationTotal,
        )}.`,
      );
      return;
    }

    setSaving(true);

    try {
      const response = await fetch("/api/admin/prizes", {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ ranks }),
      });

      const data = (await response.json()) as ApiResponse;

      if (!response.ok) {
        throw new Error(
          data.error || "Unable to save prize configuration.",
        );
      }

      setRanks(data.ranks ?? []);
      setSuccess("Prize configuration saved successfully.");
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to save prize configuration.",
      );
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <div className="flex min-h-[320px] items-center justify-center">
        <Loader2 className="h-7 w-7 animate-spin text-violet-400" />
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-6xl space-y-6 pb-10">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <Trophy className="h-6 w-6 text-amber-400" />

            <h1 className="text-2xl font-bold text-white">
              Prize configuration
            </h1>
          </div>

          <p className="mt-2 text-sm text-slate-400">
            Configure prize ranks, winning patterns, and prize-pool
            allocations.
          </p>
        </div>

        <button
          type="button"
          onClick={addRank}
          disabled={ranks.length >= 20 || saving}
          className="inline-flex items-center justify-center gap-2 rounded-xl border border-violet-500/40 bg-violet-500/10 px-4 py-2.5 text-sm font-semibold text-violet-200 transition hover:bg-violet-500/20 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <CirclePlus className="h-4 w-4" />
          Add prize rank
        </button>
      </div>

      {/* Statistics */}
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4">
          <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
            Total ranks
          </p>

          <p className="mt-2 text-2xl font-bold text-white">
            {ranks.length}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4">
          <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
            Active ranks
          </p>

          <p className="mt-2 text-2xl font-bold text-emerald-400">
            {activeRanks.length}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4">
          <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
            Active allocation
          </p>

          <p className="mt-2 text-2xl font-bold text-white">
            {formatPercent(allocationTotal)}
          </p>

          <p className="mt-1 text-xs text-slate-500">
            Must equal 100%
          </p>
        </div>
      </div>

      {/* Error message */}
      {error && (
        <div className="flex items-start gap-3 rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-300">
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" />

          <p>{error}</p>
        </div>
      )}

      {/* Success message */}
      {success && (
        <div className="flex items-start gap-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-sm text-emerald-300">
          <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0" />

          <p>{success}</p>
        </div>
      )}

      {/* Empty state */}
      {ranks.length === 0 && (
        <div className="rounded-2xl border border-dashed border-slate-700 bg-slate-900/40 px-6 py-12 text-center">
          <Trophy className="mx-auto h-10 w-10 text-slate-600" />

          <h2 className="mt-4 text-lg font-semibold text-white">
            No prize ranks configured
          </h2>

          <p className="mt-2 text-sm text-slate-400">
            Add your first rank to configure the prize distribution.
          </p>

          <button
            type="button"
            onClick={addRank}
            className="mt-5 rounded-xl bg-violet-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-violet-500"
          >
            Add first prize rank
          </button>
        </div>
      )}

      {/* Prize ranks */}
      <div className="space-y-4">
        {ranks.map((rank, index) => (
          <section
            key={rank.id ?? `new-rank-${index}`}
            className="overflow-hidden rounded-2xl border border-slate-800 bg-slate-900/70"
          >
            {/* Rank header */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 px-5 py-4">
              <div className="flex items-center gap-3">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-500/10 text-amber-400">
                  <Trophy className="h-4 w-4" />
                </div>

                <div>
                  <h2 className="font-semibold text-white">
                    {rank.name.trim() || `Prize rank ${index + 1}`}
                  </h2>

                  <p className="text-xs text-slate-500">
                    {rank.id ? "Saved rank" : "New rank"}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-3">
                <span
                  className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                    rank.status === "ACTIVE"
                      ? "bg-emerald-500/10 text-emerald-400"
                      : "bg-slate-700/60 text-slate-400"
                  }`}
                >
                  {rank.status === "ACTIVE" ? "Active" : "Inactive"}
                </span>

                <button
                  type="button"
                  onClick={() => removeRank(index)}
                  disabled={saving}
                  aria-label={`Remove ${
                    rank.name || "prize rank"
                  }`}
                  className="rounded-lg p-2 text-slate-500 transition hover:bg-red-500/10 hover:text-red-400 disabled:opacity-50"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Rank fields */}
            <div className="grid gap-5 p-5 md:grid-cols-2">
              {/* Rank name */}
              <div>
                <label className="mb-2 block text-sm font-medium text-slate-300">
                  Rank name
                </label>

                <input
                  value={rank.name}
                  onChange={(event) =>
                    updateRank(index, {
                      name: event.target.value,
                    })
                  }
                  maxLength={80}
                  placeholder="Example: First Prize"
                  disabled={saving}
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-3 text-sm text-white outline-none transition placeholder:text-slate-600 focus:border-violet-500"
                />
              </div>

              {/* Display order + Allocation */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-2 block text-sm font-medium text-slate-300">
                    Display order
                  </label>

                  <input
                    type="number"
                    min={1}
                    max={100}
                    step={1}
                    value={rank.rankOrder}
                    onChange={(event) =>
                      updateRank(index, {
                        rankOrder: Number(event.target.value),
                      })
                    }
                    disabled={saving}
                    className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-3 text-sm text-white outline-none focus:border-violet-500"
                  />
                </div>

                <div>
                  <label className="mb-2 block text-sm font-medium text-slate-300">
                    Allocation (%)
                  </label>

                  <input
                    type="number"
                    min={0}
                    max={100}
                    step="0.01"
                    value={rank.allocationPct}
                    onChange={(event) =>
                      updateRank(index, {
                        allocationPct: event.target.value,
                      })
                    }
                    disabled={saving}
                    className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-3 text-sm text-white outline-none focus:border-violet-500"
                  />
                </div>
              </div>

              {/* Status */}
              <div>
                <label className="mb-2 block text-sm font-medium text-slate-300">
                  Rank status
                </label>

                <select
                  value={rank.status}
                  onChange={(event) =>
                    updateRank(index, {
                      status: event.target.value as PrizeRank["status"],
                    })
                  }
                  disabled={saving}
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-3 text-sm text-white outline-none focus:border-violet-500"
                >
                  <option value="ACTIVE">Active</option>
                  <option value="INACTIVE">Inactive</option>
                </select>
              </div>

              {/* Winning patterns */}
              <div>
                <p className="mb-2 text-sm font-medium text-slate-300">
                  Winning patterns
                </p>

                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {PATTERN_OPTIONS.map((option) => (
                    <label
                      key={option.value}
                      className="flex cursor-pointer items-center gap-2 rounded-lg border border-slate-800 bg-slate-950/70 px-3 py-2.5 text-sm text-slate-300 hover:border-slate-600"
                    >
                      <input
                        type="checkbox"
                        checked={rank.patterns.includes(option.value)}
                        onChange={(event) =>
                          togglePattern(
                            index,
                            option.value,
                            event.target.checked,
                          )
                        }
                        disabled={saving}
                        className="h-4 w-4 accent-violet-500"
                      />

                      {option.label}
                    </label>
                  ))}
                </div>
              </div>
            </div>
          </section>
        ))}
      </div>

      {/* Save configuration */}
      {ranks.length > 0 && (
        <div className="sticky bottom-4 z-10 rounded-2xl border border-slate-700 bg-slate-950/95 p-4 shadow-2xl backdrop-blur">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-3">
              {allocationIsValid ? (
                <CheckCircle2 className="h-5 w-5 text-emerald-400" />
              ) : (
                <AlertCircle className="h-5 w-5 text-amber-400" />
              )}

              <div>
                <p className="text-sm font-semibold text-white">
                  Allocation: {formatPercent(allocationTotal)}
                </p>

                <p className="text-xs text-slate-400">
                  {allocationIsValid
                    ? "Your active allocations total 100%."
                    : "Adjust active rank allocations until they total 100%."}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={saveConfiguration}
              disabled={saving || !allocationIsValid}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-violet-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-violet-500 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {saving ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Save className="h-4 w-4" />
              )}

              {saving ? "Saving..." : "Save prize configuration"}
            </button>
          </div>
        </div>
      )}

      {/* Information */}
      <div className="flex items-start gap-3 rounded-xl border border-slate-800 bg-slate-900/40 p-4 text-sm text-slate-400">
        <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-violet-400" />

        <p>
          Prize changes apply to future rounds when their prize snapshots are
          created. Existing rounds retain their saved prize-rank configuration.
          Each rank allocation is a percentage of the round&apos;s configured
          prize pool, not a percentage of total ticket sales.
        </p>
      </div>
    </div>
  );
}
