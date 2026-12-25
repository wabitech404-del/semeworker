"use client";

import {
  useCallback,
  useEffect,
  useState,
  
} from "react";

import {
  CalendarDays,
  CheckCircle2,
  Gift,
  Loader2,
  Plus,
  RefreshCw,
  Save,
  Trophy,
  Users,
  Wallet,
  XCircle,
} from "lucide-react";

type Period = "TODAY" | "WEEK" | "MONTH" | "ALL_TIME";

type RewardConfig = {
  id?: string;
  rank: number;
  rewardAmount: string;
  isActive: boolean;
};

type Standing = {
  rank: number;
  userId: string;
  username: string | null;
  firstName: string | null;
  lastName: string | null;
  totalPrizeAmount: string;
  winningCardCount: number;
};

type Payout = {
  id: string;
  userId: string;
  username: string | null;
  firstName: string | null;
  lastName: string | null;
  rank: number;
  rewardAmount: string;
  status: "PENDING" | "PAID" | "FAILED" | "CANCELLED";
  paidAt: string | null;
  failureReason: string | null;
};

type LeaderboardResponse = {
  period: Period;
  periodStart: string;
  standings: Standing[];
  totalPlayers: number;
  rewardConfigs: RewardConfig[];
  payouts: Payout[];
  permissions: {
    canConfigure: boolean;
    canProcess: boolean;
  };
  serverTime: string;
};

const PERIODS: {
  value: Period;
  label: string;
}[] = [
  { value: "TODAY", label: "Today" },
  { value: "WEEK", label: "This week" },
  { value: "MONTH", label: "This month" },
  { value: "ALL_TIME", label: "All time" },
];

function formatETB(value: string | number) {
  return `${Number(value).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })} ETB`;
}

function playerName(player: {
  username: string | null;
  firstName: string | null;
  lastName: string | null;
}) {
  const name = [
    player.firstName,
    player.lastName,
  ]
    .filter(Boolean)
    .join(" ")
    .trim();

  if (name) return name;

  if (player.username) return `@${player.username}`;

  return "Unknown player";
}

function statusClass(status: Payout["status"]) {
  switch (status) {
    case "PAID":
      return "bg-emerald-500/10 text-emerald-400";
    case "FAILED":
      return "bg-red-500/10 text-red-400";
    case "CANCELLED":
      return "bg-zinc-500/10 text-zinc-400";
    default:
      return "bg-amber-500/10 text-amber-400";
  }
}

export default function LeaderboardsPage() {
  const [period, setPeriod] = useState<Period>("TODAY");

  const [data, setData] = useState<LeaderboardResponse | null>(null);
  const [rewards, setRewards] = useState<RewardConfig[]>([]);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [processing, setProcessing] = useState(false);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const fetchData = useCallback(async () => {
    setLoading(true);
    setError("");
    setSuccess("");

    try {
      const response = await fetch(
        `/api/admin/leaderboards?period=${period}`,
        {
          method: "GET",
          cache: "no-store",
        },
      );

      const result = await response.json();

      if (!response.ok) {
        throw new Error(
          result.error || "Unable to load leaderboard.",
        );
      }

      const payload = result as LeaderboardResponse;

      setData(payload);
      setRewards(payload.rewardConfigs);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to load leaderboard.",
      );
    } finally {
      setLoading(false);
    }
  }, [period]);

