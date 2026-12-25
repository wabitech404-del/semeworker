
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Activity,
  ArrowDownToLine,
  ArrowUpFromLine,
  Award,
  BarChart3,
  CalendarDays,
  CheckCircle2,
  Clock3,
  Coins,
  CreditCard,
  Gift,
  RefreshCw,
  TrendingUp,
  Users,
  Wallet,
} from "lucide-react";

type AmountCount = {
  amount: string;
  count: number;
};

type ReportsData = {
  range: {
    from: string;
    to: string;
    days: number;
  };
  finance: {
    approvedDeposits: AmountCount;
    paidWithdrawals: AmountCount;
    cardSales: {
      amount: string;
      cardsSold: number;
    };
    prizePayouts: AmountCount;
    referralRewards: AmountCount;
    promoRewards: AmountCount;
    leaderboardRewards: AmountCount;
  };
  players: {
    registrations: number;
    byStatus: Record<string, number>;
  };
  deposits: {
    byStatus: Record<string, number>;
  };
  withdrawals: {
    byStatus: Record<string, number>;
  };
  game: {
    rounds: number;
    roundsByStatus: Record<string, number>;
    confirmedDraws: number;
    cardsSold: number;
  };
  prizes: {
    totalAmount: string;
    totalResults: number;
  };
  carryForwards: {
    byStatus: Record<string, number>;
    amountsByStatus: Record<string, string>;
  };
  referrals: {
    total: number;
    byStatus: Record<string, number>;
  };
  promotions: {
    totalRedemptions: number;
    byStatus: Record<string, number>;
    rewardedAmount: string;
  };
};

const inputClass =
  "h-10 rounded-xl border border-white/10 bg-[#111827] px-3 text-sm text-white outline-none transition focus:border-cyan-500/60";

