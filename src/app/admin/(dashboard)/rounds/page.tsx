
"use client";

import {
  useCallback,
  useEffect,
  useState,
} from "react";
import {
  Activity,
  AlertCircle,
  CalendarClock,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  CirclePause,
  CirclePlay,
  Clock3,
  Loader2,
  Plus,
  RefreshCw,
  Ticket,
  Trophy,
  XCircle,
} from "lucide-react";

type RoundStatus =
  | "SCHEDULED"
  | "SALES_OPEN"
  | "DRAWING"
  | "PAUSED"
  | "SETTLING"
  | "COMPLETED"
  | "INTEGRITY_HOLD"
  | "CANCELLED";

type Round = {
  id: string;
  roundNumber: string;
  status: RoundStatus;
  salesOpensAt: string | null;
  salesClosesAt: string | null;
  drawStartedAt: string | null;
  completedAt: string | null;
  lastConfirmedDraw: number;
  cardCount: number;
  drawCount: number;
  config: {
    version: number;
    cardPrice: string;
    maxCardsPerPlayer: number;
    maxCardsPerRound: number;
    salesDurationSeconds: number;
    drawIntervalMs: number;
    maxDrawCount: number;
    breakDurationSeconds: number;
    prizePoolPercent: string;
  };
  prizeRanks: {
    id: string;
    name: string;
    rankOrder: number;
    allocationPct: string;
    carryForwardAmount: string;
  }[];
};

type Pagination = {
  page: number;
  limit: number;
  total: number;
  pages: number;
};

const STATUS_STYLES: Record<RoundStatus, string> = {
  SCHEDULED: "bg-slate-500/10 text-slate-300 ring-slate-500/20",
  SALES_OPEN: "bg-emerald-500/10 text-emerald-400 ring-emerald-500/20",
  DRAWING: "bg-blue-500/10 text-blue-400 ring-blue-500/20",
  PAUSED: "bg-amber-500/10 text-amber-400 ring-amber-500/20",
  SETTLING: "bg-violet-500/10 text-violet-400 ring-violet-500/20",
  COMPLETED: "bg-green-500/10 text-green-400 ring-green-500/20",
  INTEGRITY_HOLD: "bg-red-500/10 text-red-400 ring-red-500/20",
  CANCELLED: "bg-slate-500/10 text-slate-400 ring-slate-500/20",
};
const PAGE_LIMIT = 20;
function formatDate(value: string | null) {
  if (!value) return "—";

  return new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}

function formatMoney(value: string | number) {
  return new Intl.NumberFormat(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number(value));
}