useEffect(() => {
  let cancelled = false;

  async function loadLeaderboard() {
    setLoading(true);
    setError("");

    try {
      const response = await fetch(
        `/api/admin/leaderboards?period=${period}`,
        {
          method: "GET",
          cache: "no-store",
        },
      );

      const result = await response.json();

      if (!response.ok) {
        throw new Error(
          result.error || "Unable to load leaderboard.",
        );
      }

      if (cancelled) return;

      const payload = result as LeaderboardResponse;

      setData(payload);
      setRewards(payload.rewardConfigs);
    } catch (err) {
      if (!cancelled) {
        setError(
          err instanceof Error
            ? err.message
            : "Unable to load leaderboard.",
        );
      }
    } finally {
      if (!cancelled) {
        setLoading(false);
      }
    }
  }

  void loadLeaderboard();

  return () => {
    cancelled = true;
  };
}, [period]);

  function updateReward(
    rank: number,
    changes: Partial<RewardConfig>,
  ) {
    setRewards((current) =>
      current.map((reward) =>
        reward.rank === rank
          ? { ...reward, ...changes }
          : reward,
      ),
    );
  }

  function addReward() {
    const nextRank =
      rewards.length > 0
        ? Math.max(...rewards.map((reward) => reward.rank)) + 1
        : 1;

    if (nextRank > 100) {
      setError("You can configure rewards up to rank 100.");
      return;
    }

    setRewards((current) => [
      ...current,
      {
        rank: nextRank,
        rewardAmount: "10.00",
        isActive: true,
      },
    ]);
  }

  function removeReward(rank: number) {
    setRewards((current) =>
      current.filter((reward) => reward.rank !== rank),
    );
  }

  async function saveRewards() {
    if (!data?.permissions.canConfigure) return;

    setSaving(true);
    setError("");
    setSuccess("");

    try {
      const response = await fetch("/api/admin/leaderboards", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          period,
          rewards: rewards.map((reward) => ({
            rank: reward.rank,
            rewardAmount: reward.rewardAmount,
            isActive: reward.isActive,
          })),
        }),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(
          result.error || "Unable to save reward settings.",
        );
      }

      setSuccess("Leaderboard reward settings saved.");
      await fetchData();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to save reward settings.",
      );
    } finally {
      setSaving(false);
    }
  }

  async function processPayouts() {
    if (!data?.permissions.canProcess) return;

    const confirmed = window.confirm(
      `Prepare and process ${period.toLowerCase()} leaderboard rewards? This will credit eligible players' Main Wallets.`,
    );

    if (!confirmed) return;

    setProcessing(true);
    setError("");
    setSuccess("");

    try {
      const response = await fetch("/api/admin/leaderboards", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ period }),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(
          result.error || "Unable to process leaderboard rewards.",
        );
      }

      const summary = result.result;

      setSuccess(
        `Processing completed. Paid this run: ${summary.paidThisRun}. Failed this run: ${summary.failedThisRun}. Pending: ${summary.pendingCount}.`,
      );

      await fetchData();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to process leaderboard rewards.",
      );
    } finally {
      setProcessing(false);
    }
  }

  const payouts = data?.payouts ?? [];
  const paidPayouts = payouts.filter(
    (payout) => payout.status === "PAID",
  );
  const pendingPayouts = payouts.filter(
    (payout) => payout.status === "PENDING",
  );
  const failedPayouts = payouts.filter(
    (payout) => payout.status === "FAILED",
  );

  const totalPaid = paidPayouts.reduce(
    (sum, payout) => sum + Number(payout.rewardAmount),
    0,
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <Trophy className="h-6 w-6 text-amber-400" />
            <h1 className="text-2xl font-bold text-white">
              Leaderboards
            </h1>
          </div>

          <p className="mt-1 text-sm text-zinc-400">
            Rankings, reward configuration, and payout management.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void fetchData()}
          disabled={loading}
          className="inline-flex items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/5 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-white/10 disabled:opacity-50"
        >
          <RefreshCw
            className={`h-4 w-4 ${loading ? "animate-spin" : ""}`}
          />
          Refresh
        </button>
      </div>

      <div className="flex flex-wrap gap-2">
        {PERIODS.map((item) => (
          <button
            key={item.value}
            type="button"
            onClick={() => setPeriod(item.value)}
            className={`rounded-xl px-4 py-2 text-sm font-medium transition ${
              period === item.value
                ? "bg-amber-400 text-black"
                : "border border-white/10 bg-white/5 text-zinc-300 hover:bg-white/10"
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {error && (
        <div className="flex items-start gap-2 rounded-xl border border-red-500/20 bg-red-500/10 p-4 text-sm text-red-300">
          <XCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {success && (
        <div className="flex items-start gap-2 rounded-xl border border-emerald-500/20 bg-emerald-500/10 p-4 text-sm text-emerald-300">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{success}</span>
        </div>
      )}

      {loading && !data ? (
        <div className="flex min-h-64 items-center justify-center">
          <Loader2 className="h-7 w-7 animate-spin text-amber-400" />
        </div>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard
              icon={<Users className="h-5 w-5" />}
              label="Players ranked"
              value={(data?.totalPlayers ?? 0).toLocaleString()}
            />
            <StatCard
              icon={<Trophy className="h-5 w-5" />}
              label="Reward recipients"
              value={payouts.length.toLocaleString()}
            />
            <StatCard
              icon={<Wallet className="h-5 w-5" />}
              label="Rewards paid"
              value={formatETB(totalPaid)}
            />
            <StatCard
              icon={<CalendarDays className="h-5 w-5" />}
              label="Pending / failed"
              value={`${pendingPayouts.length} / ${failedPayouts.length}`}
            />
          </div>

          <section className="rounded-2xl border border-white/10 bg-zinc-900/70">
            <div className="flex flex-col gap-3 border-b border-white/10 p-5 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="flex items-center gap-2 font-semibold text-white">
                  <Gift className="h-5 w-5 text-amber-400" />
                  Reward configuration
                </h2>
                <p className="mt-1 text-xs text-zinc-400">
                  Configure the ETB reward for each competition rank.
                  Rewards are credited to Main Wallets.
                </p>
              </div>

              {data?.permissions.canConfigure && (
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={addReward}
                    className="inline-flex items-center gap-2 rounded-xl border border-white/10 px-3 py-2 text-sm text-zinc-200 hover:bg-white/5"
                  >
                    <Plus className="h-4 w-4" />
                    Add rank
                  </button>

                  <button
                    type="button"
                    onClick={() => void saveRewards()}
                    disabled={saving}
                    className="inline-flex items-center gap-2 rounded-xl bg-amber-400 px-4 py-2 text-sm font-semibold text-black hover:bg-amber-300 disabled:opacity-50"
                  >
                    {saving ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Save className="h-4 w-4" />
                    )}
                    Save
                  </button>
                </div>
              )}
            </div>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[540px] text-left text-sm">
                <thead className="bg-white/[0.03] text-xs uppercase text-zinc-500">
                  <tr>
                    <th className="px-5 py-3">Rank</th>
                    <th className="px-5 py-3">Reward (ETB)</th>
                    <th className="px-5 py-3">Status</th>
                    {data?.permissions.canConfigure && (
                      <th className="px-5 py-3 text-right">Action</th>
                    )}
                  </tr>
                </thead>

                <tbody className="divide-y divide-white/5">
                  {rewards.length === 0 ? (
                    <tr>
                      <td
                        colSpan={
                          data?.permissions.canConfigure ? 4 : 3
                        }
                        className="px-5 py-8 text-center text-zinc-500"
                      >
                        No reward ranks configured for this period.
                      </td>
                    </tr>
                  ) : (
                    rewards.map((reward) => (
                      <tr key={reward.rank}>
                        <td className="px-5 py-3 font-semibold text-white">
                          #{reward.rank}
                        </td>

                        <td className="px-5 py-3">
                          {data?.permissions.canConfigure ? (
                            <input
                              type="number"
                              min="0.01"
                              step="0.01"
                              value={reward.rewardAmount}
                              onChange={(event) =>
                                updateReward(reward.rank, {
                                  rewardAmount: event.target.value,
                                })
                              }
                              className="w-36 rounded-lg border border-white/10 bg-black/30 px-3 py-2 text-white outline-none focus:border-amber-400"
                            />
                          ) : (
                            <span className="text-zinc-200">
                              {formatETB(reward.rewardAmount)}
                            </span>
                          )}
                        </td>

                        <td className="px-5 py-3">
                          {data?.permissions.canConfigure ? (
                            <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-zinc-300">
                              <input
                                type="checkbox"
                                checked={reward.isActive}
                                onChange={(event) =>
                                  updateReward(reward.rank, {
                                    isActive: event.target.checked,
                                  })
                                }
                                className="h-4 w-4 accent-amber-400"
                              />
                              {reward.isActive ? "Active" : "Inactive"}
                            </label>
                          ) : (
                            <span
                              className={
                                reward.isActive
                                  ? "text-emerald-400"
                                  : "text-zinc-500"
                              }
                            >
                              {reward.isActive ? "Active" : "Inactive"}
                            </span>
                          )}
                        </td>

                        {data?.permissions.canConfigure && (
                          <td className="px-5 py-3 text-right">
                            <button
                              type="button"
                              onClick={() => removeReward(reward.rank)}
                              className="text-xs text-red-400 hover:text-red-300"
                            >
                              Remove
                            </button>
                          </td>
                        )}
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {!data?.permissions.canConfigure && (
              <p className="border-t border-white/10 px-5 py-3 text-xs text-zinc-500">
                Only the Owner can modify leaderboard reward settings.
              </p>
            )}
          </section>

          <section className="rounded-2xl border border-white/10 bg-zinc-900/70">
            <div className="flex flex-col gap-3 border-b border-white/10 p-5 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="font-semibold text-white">
                  Leaderboard standings
                </h2>
                <p className="mt-1 text-xs text-zinc-400">
                  Players are ranked by total prizes won, then winning
                  card count. Equal results share the same rank.
                </p>
              </div>

              <span className="text-xs text-zinc-500">
                {data?.totalPlayers ?? 0} total players
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[650px] text-left text-sm">
                <thead className="bg-white/[0.03] text-xs uppercase text-zinc-500">
                  <tr>
                    <th className="px-5 py-3">Rank</th>
                    <th className="px-5 py-3">Player</th>
                    <th className="px-5 py-3">Prize total</th>
                    <th className="px-5 py-3">Winning cards</th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-white/5">
                  {(data?.standings ?? []).length === 0 ? (
                    <tr>
                      <td
                        colSpan={4}
                        className="px-5 py-8 text-center text-zinc-500"
                      >
                        No leaderboard results for this period yet.
                      </td>
                    </tr>
                  ) : (
                    data?.standings.map((standing) => (
                      <tr key={standing.userId}>
                        <td className="px-5 py-3 font-bold text-amber-400">
                          #{standing.rank}
                        </td>
                        <td className="px-5 py-3 text-white">
                          {playerName(standing)}
                        </td>
                        <td className="px-5 py-3 text-zinc-200">
                          {formatETB(standing.totalPrizeAmount)}
                        </td>
                        <td className="px-5 py-3 text-zinc-300">
                          {standing.winningCardCount}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>

          <section className="rounded-2xl border border-white/10 bg-zinc-900/70">
            <div className="flex flex-col gap-3 border-b border-white/10 p-5 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="font-semibold text-white">
                  Reward payouts
                </h2>
                <p className="mt-1 text-xs text-zinc-400">
                  Payouts are recorded individually and can be retried
                  safely when a previous attempt fails.
                </p>
              </div>

              {data?.permissions.canProcess && (
                <button
                  type="button"
                  onClick={() => void processPayouts()}
                  disabled={processing || loading}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-400 disabled:opacity-50"
                >
                  {processing ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Wallet className="h-4 w-4" />
                  )}
                  Prepare / process payouts
                </button>
              )}
            </div>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px] text-left text-sm">
                <thead className="bg-white/[0.03] text-xs uppercase text-zinc-500">
                  <tr>
                    <th className="px-5 py-3">Player</th>
                    <th className="px-5 py-3">Rank</th>
                    <th className="px-5 py-3">Reward</th>
                    <th className="px-5 py-3">Status</th>
                    <th className="px-5 py-3">Paid at</th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-white/5">
                  {payouts.length === 0 ? (
                    <tr>
                      <td
                        colSpan={5}
                        className="px-5 py-8 text-center text-zinc-500"
                      >
                        No payout records for this period. Use
                        Prepare / process payouts when the period is
                        ready.
                      </td>
                    </tr>
                  ) : (
                    payouts.map((payout) => (
                      <tr key={payout.id}>
                        <td className="px-5 py-3 text-white">
                          {playerName(payout)}
                          {payout.failureReason && (
                            <p className="mt-1 max-w-xs text-xs text-red-400">
                              {payout.failureReason}
                            </p>
                          )}
                        </td>

                        <td className="px-5 py-3 text-amber-400">
                          #{payout.rank}
                        </td>

                        <td className="px-5 py-3 text-zinc-200">
                          {formatETB(payout.rewardAmount)}
                        </td>

                        <td className="px-5 py-3">
                          <span
                            className={`rounded-full px-2.5 py-1 text-xs font-medium ${statusClass(
                              payout.status,
                            )}`}
                          >
                            {payout.status}
                          </span>
                        </td>

                        <td className="px-5 py-3 text-xs text-zinc-400">
                          {payout.paidAt
                            ? new Date(payout.paidAt).toLocaleString()
                            : "—"}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {!data?.permissions.canProcess && (
              <p className="border-t border-white/10 px-5 py-3 text-xs text-zinc-500">
                Payout processing is restricted to the Owner and
                Finance Admin.
              </p>
            )}
          </section>
        </>
      )}
    </div>
  );
}

function StatCard({
  icon,
  label,
  value,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
}) {
  return (
    <div className="rounded-2xl border border-white/10 bg-zinc-900/70 p-5">
      <div className="flex items-center justify-between">
        <span className="text-sm text-zinc-400">{label}</span>
        <span className="text-amber-400">{icon}</span>
      </div>
      <p className="mt-3 text-xl font-bold text-white">{value}</p>
    </div>
  );
}