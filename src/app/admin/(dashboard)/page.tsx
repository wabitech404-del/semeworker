
"use client";

import { useEffect, useState } from "react";
import {
  Activity,
  AlertTriangle,
  ArrowDownToLine,
  ArrowUpFromLine,
  CheckCircle2,

  Clock3,
  Gift,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Users,
  Wallet,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";

type DashboardData = {
  generatedAt: string;
  permissions: {
    canViewFinance: boolean;
  };
  players: {
    total: number;
    active: number;
    restricted: number;
    suspended: number;
  };
  payments: {
    pendingDeposits: number;
    pendingDepositAmount: number | null;
    pendingWithdrawals: number;
    pendingWithdrawalAmount: number | null;
  };
  round: {
    id: string;
    number: string;
    status: string;
    salesOpensAt: string | null;
    salesClosesAt: string | null;
    drawStartedAt: string | null;
    confirmedDraws: number;
    cardCount: number;
    drawRecordCount: number;
    cardPrice: string;
  } | null;
  finance: {
    wallets: {
      PLAY: { balance: number; reserved: number };
      MAIN: { balance: number; reserved: number };
    };
    approvedDepositsToday: { amount: number; count: number };
    paidWithdrawalsToday: { amount: number; count: number };
    prizesPaidToday: { amount: number; count: number };
  } | null;
  security: {
    failedLoginsLast24Hours: number;
    criticalEventsLast24Hours: number;
  };
  recentActivity: Array<{
    id: string;
    action: string;
    entityType: string;
    entityId: string | null;
    severity: "INFO" | "WARNING" | "CRITICAL";
    createdAt: string;
    adminEmail: string;
  }>;
  chart: Array<{
    date: string;
    cardSales: number;
    deposits: number | null;
    withdrawals: number | null;
    prizes: number | null;
  }>;
};

type StatCardProps = {
  label: string;
  value: string;
  note: string;
  icon: LucideIcon;
  accent?: "amber" | "emerald" | "blue" | "rose" | "slate";
};

const accentStyles = {
  amber: "bg-amber-400/10 text-amber-300",
  emerald: "bg-emerald-400/10 text-emerald-300",
  blue: "bg-sky-400/10 text-sky-300",
  rose: "bg-rose-400/10 text-rose-300",
  slate: "bg-slate-700/70 text-slate-300",
};

function formatNumber(value: number): string {
  return new Intl.NumberFormat("en-US").format(value);
}

function formatETB(value: number): string {
  return new Intl.NumberFormat("en-ET", {
    style: "currency",
    currency: "ETB",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);
}

function formatDate(value: string): string {
  return new Intl.DateTimeFormat("en-ET", {
    timeZone: "Africa/Addis_Ababa",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(value));
}

function formatChartDate(value: string): string {
  return new Intl.DateTimeFormat("en-ET", {
    timeZone: "Africa/Addis_Ababa",
    weekday: "short",
    day: "numeric",
  }).format(new Date(value));
}

function StatCard({
  label,
  value,
  note,
  icon: Icon,
  accent = "slate",
}: StatCardProps) {
  return (
    <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-medium text-slate-400">{label}</p>
          <p className="mt-3 text-2xl font-bold tracking-tight text-white">
            {value}
          </p>
          <p className="mt-2 text-[11px] text-slate-500">{note}</p>
        </div>

        <div className={`rounded-lg p-2.5 ${accentStyles[accent]}`}>
          <Icon size={19} />
        </div>
      </div>
    </div>
  );
}

function SectionHeading({
  title,
  description,
}: {
  title: string;
  description: string;
}) {
  return (
    <div className="mb-4">
      <h2 className="text-base font-bold text-white">{title}</h2>
      <p className="mt-1 text-xs leading-5 text-slate-500">{description}</p>
    </div>
  );
}

function StatusPill({ status }: { status: string }) {
  const styles: Record<string, string> = {
    SALES_OPEN: "border-emerald-500/20 bg-emerald-500/10 text-emerald-300",
    DRAWING: "border-sky-500/20 bg-sky-500/10 text-sky-300",
    PAUSED: "border-amber-500/20 bg-amber-500/10 text-amber-300",
    SETTLING: "border-violet-500/20 bg-violet-500/10 text-violet-300",
    INFO: "border-slate-700 bg-slate-800 text-slate-300",
    WARNING: "border-amber-500/20 bg-amber-500/10 text-amber-300",
    CRITICAL: "border-rose-500/20 bg-rose-500/10 text-rose-300",
  };

  const label = status.replaceAll("_", " ");

  return (
    <span
      className={`inline-flex rounded-md border px-2 py-1 text-[10px] font-bold uppercase tracking-wide ${
        styles[status] ?? styles.INFO
      }`}
    >
      {label}
    </span>
  );
}

function ActivityChart({
  data,
  canViewFinance,
}: {
  data: DashboardData["chart"];
  canViewFinance: boolean;
}) {
  const series = [
    {
      key: "cardSales" as const,
      label: "Card sales",
      color: "bg-amber-400",
    },
    ...(canViewFinance
      ? [
          {
            key: "deposits" as const,
            label: "Deposits",
            color: "bg-emerald-400",
          },
          {
            key: "withdrawals" as const,
            label: "Withdrawals",
            color: "bg-sky-400",
          },
          {
            key: "prizes" as const,
            label: "Prizes paid",
            color: "bg-violet-400",
          },
        ]
      : []),
  ];

  const values = data.flatMap((day) =>
    series.map((item) => Number(day[item.key] ?? 0)),
  );

  const maxValue = Math.max(1, ...values);

  return (
    <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-bold text-white">Seven-day activity</h3>
          <p className="mt-1 text-xs text-slate-500">
            Daily activity, grouped by Addis Ababa time
          </p>
        </div>

        <div className="flex flex-wrap gap-x-4 gap-y-2">
          {series.map((item) => (
            <div key={item.key} className="flex items-center gap-2">
              <span className={`h-2 w-2 rounded-full ${item.color}`} />
              <span className="text-[10px] text-slate-400">{item.label}</span>
            </div>
          ))}
        </div>
      </div>

      <div className="mt-7 grid grid-cols-7 gap-2">
        {data.map((day) => (
          <div key={day.date} className="min-w-0">
            <div className="flex h-36 items-end justify-center gap-1 border-b border-slate-800 pb-2">
              {series.map((item) => {
                const value = Number(day[item.key] ?? 0);
                const height =
                  value > 0 ? Math.max(4, (value / maxValue) * 100) : 0;

                return (
                  <div
                    key={item.key}
                    className={`w-full max-w-3 rounded-t-sm ${item.color} opacity-90`}
                    style={{ height: `${height}%` }}
                    title={`${item.label}: ${formatETB(value)}`}
                  />
                );
              })}
            </div>

            <p className="mt-2 truncate text-center text-[10px] text-slate-500">
              {formatChartDate(day.date)}
            </p>
          </div>
        ))}
      </div>

      <p className="mt-4 text-[10px] leading-4 text-slate-600">
        Amounts are ETB. Bar heights compare the displayed series against the
        largest daily value in this chart.
      </p>
    </div>
  );
}

function ActivityList({
  items,
}: {
  items: DashboardData["recentActivity"];
}) {
  if (items.length === 0) {
    return (
      <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-6 text-center">
        <Activity className="mx-auto text-slate-600" size={22} />
        <p className="mt-3 text-xs text-slate-500">
          No admin activity has been recorded yet.
        </p>
      </div>
    );
  }

  return (
    <div className="divide-y divide-slate-800 rounded-xl border border-slate-800 bg-slate-900/60">
      {items.map((item) => (
        <div
          key={item.id}
          className="flex flex-wrap items-center justify-between gap-3 p-4"
        >
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-xs font-semibold text-slate-200">
                {item.action.replaceAll("_", " ")}
              </p>
              <StatusPill status={item.severity} />
            </div>

            <p className="mt-1 text-[11px] text-slate-500">
              {item.entityType}
              {item.entityId ? ` · ${item.entityId}` : ""}
              {" · "}
              {item.adminEmail}
            </p>
          </div>

          <p className="shrink-0 text-[10px] text-slate-500">
            {formatDate(item.createdAt)}
          </p>
        </div>
      ))}
    </div>
  );
}

export default function AdminDashboardPage() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;
    let requestInProgress = false;

    async function loadDashboard(isRefresh = false) {
      if (requestInProgress) return;
      requestInProgress = true;

      if (mounted) {
        if (isRefresh) setRefreshing(true);
        else setLoading(true);
      }

      try {
        const response = await fetch("/api/admin/dashboard", {
          method: "GET",
          cache: "no-store",
          headers: {
            Accept: "application/json",
          },
        });

        if (!response.ok) {
          const result = await response.json().catch(() => null);
          throw new Error(
            result?.error ?? "Unable to load dashboard statistics.",
          );
        }

        const result = (await response.json()) as DashboardData;

        if (mounted) {
          setData(result);
          setError(null);
        }
      } catch (err) {
        if (mounted) {
          setError(
            err instanceof Error
              ? err.message
              : "An unexpected dashboard error occurred.",
          );
        }
      } finally {
        requestInProgress = false;

        if (mounted) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    }

    void loadDashboard();

    const interval = window.setInterval(() => {
      void loadDashboard(true);
    }, 30_000);

    return () => {
      mounted = false;
      window.clearInterval(interval);
    };
  }, []);

  const canViewFinance = data?.permissions.canViewFinance ?? false;
  const round = data?.round;

  return (
    <div className="space-y-8">
      <section className="relative overflow-hidden rounded-2xl border border-slate-800 bg-gradient-to-br from-slate-900 via-slate-900 to-slate-950 p-6 md:p-8">
        <div className="pointer-events-none absolute -right-16 -top-20 h-64 w-64 rounded-full bg-amber-400/5 blur-3xl" />

        <div className="relative flex flex-wrap items-start justify-between gap-5">
          <div className="max-w-2xl">
            <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-amber-400/20 bg-amber-400/10 px-3 py-1.5">
              <ShieldCheck size={14} className="text-amber-300" />
              <span className="text-[11px] font-bold uppercase tracking-wider text-amber-200">
                Admin workspace
              </span>
            </div>

            <h1 className="text-2xl font-extrabold tracking-tight text-white md:text-3xl">
              TENKIR BINGO overview
            </h1>

            <p className="mt-3 max-w-xl text-sm leading-6 text-slate-400">
              Monitor players, payment queues, financial activity, and live
              game operations from your administration workspace.
            </p>

            <div className="mt-6 flex flex-wrap items-center gap-3">
              <span className="inline-flex items-center gap-2 rounded-lg bg-emerald-500/10 px-3 py-2 text-xs font-semibold text-emerald-300">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                Authenticated admin session
              </span>

              
            </div>
          </div>

          <button
            type="button"
            onClick={() => window.location.reload()}
            disabled={refreshing || loading}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-700 bg-slate-800/80 px-3 py-2 text-xs font-semibold text-slate-300 transition hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <RefreshCw
              size={14}
              className={refreshing ? "animate-spin" : ""}
            />
            Refresh
          </button>
        </div>

        <p className="relative mt-5 text-[10px] text-slate-500">
          {data
            ? `Last updated: ${formatDate(data.generatedAt)} · Automatic refresh every 30 seconds`
            : "Connecting to dashboard data..."}
        </p>
      </section>

      {error && (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-xl border border-rose-500/20 bg-rose-500/10 p-4"
        >
          <AlertTriangle
            size={18}
            className="mt-0.5 shrink-0 text-rose-300"
          />
          <div>
            <p className="text-sm font-semibold text-rose-200">
              Dashboard data could not be loaded
            </p>
            <p className="mt-1 text-xs text-rose-300/80">{error}</p>
          </div>
        </div>
      )}

      {loading && !data ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: 8 }).map((_, index) => (
            <div
              key={index}
              className="h-32 animate-pulse rounded-xl border border-slate-800 bg-slate-900/70"
            />
          ))}
        </div>
      ) : data ? (
        <>
          <section>
            <SectionHeading
              title="Platform overview"
              description="Current player and operational statistics."
            />

            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <StatCard
                label="Total players"
                value={formatNumber(data.players.total)}
                note={`${formatNumber(data.players.active)} active accounts`}
                icon={Users}
                accent="blue"
              />

              <StatCard
                label="Pending deposits"
                value={formatNumber(data.payments.pendingDeposits)}
                note="Awaiting finance review"
                icon={ArrowDownToLine}
                accent="amber"
              />

              <StatCard
                label="Pending withdrawals"
                value={formatNumber(data.payments.pendingWithdrawals)}
                note="Pending or processing"
                icon={ArrowUpFromLine}
                accent="rose"
              />

              <StatCard
                label="Active round"
                value={round ? `#${round.number}` : "None"}
                note={round ? round.status.replaceAll("_", " ") : "No active round"}
                icon={Activity}
                accent="emerald"
              />
            </div>
          </section>

          <section>
            <SectionHeading
              title="Player account status"
              description="A breakdown of registered player account states."
            />

            <div className="grid gap-4 sm:grid-cols-3">
              <StatCard
                label="Active accounts"
                value={formatNumber(data.players.active)}
                note="Can access the player app"
                icon={CheckCircle2}
                accent="emerald"
              />

              <StatCard
                label="Restricted accounts"
                value={formatNumber(data.players.restricted)}
                note="Limited account access"
                icon={ShieldAlert}
                accent="amber"
              />

              <StatCard
                label="Suspended accounts"
                value={formatNumber(data.players.suspended)}
                note="Suspended player accounts"
                icon={ShieldAlert}
                accent="rose"
              />
            </div>
          </section>

          {canViewFinance && data.finance && (
            <>
              <section>
                <SectionHeading
                  title="Financial overview"
                  description="Wallet balances and completed financial activity. Amounts are shown in ETB."
                />

                <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                  <StatCard
                    label="Main wallet balance"
                    value={formatETB(data.finance.wallets.MAIN.balance)}
                    note={`Reserved: ${formatETB(data.finance.wallets.MAIN.reserved)}`}
                    icon={Wallet}
                    accent="emerald"
                  />

                  <StatCard
                    label="Play wallet balance"
                    value={formatETB(data.finance.wallets.PLAY.balance)}
                    note={`Reserved: ${formatETB(data.finance.wallets.PLAY.reserved)}`}
                    icon={Gift}
                    accent="blue"
                  />

                  <StatCard
                    label="Approved deposits today"
                    value={formatETB(data.finance.approvedDepositsToday.amount)}
                    note={`${formatNumber(data.finance.approvedDepositsToday.count)} approved deposits`}
                    icon={ArrowDownToLine}
                    accent="emerald"
                  />

                  <StatCard
                    label="Paid withdrawals today"
                    value={formatETB(data.finance.paidWithdrawalsToday.amount)}
                    note={`${formatNumber(data.finance.paidWithdrawalsToday.count)} completed withdrawals`}
                    icon={ArrowUpFromLine}
                    accent="rose"
                  />

                  <StatCard
                    label="Prizes paid today"
                    value={formatETB(data.finance.prizesPaidToday.amount)}
                    note={`${formatNumber(data.finance.prizesPaidToday.count)} paid prize records`}
                    icon={Gift}
                    accent="amber"
                  />

                  <StatCard
                    label="Pending deposit value"
                    value={formatETB(data.payments.pendingDepositAmount ?? 0)}
                    note="Not yet approved"
                    icon={Clock3}
                    accent="slate"
                  />
                </div>
              </section>
            </>
          )}

          <section>
            <SectionHeading
              title="Live game status"
              description="Current round information from the game database."
            />

            {round ? (
              <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-xs text-slate-500">Current round</p>
                    <h3 className="mt-1 text-xl font-bold text-white">
                      Round #{round.number}
                    </h3>
                  </div>

                  <StatusPill status={round.status} />
                </div>

                <div className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                  <div>
                    <p className="text-[11px] text-slate-500">Purchased cards</p>
                    <p className="mt-1 text-lg font-bold text-white">
                      {formatNumber(round.cardCount)}
                    </p>
                  </div>

                  <div>
                    <p className="text-[11px] text-slate-500">
                      Confirmed draws
                    </p>
                    <p className="mt-1 text-lg font-bold text-white">
                      {formatNumber(round.confirmedDraws)}
                    </p>
                  </div>

                  <div>
                    <p className="text-[11px] text-slate-500">Card price</p>
                    <p className="mt-1 text-lg font-bold text-white">
                      {formatETB(Number(round.cardPrice))}
                    </p>
                  </div>

                  <div>
                    <p className="text-[11px] text-slate-500">Sales close</p>
                    <p className="mt-1 text-sm font-semibold text-white">
                      {round.salesClosesAt
                        ? formatDate(round.salesClosesAt)
                        : "Not scheduled"}
                    </p>
                  </div>
                </div>
              </div>
            ) : (
              <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-6 text-center">
                <Activity className="mx-auto text-slate-600" size={24} />
                <p className="mt-3 text-sm font-semibold text-slate-300">
                  No active round
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  There is currently no open, drawing, paused, or settling round.
                </p>
              </div>
            )}
          </section>

          <section>
            <SectionHeading
              title="Activity trends"
              description="A seven-day view of card sales and, for authorized finance roles, completed financial activity."
            />

            <ActivityChart
              data={data.chart}
              canViewFinance={canViewFinance}
            />
          </section>

          <section>
            <SectionHeading
              title="System alerts"
              description="Items that may need administrator attention."
            />

            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <StatCard
                label="Deposits to review"
                value={formatNumber(data.payments.pendingDeposits)}
                note="Pending deposit requests"
                icon={ArrowDownToLine}
                accent="amber"
              />

              <StatCard
                label="Withdrawals to review"
                value={formatNumber(data.payments.pendingWithdrawals)}
                note="Pending or processing requests"
                icon={ArrowUpFromLine}
                accent="rose"
              />

              <StatCard
                label="Failed admin logins"
                value={formatNumber(data.security.failedLoginsLast24Hours)}
                note="Last 24 hours"
                icon={ShieldAlert}
                accent="amber"
              />

              <StatCard
                label="Critical audit events"
                value={formatNumber(data.security.criticalEventsLast24Hours)}
                note="Last 24 hours"
                icon={AlertTriangle}
                accent="rose"
              />
            </div>
          </section>

          <section>
            <SectionHeading
              title="Recent admin activity"
              description="The latest recorded administrator and system actions."
            />

            <ActivityList items={data.recentActivity} />
          </section>
        </>
      ) : (
        !error && (
          <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-8 text-center">
            <p className="text-sm text-slate-400">
              Dashboard statistics are not available yet.
            </p>
          </div>
        )
      )}

      <section className="rounded-xl border border-slate-800 bg-slate-900/50 p-5">
        <div className="flex items-start gap-3">
          <div className="rounded-lg bg-emerald-500/10 p-2 text-emerald-300">
            <ShieldCheck size={18} />
          </div>

          <div>
            <h2 className="text-sm font-bold text-white">
              Security and access
            </h2>
            <p className="mt-1 text-xs leading-5 text-slate-400">
              Dashboard statistics are loaded through a protected server API.
              Financial information is restricted to Owner and Finance Admin
              roles. All management actions must continue to enforce
              authorization inside their own server-side API routes.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