function getDateString(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

function getDefaultDates() {
  const today = new Date();
  const start = new Date(today);

  start.setDate(start.getDate() - 29);

  return {
    from: getDateString(start),
    to: getDateString(today),
  };
}

function formatETB(value: string | number | null | undefined) {
  const amount = Number(value ?? 0);

  return `ETB ${amount.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function formatNumber(value: number | undefined) {
  return (value ?? 0).toLocaleString("en-US");
}

function formatStatus(value: string) {
  return value
    .toLowerCase()
    .split("_")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

function MetricCard({
  title,
  value,
  subtitle,
  icon: Icon,
  accent = "cyan",
}: {
  title: string;
  value: string;
  subtitle: string;
  icon: typeof Wallet;
  accent?: "cyan" | "emerald" | "amber" | "rose" | "violet";
}) {
  const accents = {
    cyan: "bg-cyan-500/10 text-cyan-400",
    emerald: "bg-emerald-500/10 text-emerald-400",
    amber: "bg-amber-500/10 text-amber-400",
    rose: "bg-rose-500/10 text-rose-400",
    violet: "bg-violet-500/10 text-violet-400",
  };

  return (
    <div className="rounded-2xl border border-white/[0.07] bg-[#111827] p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm text-slate-400">{title}</p>
          <p className="mt-3 break-words text-xl font-bold tracking-tight text-white sm:text-2xl">
            {value}
          </p>
          <p className="mt-2 text-xs text-slate-500">{subtitle}</p>
        </div>

        <div className={`rounded-xl p-3 ${accents[accent]}`}>
          <Icon size={21} />
        </div>
      </div>
    </div>
  );
}

function ReportPanel({
  title,
  description,
  icon: Icon,
  children,
}: {
  title: string;
  description?: string;
  icon: typeof Activity;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-2xl border border-white/[0.07] bg-[#111827] p-5">
      <div className="mb-5 flex items-start gap-3">
        <div className="rounded-xl bg-white/[0.05] p-2.5 text-slate-300">
          <Icon size={19} />
        </div>
        <div>
          <h2 className="font-semibold text-white">{title}</h2>
          {description && (
            <p className="mt-1 text-xs text-slate-500">{description}</p>
          )}
        </div>
      </div>

      {children}
    </section>
  );
}

function Breakdown({
  data,
  emptyMessage = "No records for this period",
}: {
  data: Record<string, number>;
  emptyMessage?: string;
}) {
  const entries = Object.entries(data).sort((a, b) => b[1] - a[1]);
  const maximum = Math.max(...entries.map(([, value]) => value), 1);

  if (entries.length === 0) {
    return (
      <p className="rounded-xl border border-dashed border-white/10 px-4 py-6 text-center text-sm text-slate-500">
        {emptyMessage}
      </p>
    );
  }

  return (
    <div className="space-y-4">
      {entries.map(([status, count]) => (
        <div key={status}>
          <div className="mb-2 flex items-center justify-between gap-3 text-sm">
            <span className="text-slate-300">{formatStatus(status)}</span>
            <span className="font-semibold tabular-nums text-white">
              {formatNumber(count)}
            </span>
          </div>

          <div className="h-2 overflow-hidden rounded-full bg-white/[0.06]">
            <div
              className="h-full rounded-full bg-cyan-500 transition-all"
              style={{ width: `${(count / maximum) * 100}%` }}
            />
          </div>
        </div>
      ))}
    </div>
  );
}

function AmountBreakdown({
  data,
}: {
  data: Record<string, string>;
}) {
  const entries = Object.entries(data);

  if (entries.length === 0) {
    return (
      <p className="rounded-xl border border-dashed border-white/10 px-4 py-6 text-center text-sm text-slate-500">
        No carry-forward amounts for this period
      </p>
    );
  }

  return (
    <div className="space-y-3">
      {entries.map(([status, amount]) => (
        <div
          key={status}
          className="flex items-center justify-between gap-3 rounded-xl bg-white/[0.03] px-4 py-3"
        >
          <span className="text-sm text-slate-300">
            {formatStatus(status)}
          </span>
          <span className="text-sm font-semibold text-white">
            {formatETB(amount)}
          </span>
        </div>
      ))}
    </div>
  );
}

export default function ReportsPage() {
  const defaults = useMemo(() => getDefaultDates(), []);

  const [from, setFrom] = useState(defaults.from);
  const [to, setTo] = useState(defaults.to);
  const [reports, setReports] = useState<ReportsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");


const [refreshKey, setRefreshKey] = useState(0);

const fetchReports = useCallback(async (): Promise<ReportsData> => {
  const params = new URLSearchParams({
    from,
    to,
  });

  const response = await fetch(`/api/admin/reports?${params.toString()}`, {
    method: "GET",
    cache: "no-store",
  });

  const result = await response.json();

  if (!response.ok) {
    throw new Error(result.error || "Failed to load reports.");
  }

  return result as ReportsData;
}, [from, to]);

useEffect(() => {
  let active = true;

  fetchReports()
    .then((result) => {
      if (!active) return;

      setReports(result);
      setError("");
    })
    .catch((err: unknown) => {
      if (!active) return;

      setError(
        err instanceof Error ? err.message : "Something went wrong.",
      );
    })
    .finally(() => {
      if (active) {
        setLoading(false);
      }
    });

  return () => {
    active = false;
  };
}, [fetchReports, refreshKey]);


  const applyPreset = (days: number) => {
    const end = new Date();
    const start = new Date(end);

    start.setDate(start.getDate() - (days - 1));

    setFrom(getDateString(start));
    setTo(getDateString(end));
    setLoading(true);
  };

  const refresh = () => {
    setLoading(true);
    setRefreshKey((current) => current + 1);
  };

  const finance = reports?.finance;

  const totalRewards =
    Number(finance?.prizePayouts.amount ?? 0) +
    Number(finance?.referralRewards.amount ?? 0) +
    Number(finance?.promoRewards.amount ?? 0) +
    Number(finance?.leaderboardRewards.amount ?? 0);

  const netCashMovement =
    Number(finance?.approvedDeposits.amount ?? 0) -
    Number(finance?.paidWithdrawals.amount ?? 0);

  return (
    <div className="min-h-screen space-y-6 bg-[#0b1120] p-4 text-white sm:p-6 lg:p-8">
      {/* Page heading */}
      <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
        <div>
          <div className="mb-2 flex items-center gap-2 text-sm text-cyan-400">
            <BarChart3 size={16} />
            <span>Administration</span>
            <span className="text-slate-600">/</span>
            <span className="text-slate-400">Reports</span>
          </div>

          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
            Reports & Analytics
          </h1>
          <p className="mt-2 text-sm text-slate-400">
            Financial performance, player activity, and game statistics.
          </p>
        </div>

        <button
          type="button"
          onClick={refresh}
          disabled={loading}
          className="inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/[0.05] px-4 text-sm font-medium text-slate-200 transition hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <RefreshCw size={16} className={loading ? "animate-spin" : ""} />
          Refresh reports
        </button>
      </div>

      {/* Date filters */}
      <div className="rounded-2xl border border-white/[0.07] bg-[#111827] p-4 sm:p-5">
        <div className="mb-4 flex items-center gap-2">
          <CalendarDays size={18} className="text-cyan-400" />
          <h2 className="text-sm font-semibold">Report period</h2>
        </div>

        <div className="flex flex-col gap-4 xl:flex-row xl:items-end xl:justify-between">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="flex flex-col gap-2 text-xs text-slate-400">
              From
              <input
                type="date"
                value={from}
                max={to}
                onChange={(event) => {
                  setFrom(event.target.value);
                  setLoading(true);
                }}
                className={inputClass}
              />
            </label>

            <label className="flex flex-col gap-2 text-xs text-slate-400">
              To
              <input
                type="date"
                value={to}
                min={from}
                max={getDateString(new Date())}
                onChange={(event) => {
                  setTo(event.target.value);
                  setLoading(true);
                }}
                className={inputClass}
              />
            </label>
          </div>

          <div className="flex flex-wrap gap-2">
            {[
              { label: "7 days", days: 7 },
              { label: "30 days", days: 30 },
              { label: "90 days", days: 90 },
              { label: "365 days", days: 365 },
            ].map((preset) => (
              <button
                key={preset.days}
                type="button"
                onClick={() => applyPreset(preset.days)}
                className="rounded-lg border border-white/10 bg-white/[0.04] px-3 py-2 text-xs font-medium text-slate-300 transition hover:border-cyan-500/40 hover:bg-cyan-500/10 hover:text-cyan-300"
              >
                {preset.label}
              </button>
            ))}
          </div>
        </div>

        {reports && (
          <p className="mt-4 text-xs text-slate-500">
            Showing {reports.range.from} to {reports.range.to} ·{" "}
            {reports.range.days} days
          </p>
        )}
      </div>

      {/* Error */}
      {error && (
        <div className="flex flex-col gap-3 rounded-xl border border-rose-500/20 bg-rose-500/[0.07] p-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm text-rose-300">{error}</p>
          <button
            type="button"
            onClick={refresh}
            className="text-sm font-semibold text-rose-200 hover:text-white"
          >
            Try again
          </button>
        </div>
      )}

      {/* Loading */}
      {loading && !reports && (
        <div className="rounded-2xl border border-white/[0.07] bg-[#111827] px-5 py-16 text-center">
          <RefreshCw size={26} className="mx-auto animate-spin text-cyan-400" />
          <p className="mt-4 text-sm text-slate-400">
            Loading report data...
          </p>
        </div>
      )}

      {reports && (
        <>
          {/* Financial overview */}
          <div>
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h2 className="font-semibold text-white">Financial overview</h2>
                <p className="mt-1 text-xs text-slate-500">
                  Posted financial activity within the selected period
                </p>
              </div>
              {loading && (
                <span className="text-xs text-cyan-400">Updating...</span>
              )}
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <MetricCard
                title="Approved deposits"
                value={formatETB(finance?.approvedDeposits.amount)}
                subtitle={`${formatNumber(finance?.approvedDeposits.count)} approved deposits`}
                icon={ArrowDownToLine}
                accent="emerald"
              />

              <MetricCard
                title="Paid withdrawals"
                value={formatETB(finance?.paidWithdrawals.amount)}
                subtitle={`${formatNumber(finance?.paidWithdrawals.count)} paid withdrawals`}
                icon={ArrowUpFromLine}
                accent="amber"
              />

              <MetricCard
                title="Card sales"
                value={formatETB(finance?.cardSales.amount)}
                subtitle={`${formatNumber(finance?.cardSales.cardsSold)} cards sold`}
                icon={CreditCard}
                accent="cyan"
              />

              <MetricCard
                title="Total rewards"
                value={formatETB(totalRewards)}
                subtitle="Prizes, referrals, promos and leaderboard"
                icon={Award}
                accent="violet"
              />
            </div>
          </div>

          {/* Financial details */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <ReportPanel
              title="Financial activity"
              description="Amounts recorded during this report period"
              icon={Wallet}
            >
              <div className="space-y-3">
                {[
                  {
                    label: "Approved deposits",
                    amount: finance?.approvedDeposits.amount,
                    count: finance?.approvedDeposits.count,
                  },
                  {
                    label: "Paid withdrawals",
                    amount: finance?.paidWithdrawals.amount,
                    count: finance?.paidWithdrawals.count,
                  },
                  {
                    label: "Card sales",
                    amount: finance?.cardSales.amount,
                    count: finance?.cardSales.cardsSold,
                  },
                  {
                    label: "Prize payouts",
                    amount: finance?.prizePayouts.amount,
                    count: finance?.prizePayouts.count,
                  },
                  {
                    label: "Referral rewards",
                    amount: finance?.referralRewards.amount,
                    count: finance?.referralRewards.count,
                  },
                  {
                    label: "Promo rewards",
                    amount: finance?.promoRewards.amount,
                    count: finance?.promoRewards.count,
                  },
                  {
                    label: "Leaderboard rewards",
                    amount: finance?.leaderboardRewards.amount,
                    count: finance?.leaderboardRewards.count,
                  },
                ].map((item) => (
                  <div
                    key={item.label}
                    className="flex items-center justify-between gap-3 border-b border-white/[0.05] pb-3 last:border-0 last:pb-0"
                  >
                    <div>
                      <p className="text-sm text-slate-300">{item.label}</p>
                      <p className="mt-1 text-xs text-slate-500">
                        {formatNumber(item.count)} records
                      </p>
                    </div>
                    <p className="text-sm font-semibold tabular-nums text-white">
                      {formatETB(item.amount)}
                    </p>
                  </div>
                ))}
              </div>
            </ReportPanel>

            <ReportPanel
              title="Cash movement"
              description="Deposits less completed withdrawals"
              icon={TrendingUp}
            >
              <div className="rounded-xl bg-white/[0.03] p-4">
                <p className="text-sm text-slate-400">
                  Net deposit movement
                </p>
                <p className="mt-2 text-2xl font-bold text-white">
                  {formatETB(netCashMovement)}
                </p>
                <p className="mt-2 text-xs text-slate-500">
                  Approved deposits minus paid withdrawals. This is not a
                  measure of available cash or profit.
                </p>
              </div>

              <div className="mt-4 grid grid-cols-2 gap-3">
                <div className="rounded-xl border border-emerald-500/10 bg-emerald-500/[0.05] p-4">
                  <p className="text-xs text-slate-400">Money received</p>
                  <p className="mt-2 break-words font-semibold text-emerald-400">
                    {formatETB(finance?.approvedDeposits.amount)}
                  </p>
                </div>

                <div className="rounded-xl border border-amber-500/10 bg-amber-500/[0.05] p-4">
                  <p className="text-xs text-slate-400">Money paid out</p>
                  <p className="mt-2 break-words font-semibold text-amber-400">
                    {formatETB(finance?.paidWithdrawals.amount)}
                  </p>
                </div>
              </div>
            </ReportPanel>
          </div>

          {/* Players and payment statuses */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            <ReportPanel
              title="Player registrations"
              description="New registrations during this period"
              icon={Users}
            >
              <div className="mb-5">
                <p className="text-3xl font-bold text-white">
                  {formatNumber(reports.players.registrations)}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Registered players
                </p>
              </div>
              <Breakdown data={reports.players.byStatus} />
              <p className="mt-3 text-xs text-slate-500">
                Status breakdown applies to players registered in this period.
              </p>
            </ReportPanel>

            <ReportPanel
              title="Deposit statuses"
              description="Deposit requests by status"
              icon={ArrowDownToLine}
            >
              <Breakdown data={reports.deposits.byStatus} />
            </ReportPanel>

            <ReportPanel
              title="Withdrawal statuses"
              description="Withdrawal requests by status"
              icon={ArrowUpFromLine}
            >
              <Breakdown data={reports.withdrawals.byStatus} />
            </ReportPanel>
          </div>

          {/* Game activity */}
          <div>
            <div className="mb-4">
              <h2 className="font-semibold text-white">Game activity</h2>
              <p className="mt-1 text-xs text-slate-500">
                Round activity and player participation
              </p>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <MetricCard
                title="Total rounds"
                value={formatNumber(reports.game.rounds)}
                subtitle="Rounds created in this period"
                icon={Activity}
                accent="cyan"
              />

              <MetricCard
                title="Confirmed draws"
                value={formatNumber(reports.game.confirmedDraws)}
                subtitle="Confirmed numbers drawn"
                icon={CheckCircle2}
                accent="emerald"
              />

              <MetricCard
                title="Cards sold"
                value={formatNumber(reports.game.cardsSold)}
                subtitle="Purchased Bingo cards"
                icon={CreditCard}
                accent="violet"
              />

              <MetricCard
                title="Completed rounds"
                value={formatNumber(
                  reports.game.roundsByStatus.COMPLETED ?? 0,
                )}
                subtitle="Rounds with completed status"
                icon={Clock3}
                accent="amber"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <ReportPanel
              title="Round statuses"
              description="Rounds grouped by their current recorded status"
              icon={Activity}
            >
              <Breakdown data={reports.game.roundsByStatus} />
            </ReportPanel>

            <ReportPanel
              title="Prize payouts"
              description="Prize results linked to posted financial operations"
              icon={Award}
            >
              <div className="rounded-xl bg-white/[0.03] p-4">
                <p className="text-xs text-slate-400">Total prize amount</p>
                <p className="mt-2 text-2xl font-bold text-white">
                  {formatETB(reports.prizes.totalAmount)}
                </p>
                <p className="mt-2 text-xs text-slate-500">
                  {formatNumber(reports.prizes.totalResults)} prize results
                </p>
              </div>
            </ReportPanel>
          </div>

          {/* Rewards and growth */}
          <div>
            <div className="mb-4">
              <h2 className="font-semibold text-white">
                Rewards & player growth
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                Carry-forwards, referrals, and promotional activity
              </p>
            </div>

            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              <ReportPanel
                title="Carry-forwards"
                description="Carry-forward records grouped by status"
                icon={Coins}
              >
                <h3 className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Record counts
                </h3>
                <Breakdown data={reports.carryForwards.byStatus} />

                <h3 className="mb-3 mt-6 text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Amounts by status
                </h3>
                <AmountBreakdown
                  data={reports.carryForwards.amountsByStatus}
                />
              </ReportPanel>

              <ReportPanel
                title="Referral activity"
                description="Referral records created during this period"
                icon={Users}
              >
                <div className="mb-5 rounded-xl bg-white/[0.03] p-4">
                  <p className="text-xs text-slate-400">Total referrals</p>
                  <p className="mt-2 text-2xl font-bold text-white">
                    {formatNumber(reports.referrals.total)}
                  </p>
                </div>
                <Breakdown data={reports.referrals.byStatus} />
              </ReportPanel>

              <ReportPanel
                title="Promotional activity"
                description="Promo-code redemption statistics"
                icon={Gift}
              >
                <div className="mb-5 grid grid-cols-2 gap-3">
                  <div className="rounded-xl bg-white/[0.03] p-4">
                    <p className="text-xs text-slate-400">Redemptions</p>
                    <p className="mt-2 text-2xl font-bold text-white">
                      {formatNumber(reports.promotions.totalRedemptions)}
                    </p>
                  </div>

                  <div className="rounded-xl bg-white/[0.03] p-4">
                    <p className="text-xs text-slate-400">Rewarded amount</p>
                    <p className="mt-2 break-words text-lg font-bold text-emerald-400">
                      {formatETB(reports.promotions.rewardedAmount)}
                    </p>
                  </div>
                </div>

                <Breakdown data={reports.promotions.byStatus} />
              </ReportPanel>

              <ReportPanel
                title="Reward summary"
                description="Total rewards recorded across reward categories"
                icon={Award}
              >
                <div className="mb-4 rounded-xl bg-violet-500/[0.07] p-4">
                  <p className="text-xs text-slate-400">
                    Combined reward amount
                  </p>
                  <p className="mt-2 text-2xl font-bold text-violet-300">
                    {formatETB(totalRewards)}
                  </p>
                </div>

                <div className="space-y-3">
                  {[
                    {
                      label: "Prize payouts",
                      value: finance?.prizePayouts.amount,
                    },
                    {
                      label: "Referral rewards",
                      value: finance?.referralRewards.amount,
                    },
                    {
                      label: "Promo rewards",
                      value: finance?.promoRewards.amount,
                    },
                    {
                      label: "Leaderboard rewards",
                      value: finance?.leaderboardRewards.amount,
                    },
                  ].map((item) => (
                    <div
                      key={item.label}
                      className="flex items-center justify-between gap-3 text-sm"
                    >
                      <span className="text-slate-400">{item.label}</span>
                      <span className="font-medium text-white">
                        {formatETB(item.value)}
                      </span>
                    </div>
                  ))}
                </div>
              </ReportPanel>
            </div>
          </div>

          <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-4">
            <p className="text-xs leading-5 text-slate-500">
              Reports include records within the selected date range. Financial
              totals are based on records linked to posted financial operations.
              Cash movement is not the same as profit, available balance, or a
              complete accounting reconciliation. Use the wallet ledger and
              accounting reports for reconciliation.
            </p>
          </div>
        </>
      )}

      {!reports && !loading && !error && (
        <div className="rounded-2xl border border-white/[0.07] bg-[#111827] p-10 text-center text-sm text-slate-400">
          No report data is available.
        </div>
      )}
    </div>
  );
}