function getRemainingTime(value: string | null, now: number) {
  if (!value) return null;

  const remaining = Math.max(
    0,
    new Date(value).getTime() - now,
  );

  const totalSeconds = Math.ceil(remaining / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;

  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}

async function readApiError(response: Response) {
  const data = await response.json().catch(() => null);

  return (
    data?.error ||
    data?.message ||
    `Request failed (${response.status}).`
  );
}

export default function AdminRoundsPage() {
  const [rounds, setRounds] = useState<Round[]>([]);
  const [pagination, setPagination] = useState<Pagination>({
    page: 1,
    limit: 20,
    total: 0,
    pages: 0,
  });

  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [busyRoundId, setBusyRoundId] = useState<string | null>(
    null,
  );
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [now, setNow] = useState(0);

  const [automationAvailable, setAutomationAvailable] = useState(false);
const [automationEnabled, setAutomationEnabled] = useState(false);
const [automationLoading, setAutomationLoading] = useState(true);
const [automationSaving, setAutomationSaving] = useState(false);
const [automationError, setAutomationError] = useState("");

  const loadRounds = useCallback(
  async (page: number, showLoader = true) => {
      if (showLoader) setLoading(true);

      setError("");

      try {
        const response = await fetch(
          `/api/admin/game/rounds?page=${page}&limit=${PAGE_LIMIT}`,
          {
            method: "GET",
            cache: "no-store",
          },
        );

        if (!response.ok) {
          throw new Error(await readApiError(response));
        }

        const data = await response.json();

        setRounds(data.rounds ?? []);
        setPagination(
          data.pagination ?? {
            page,
            limit: PAGE_LIMIT,
            total: 0,
            pages: 0,
          },
        );
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : "Unable to load rounds.",
        );
      } finally {
        if (showLoader) setLoading(false);
      }
    },
    [],
  );

  const loadAutomation = useCallback(async () => {
  setAutomationLoading(true);
  setAutomationError("");

  try {
    const response = await fetch("/api/admin/game-automation", {
      method: "GET",
      cache: "no-store",
    });

    // Only Owners can view and control automation.
    if (response.status === 403) {
      setAutomationAvailable(false);
      return;
    }

    if (!response.ok) {
      throw new Error(await readApiError(response));
    }

    const data = await response.json();

    if (typeof data.automation?.enabled !== "boolean") {
      throw new Error("Invalid automation response.");
    }

    setAutomationEnabled(data.automation.enabled);
    setAutomationAvailable(true);
  } catch (err) {
    setAutomationAvailable(true);
    setAutomationError(
      err instanceof Error
        ? err.message
        : "Unable to load automation settings.",
    );
  } finally {
    setAutomationLoading(false);
  }
}, []);

async function toggleAutomation() {
  if (automationSaving || automationLoading) return;

  const nextEnabled = !automationEnabled;

  setAutomationSaving(true);
  setAutomationError("");
  setError("");

  try {
    const response = await fetch("/api/admin/game-automation", {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        enabled: nextEnabled,
      }),
    });

    if (!response.ok) {
      throw new Error(await readApiError(response));
    }

    const data = await response.json();

    if (typeof data.automation?.enabled !== "boolean") {
      throw new Error("Invalid automation response.");
    }

    setAutomationEnabled(data.automation.enabled);
    setNotice(
      data.message ||
        (data.automation.enabled
          ? "Automatic future rounds enabled."
          : "Automatic future rounds disabled."),
    );
  } catch (err) {
    setAutomationError(
      err instanceof Error
        ? err.message
        : "Unable to update automation settings.",
    );
  } finally {
    setAutomationSaving(false);
  }
}

    useEffect(() => {
      const timer = window.setTimeout(() => {
        void loadRounds(1);
      }, 0);

      return () => window.clearTimeout(timer);
    }, [loadRounds]);

    useEffect(() => {
      const timer = window.setTimeout(() => {
        void loadAutomation();
      }, 0);

      return () => window.clearTimeout(timer);
    }, [loadAutomation]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setNow(Date.now());
    }, 1000);

    return () => window.clearInterval(timer);
  }, []);

  // Refresh round counts and statuses without showing a loading
  // screen every time.
  useEffect(() => {
    const interval = window.setInterval(() => {
      void loadRounds(pagination.page, false);
    }, 10_000);

    return () => window.clearInterval(interval);
  }, [loadRounds, pagination.page]);

  async function createRound() {
    if (creating) return;

    setCreating(true);
    setError("");
    setNotice("");

    try {
      const response = await fetch("/api/admin/game/rounds", {
        method: "POST",
      });

      if (!response.ok) {
        throw new Error(await readApiError(response));
      }

      const data = await response.json();

      setNotice(
        `Round #${data.round?.roundNumber ?? ""} was created.`,
      );

      await loadRounds(1);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to create a round.",
      );
    } finally {
      setCreating(false);
    }
  }

  async function performRoundAction(
    round: Round,
    action: "open" | "close-sales" | "pause" | "resume",
  ) {
    if (busyRoundId) return;

    setBusyRoundId(round.id);
    setError("");
    setNotice("");

    try {
      const response = await fetch(
        `/api/admin/game/rounds/${round.id}/${action}`,
        {
          method: "POST",
        },
      );

      if (!response.ok) {
        throw new Error(await readApiError(response));
      }

      const labels = {
        open: "Sales opened",
        "close-sales": "Sales closed and drawing started",
        pause: "Round paused",
        resume: "Round resumed",
      };

      setNotice(`${labels[action]} for round #${round.roundNumber}.`);

      await loadRounds(pagination.page, false);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to update the round.",
      );
    } finally {
      setBusyRoundId(null);
    }
  }

  const activeRounds = rounds.filter((round) =>
    ["SALES_OPEN", "DRAWING", "PAUSED", "SETTLING"].includes(
      round.status,
    ),
  ).length;

  const scheduledRounds = rounds.filter(
    (round) => round.status === "SCHEDULED",
  ).length;

  const totalCards = rounds.reduce(
    (sum, round) => sum + round.cardCount,
    0,
  );

  return (
    <div className="space-y-6 pb-10">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2 text-sm text-slate-400">
            <Activity className="h-4 w-4" />
            Game management
          </div>

          <h1 className="mt-1 text-2xl font-bold text-white">
            Rounds
          </h1>

          <p className="mt-1 text-sm text-slate-400">
            Create rounds, manage ticket sales and control live
            drawing.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => void loadRounds(pagination.page)}
            disabled={loading}
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/5 px-4 py-2.5 text-sm font-medium text-slate-200 transition hover:bg-white/10 disabled:opacity-50"
          >
            <RefreshCw
              className={`h-4 w-4 ${loading ? "animate-spin" : ""}`}
            />
            Refresh
          </button>

          <button
            type="button"
            onClick={createRound}
            disabled={creating}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-500 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-400 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {creating ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Plus className="h-4 w-4" />
            )}
            Create round
          </button>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-xl border border-red-500/20 bg-red-500/10 p-4 text-sm text-red-300"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {notice && (
        <div
          role="status"
          className="flex items-start gap-3 rounded-xl border border-emerald-500/20 bg-emerald-500/10 p-4 text-sm text-emerald-300"
        >
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {automationAvailable && (
  <section className="rounded-2xl border border-white/10 bg-slate-900 p-5">
    <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="font-semibold text-white">
            Automatic round management
          </h2>

          {!automationLoading && (
            <span
              className={`rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset ${
                automationEnabled
                  ? "bg-emerald-500/10 text-emerald-400 ring-emerald-500/20"
                  : "bg-slate-500/10 text-slate-400 ring-slate-500/20"
              }`}
            >
              {automationEnabled ? "Enabled" : "Disabled"}
            </span>
          )}
        </div>

        <p className="mt-2 text-sm text-slate-400">
          {automationEnabled
            ? "Automatic management is enabled for future rounds."
            : "Automatic management is disabled. Future rounds will require manual management."}
        </p>

        <p className="mt-2 text-xs leading-5 text-slate-500">
          This setting controls automatic creation and opening of future
          rounds. Disabling it does not interrupt an active round or
          stop its drawing and settlement.
        </p>

        {automationError && (
          <p role="alert" className="mt-3 text-sm text-red-400">
            {automationError}
          </p>
        )}
      </div>

      <div className="flex shrink-0 flex-wrap gap-2">
        <button
          type="button"
          onClick={() => void loadAutomation()}
          disabled={automationLoading || automationSaving}
          className="inline-flex items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/5 px-3 py-2.5 text-sm text-slate-200 hover:bg-white/10 disabled:opacity-50"
        >
          <RefreshCw
            className={`h-4 w-4 ${
              automationLoading ? "animate-spin" : ""
            }`}
          />
          Refresh
        </button>

        <button
          type="button"
          onClick={() => void toggleAutomation()}
          disabled={automationLoading || automationSaving}
          className={`inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold text-white transition disabled:cursor-not-allowed disabled:opacity-50 ${
            automationEnabled
              ? "bg-amber-600 hover:bg-amber-500"
              : "bg-emerald-600 hover:bg-emerald-500"
          }`}
        >
          {automationSaving ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : automationEnabled ? (
            <CirclePause className="h-4 w-4" />
          ) : (
            <CirclePlay className="h-4 w-4" />
          )}

          {automationSaving
            ? "Saving..."
            : automationEnabled
              ? "Disable automation"
              : "Enable automation"}
        </button>
      </div>
    </div>
  </section>
)}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-white/10 bg-slate-900 p-5">
          <div className="flex items-center justify-between">
            <p className="text-sm text-slate-400">Active rounds</p>
            <Activity className="h-5 w-5 text-emerald-400" />
          </div>
          <p className="mt-3 text-3xl font-bold text-white">
            {activeRounds}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Sales, drawing, paused or settling
          </p>
        </div>

        <div className="rounded-2xl border border-white/10 bg-slate-900 p-5">
          <div className="flex items-center justify-between">
            <p className="text-sm text-slate-400">Scheduled rounds</p>
            <CalendarClock className="h-5 w-5 text-indigo-400" />
          </div>
          <p className="mt-3 text-3xl font-bold text-white">
            {scheduledRounds}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Waiting to open sales
          </p>
        </div>

        <div className="rounded-2xl border border-white/10 bg-slate-900 p-5">
          <div className="flex items-center justify-between">
            <p className="text-sm text-slate-400">Cards in this page</p>
            <Ticket className="h-5 w-5 text-amber-400" />
          </div>
          <p className="mt-3 text-3xl font-bold text-white">
            {totalCards.toLocaleString()}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Across the displayed rounds
          </p>
        </div>
      </div>

      <div className="overflow-hidden rounded-2xl border border-white/10 bg-slate-900">
        <div className="flex flex-col gap-2 border-b border-white/10 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-semibold text-white">
              Round history
            </h2>
            <p className="mt-1 text-xs text-slate-400">
              {pagination.total.toLocaleString()} total rounds
            </p>
          </div>

          <span className="text-xs text-slate-500">
            Automatically refreshes every 10 seconds
          </span>
        </div>

        {loading ? (
          <div className="flex min-h-56 items-center justify-center gap-3 text-sm text-slate-400">
            <Loader2 className="h-5 w-5 animate-spin" />
            Loading rounds...
          </div>
        ) : rounds.length === 0 ? (
          <div className="flex min-h-56 flex-col items-center justify-center px-6 text-center">
            <CalendarClock className="h-9 w-9 text-slate-600" />
            <h3 className="mt-3 font-semibold text-white">
              No rounds found
            </h3>
            <p className="mt-1 max-w-sm text-sm text-slate-400">
              Create your first scheduled round to begin managing
              the game.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-white/10">
            {rounds.map((round) => {
              const progress = Math.min(
                100,
                (round.cardCount /
                  Math.max(1, round.config.maxCardsPerRound)) *
                  100,
              );

              const remaining = getRemainingTime(
                round.salesClosesAt,
                now,
              );

              const busy = busyRoundId === round.id;

              return (
                <article
                  key={round.id}
                  className="space-y-4 p-5"
                >
                  <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-3">
                        <h3 className="text-lg font-bold text-white">
                          Round #{round.roundNumber}
                        </h3>

                        <span
                          className={`rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset ${
                            STATUS_STYLES[round.status]
                          }`}
                        >
                          {round.status.replaceAll("_", " ")}
                        </span>
                      </div>

                      <p className="mt-1 text-xs text-slate-500">
                        Configuration version {round.config.version}
                        {" · "}
                        Created round ID: {round.id.slice(0, 8)}
                      </p>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      {round.status === "SCHEDULED" && (
                        <button
                          type="button"
                          onClick={() =>
                            void performRoundAction(round, "open")
                          }
                          disabled={busy}
                          className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
                        >
                          {busy ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <CirclePlay className="h-3.5 w-3.5" />
                          )}
                          Open sales
                        </button>
                      )}

                      {round.status === "SALES_OPEN" && (
                        <>
                          <button
                            type="button"
                            onClick={() =>
                              void performRoundAction(
                                round,
                                "close-sales",
                              )
                            }
                            disabled={busy}
                            className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-500 disabled:opacity-50"
                          >
                            {busy ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <XCircle className="h-3.5 w-3.5" />
                            )}
                            Close sales
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              void performRoundAction(round, "pause")
                            }
                            disabled={busy}
                            className="inline-flex items-center gap-2 rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-white/10 disabled:opacity-50"
                          >
                            <CirclePause className="h-3.5 w-3.5" />
                            Pause
                          </button>
                        </>
                      )}

                      {round.status === "DRAWING" && (
                        <button
                          type="button"
                          onClick={() =>
                            void performRoundAction(round, "pause")
                          }
                          disabled={busy}
                          className="inline-flex items-center gap-2 rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-white/10 disabled:opacity-50"
                        >
                          {busy ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <CirclePause className="h-3.5 w-3.5" />
                          )}
                          Pause drawing
                        </button>
                      )}

                      {round.status === "PAUSED" && (
                        <button
                          type="button"
                          onClick={() =>
                            void performRoundAction(round, "resume")
                          }
                          disabled={busy}
                          className="inline-flex items-center gap-2 rounded-lg bg-amber-600 px-3 py-2 text-xs font-semibold text-white hover:bg-amber-500 disabled:opacity-50"
                        >
                          {busy ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <CirclePlay className="h-3.5 w-3.5" />
                          )}
                          Resume
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                    <div className="rounded-xl bg-slate-950/70 p-3">
                      <p className="text-xs text-slate-500">
                        Cards sold
                      </p>
                      <p className="mt-1 font-semibold text-white">
                        {round.cardCount.toLocaleString()}
                        <span className="font-normal text-slate-500">
                          {" "}/{" "}
                          {round.config.maxCardsPerRound.toLocaleString()}
                        </span>
                      </p>
                    </div>

                    <div className="rounded-xl bg-slate-950/70 p-3">
                      <p className="text-xs text-slate-500">
                        Card price
                      </p>
                      <p className="mt-1 font-semibold text-white">
                        {formatMoney(round.config.cardPrice)} ETB
                      </p>
                    </div>

                    <div className="rounded-xl bg-slate-950/70 p-3">
                      <p className="text-xs text-slate-500">
                        Draw progress
                      </p>
                      <p className="mt-1 font-semibold text-white">
                        {round.lastConfirmedDraw}
                        <span className="font-normal text-slate-500">
                          {" "}/ {round.config.maxDrawCount}
                        </span>
                      </p>
                    </div>

                    <div className="rounded-xl bg-slate-950/70 p-3">
                      <p className="text-xs text-slate-500">
                        Prize pool rate
                      </p>
                      <p className="mt-1 font-semibold text-white">
                        {round.config.prizePoolPercent}%
                      </p>
                    </div>
                  </div>

                  <div>
                    <div className="mb-2 flex items-center justify-between text-xs">
                      <span className="text-slate-400">
                        Ticket capacity
                      </span>
                      <span className="font-medium text-slate-300">
                        {progress.toFixed(1)}%
                      </span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-slate-800">
                      <div
                        className="h-full rounded-full bg-indigo-500 transition-all"
                        style={{ width: `${progress}%` }}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-3 text-xs text-slate-400 sm:grid-cols-3">
                    <div className="flex items-center gap-2">
                      <Clock3 className="h-4 w-4 shrink-0" />
                      <span>
                        Sales close:{" "}
                        {round.status === "SALES_OPEN" && remaining
                          ? `${remaining} remaining`
                          : formatDate(round.salesClosesAt)}
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      <Activity className="h-4 w-4 shrink-0" />
                      <span>
                        Draws recorded: {round.drawCount}
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      <Trophy className="h-4 w-4 shrink-0" />
                      <span>
                        {round.prizeRanks.length} prize ranks
                      </span>
                    </div>
                  </div>

                  {round.prizeRanks.length > 0 && (
                    <div className="rounded-xl border border-white/5 bg-slate-950/50 p-3">
                      <p className="mb-2 text-xs font-semibold text-slate-300">
                        Prize rank snapshot
                      </p>

                      <div className="flex flex-wrap gap-2">
                        {round.prizeRanks.map((rank) => (
                          <span
                            key={rank.id}
                            className="rounded-lg border border-white/10 bg-white/5 px-2.5 py-1.5 text-xs text-slate-300"
                          >
                            {rank.name}: {rank.allocationPct}%
                            {Number(rank.carryForwardAmount) > 0 && (
                              <span className="ml-1 text-emerald-400">
                                +{formatMoney(rank.carryForwardAmount)} ETB
                              </span>
                            )}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="flex flex-wrap gap-x-5 gap-y-1 border-t border-white/5 pt-3 text-[11px] text-slate-500">
                    <span>
                      Sales opened: {formatDate(round.salesOpensAt)}
                    </span>
                    <span>
                      Drawing started: {formatDate(round.drawStartedAt)}
                    </span>
                    <span>
                      Completed: {formatDate(round.completedAt)}
                    </span>
                  </div>
                </article>
              );
            })}
          </div>
        )}

        <div className="flex flex-col gap-3 border-t border-white/10 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-xs text-slate-500">
            Page {pagination.page} of {Math.max(1, pagination.pages)}
            {" · "}
            {pagination.total} rounds
          </p>

          <div className="flex gap-2">
            <button
              type="button"
              onClick={() =>
                void loadRounds(pagination.page - 1)
              }
              disabled={loading || pagination.page <= 1}
              className="inline-flex items-center gap-1 rounded-lg border border-white/10 px-3 py-2 text-xs text-slate-300 hover:bg-white/5 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <ChevronLeft className="h-4 w-4" />
              Previous
            </button>

            <button
              type="button"
              onClick={() =>
                void loadRounds(pagination.page + 1)
              }
              disabled={
                loading ||
                pagination.page >= pagination.pages
              }
              className="inline-flex items-center gap-1 rounded-lg border border-white/10 px-3 py-2 text-xs text-slate-300 hover:bg-white/5 disabled:cursor-not-allowed disabled:opacity-40"
            >
              Next
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
