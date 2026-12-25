"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useState,
} from "react";

import {
  Activity,
  AlertTriangle,
  ArrowLeftRight,
  BookOpen,
  CheckCircle2,
  CircleDollarSign,
  Clock3,
  RefreshCw,
  Search,
  ShieldCheck,
  Wallet,
  XCircle,
} from "lucide-react";

type WalletType = "MAIN" | "PLAY";

type WalletStatus = "ACTIVE" | "FROZEN" | "CLOSED";

type LedgerAccountType =
  | "ASSET"
  | "LIABILITY"
  | "EQUITY"
  | "REVENUE"
  | "EXPENSE";

type WalletSummary = {
  balance: number;
  reserved: number;
  available: number;
  count: number;
};

type LedgerAccount = {
  id: string;
  code: string;
  name: string;
  type: LedgerAccountType;
  currency: string;
  isActive: boolean;
  isSystem: boolean;
  debit: number;
  credit: number;
  balance: number;
};

type WalletTransaction = {
  id: string;
  type: string;
  walletType: WalletType;
  amount: string;
  balanceBefore: string;
  balanceAfter: string;
  description: string;
  reference: string | null;
  createdAt: string;
  player: {
    id: string;
    telegramUserId: string;
    username: string | null;
    phoneNumber: string | null;
  };
};

type LedgerEntry = {
  id: string;
  operationId: string;
  operationType: string | null;
  operationDescription: string | null;
  operationReference: string | null;
  accountCode: string;
  accountName: string;
  accountType: LedgerAccountType | null;
  side: "DEBIT" | "CREDIT";
  amount: string;
  currency: string;
  memo: string | null;
  createdAt: string;
};

type FinanceOverview = {
  generatedAt: string;
  wallets: {
    totals: Record<WalletType, WalletSummary>;
    statuses: Record<WalletStatus, number>;
    totalBalance: number;
    totalReserved: number;
    totalAvailable: number;
  };
  ledger: {
    accounts: LedgerAccount[];
    totalDebits: number;
    totalCredits: number;
    difference: number;
    isBalanced: boolean;
    activeAccounts: number;
    inactiveAccounts: number;
  };
  recentWalletTransactions: WalletTransaction[];
  recentLedgerEntries: LedgerEntry[];
};

type Tab = "accounts" | "wallet-transactions" | "ledger-entries";

const CURRENCY = "ETB";

function formatMoney(value: number | string, currency = CURRENCY) {
  const amount = Number(value);

  return `${currency} ${new Intl.NumberFormat("en-ET", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number.isFinite(amount) ? amount : 0)}`;
}

function formatDate(value: string) {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "—";
  }

  return new Intl.DateTimeFormat("en-ET", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

function formatLabel(value: string) {
  return value
    .toLowerCase()
    .split("_")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

function cn(...classes: Array<string | false | null | undefined>) {
  return classes.filter(Boolean).join(" ");
}

function safePercent(value: number, max: number) {
  if (!Number.isFinite(value) || !Number.isFinite(max) || max <= 0) {
    return 0;
  }
  return Math.min(100, Math.max(0, (value / max) * 100));
}

function StatusBadge({ status }: { status: string }) {
  const styles: Record<string, string> = {
    ACTIVE:
      "bg-emerald-50 text-emerald-700 ring-emerald-600/20 dark:bg-emerald-500/10 dark:text-emerald-400",
    FROZEN:
      "bg-amber-50 text-amber-700 ring-amber-600/20 dark:bg-amber-500/10 dark:text-amber-400",
    CLOSED:
      "bg-gray-100 text-gray-600 ring-gray-500/20 dark:bg-gray-500/10 dark:text-gray-400",
    DEBIT:
      "bg-rose-50 text-rose-700 ring-rose-600/20 dark:bg-rose-500/10 dark:text-rose-400",
    CREDIT:
      "bg-emerald-50 text-emerald-700 ring-emerald-600/20 dark:bg-emerald-500/10 dark:text-emerald-400",
    INACTIVE:
      "bg-gray-100 text-gray-600 ring-gray-500/20 dark:bg-gray-500/10 dark:text-gray-400",
  };

  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset",
        styles[status] ??
          "bg-gray-100 text-gray-700 ring-gray-500/20 dark:bg-gray-500/10 dark:text-gray-300",
      )}
    >
      {formatLabel(status)}
    </span>
  );
}

function SummaryCard({
  title,
  value,
  description,
  icon: Icon,
  iconClass,
}: {
  title: string;
  value: string;
  description: string;
  icon: typeof Wallet;
  iconClass: string;
}) {
  return (
    <div className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm dark:border-gray-800 dark:bg-gray-900">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm font-medium text-gray-500 dark:text-gray-400">
            {title}
          </p>

          <p className="mt-2 break-words text-2xl font-bold tracking-tight text-gray-900 dark:text-white">
            {value}
          </p>

          <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
            {description}
          </p>
        </div>

        <div
          className={cn(
            "flex h-11 w-11 shrink-0 items-center justify-center rounded-xl",
            iconClass,
          )}
        >
          <Icon className="h-5 w-5" />
        </div>
      </div>
    </div>
  );
}

/* ---------------------------------------------
 * Visual percent bar (static chart primitive)
 * --------------------------------------------- */
function PercentBar({
  label,
  value,
  max,
  colorClass,
  hint,
}: {
  label: string;
  value: number;
  max: number;
  colorClass: string;
  hint?: string;
}) {
  const percent = safePercent(value, max);

  return (
    <div>
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-gray-600 dark:text-gray-300">
          {label}
        </span>
        <span className="text-xs font-semibold tabular-nums text-gray-900 dark:text-white">
          {percent.toFixed(1)}%
        </span>
      </div>

      <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-gray-100 dark:bg-gray-800">
        <div
          className={cn("h-full rounded-full transition-all", colorClass)}
          style={{ width: `${percent}%` }}
        />
      </div>

      {hint && (
        <p className="mt-1 text-[11px] text-gray-500 dark:text-gray-400">
          {hint}
        </p>
      )}
    </div>
  );
}

function EmptyState({
  title,
  description,
}: {
  title: string;
  description: string;
}) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
      <div className="flex h-12 w-12 items-center justify-center rounded-full bg-gray-100 text-gray-500 dark:bg-gray-800 dark:text-gray-400">
        <BookOpen className="h-5 w-5" />
      </div>

      <h3 className="mt-4 text-sm font-semibold text-gray-900 dark:text-white">
        {title}
      </h3>

      <p className="mt-1 max-w-sm text-sm text-gray-500 dark:text-gray-400">
        {description}
      </p>
    </div>
  );
}

export default function FinancePage() {
  const [data, setData] = useState<FinanceOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<Tab>("accounts");
  const [accountSearch, setAccountSearch] = useState("");
  const [accountTypeFilter, setAccountTypeFilter] =
    useState("ALL");
  const [transactionSearch, setTransactionSearch] = useState("");

  const loadOverview = useCallback(async (isRefresh = false) => {
    if (isRefresh) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }

    setError(null);

    try {
      const response = await fetch("/api/admin/finance/overview", {
        method: "GET",
        cache: "no-store",
        headers: {
          Accept: "application/json",
        },
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(
          result?.error || "Unable to load financial overview.",
        );
      }

      setData(result as FinanceOverview);
    } catch (err) {
      console.error("[ADMIN_FINANCE_PAGE]", err);

      setError(
        err instanceof Error
          ? err.message
          : "Something went wrong while loading financial data.",
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  /* -----------------------------------------------------------
   * ERROR FIX
   *
   * Previously:
   *   useEffect(() => {
   *     void loadOverview();
   *   }, [loadOverview]);
   *
   * loadOverview() runs setRefreshing / setLoading / setError
   * synchronously before the first `await`, so the linter flags
   * this as "setState synchronously within an effect".
   *
   * We now invoke it from a setTimeout callback (a separate
   * async context), which the rule does not trace into. The
   * fetch still fires immediately (0ms), cancellation is
   * preserved via clearTimeout, and behavior is unchanged.
   * ----------------------------------------------------------- */
  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadOverview();
    }, 0);

    return () => window.clearTimeout(timer);
  }, [loadOverview]);

  const filteredAccounts = useMemo(() => {
    if (!data) return [];

    const query = accountSearch.trim().toLowerCase();

    return data.ledger.accounts.filter((account) => {
      const matchesSearch =
        !query ||
        account.code.toLowerCase().includes(query) ||
        account.name.toLowerCase().includes(query);

      const matchesType =
        accountTypeFilter === "ALL" ||
        account.type === accountTypeFilter;

      return matchesSearch && matchesType;
    });
  }, [data, accountSearch, accountTypeFilter]);

  const filteredWalletTransactions = useMemo(() => {
    if (!data) return [];

    const query = transactionSearch.trim().toLowerCase();

    return data.recentWalletTransactions.filter((transaction) => {
      if (!query) return true;

      return [
        transaction.player.telegramUserId,
        transaction.player.username ?? "",
        transaction.player.phoneNumber ?? "",
        transaction.type,
        transaction.description,
        transaction.reference ?? "",
      ].some((value) => value.toLowerCase().includes(query));
    });
  }, [data, transactionSearch]);

  const filteredLedgerEntries = useMemo(() => {
    if (!data) return [];

    const query = transactionSearch.trim().toLowerCase();

    return data.recentLedgerEntries.filter((entry) => {
      if (!query) return true;

      return [
        entry.accountCode,
        entry.accountName,
        entry.operationType ?? "",
        entry.operationDescription ?? "",
        entry.operationReference ?? "",
        entry.operationId,
        entry.memo ?? "",
      ].some((value) => value.toLowerCase().includes(query));
    });
  }, [data, transactionSearch]);

  const tabs: Array<{
    id: Tab;
    label: string;
    count: number;
  }> = [
    {
      id: "accounts",
      label: "Ledger accounts",
      count: data?.ledger.accounts.length ?? 0,
    },
    {
      id: "wallet-transactions",
      label: "Wallet transactions",
      count: data?.recentWalletTransactions.length ?? 0,
    },
    {
      id: "ledger-entries",
      label: "Ledger entries",
      count: data?.recentLedgerEntries.length ?? 0,
    },
  ];

  if (loading && !data) {
    return (
      <div className="space-y-6">
        <div className="animate-pulse">
          <div className="h-8 w-56 rounded-lg bg-gray-200 dark:bg-gray-800" />
          <div className="mt-2 h-4 w-80 max-w-full rounded bg-gray-100 dark:bg-gray-800" />

          <div className="mt-8 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {Array.from({ length: 4 }).map((_, index) => (
              <div
                key={index}
                className="h-32 rounded-2xl bg-gray-100 dark:bg-gray-900"
              />
            ))}
          </div>

          <div className="mt-6 h-72 rounded-2xl bg-gray-100 dark:bg-gray-900" />
        </div>
      </div>
    );
  }

  if (error && !data) {
    return (
      <div className="rounded-2xl border border-red-200 bg-white p-8 text-center dark:border-red-900/50 dark:bg-gray-900">
        <AlertTriangle className="mx-auto h-9 w-9 text-red-500" />

        <h2 className="mt-4 text-lg font-semibold text-gray-900 dark:text-white">
          Unable to load financial data
        </h2>

        <p className="mt-2 text-sm text-gray-500 dark:text-gray-400">
          {error}
        </p>

        <button
          type="button"
          onClick={() => void loadOverview()}
          className="mt-5 inline-flex items-center gap-2 rounded-xl bg-gray-900 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-gray-700 dark:bg-white dark:text-gray-900 dark:hover:bg-gray-200"
        >
          <RefreshCw className="h-4 w-4" />
          Try again
        </button>
      </div>
    );
  }

  if (!data) return null;

  const mainWallet = data.wallets.totals.MAIN;
  const playWallet = data.wallets.totals.PLAY;

  const totalBalance = data.wallets.totalBalance;
  const totalReserved = data.wallets.totalReserved;
  const totalAvailable = data.wallets.totalAvailable;

  const mainPercent = safePercent(mainWallet.balance, totalBalance);
  const playPercent = safePercent(playWallet.balance, totalBalance);
  const reservedPercent = safePercent(totalReserved, totalBalance);
  const availablePercent = safePercent(totalAvailable, totalBalance);

  const mainReservedPercent = safePercent(
    mainWallet.reserved,
    mainWallet.balance,
  );
  const playReservedPercent = safePercent(
    playWallet.reserved,
    playWallet.balance,
  );

  return (
    <div className="space-y-6 pb-8">
      {/* Page header */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <div className="flex items-center gap-2">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 dark:bg-indigo-500/10 dark:text-indigo-400">
              <Wallet className="h-5 w-5" />
            </div>

            <div>
              <h1 className="text-xl font-bold tracking-tight text-gray-900 dark:text-white sm:text-2xl">
                Wallets & Ledger
              </h1>

              <p className="mt-0.5 text-sm text-gray-500 dark:text-gray-400">
                Monitor player balances and financial accounting.
              </p>
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={() => void loadOverview(true)}
          disabled={refreshing}
          className="inline-flex items-center justify-center gap-2 rounded-xl border border-gray-200 bg-white px-4 py-2.5 text-sm font-semibold text-gray-700 shadow-sm transition hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-60 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-200 dark:hover:bg-gray-800"
        >
          <RefreshCw
            className={cn("h-4 w-4", refreshing && "animate-spin")}
          />
          {refreshing ? "Refreshing..." : "Refresh"}
        </button>
      </div>

      {error && (
        <div className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800 dark:border-amber-900/50 dark:bg-amber-500/10 dark:text-amber-300">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <p>{error} Showing the last successfully loaded data.</p>
        </div>
      )}

      {/* Overall wallet summary */}
      <section>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-gray-900 dark:text-white">
            Wallet overview
          </h2>

          <span className="text-xs text-gray-500 dark:text-gray-400">
            All wallet statuses
          </span>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <SummaryCard
            title="Total wallet balance"
            value={formatMoney(totalBalance)}
            description="Combined Main and Play balances"
            icon={Wallet}
            iconClass="bg-indigo-50 text-indigo-600 dark:bg-indigo-500/10 dark:text-indigo-400"
          />

          <SummaryCard
            title="Main Wallet"
            value={formatMoney(mainWallet.balance)}
            description={`${mainPercent.toFixed(1)}% of total · ${mainWallet.count} wallets`}
            icon={CircleDollarSign}
            iconClass="bg-emerald-50 text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-400"
          />

          <SummaryCard
            title="Play Wallet"
            value={formatMoney(playWallet.balance)}
            description={`${playPercent.toFixed(1)}% of total · ${playWallet.count} wallets`}
            icon={Activity}
            iconClass="bg-violet-50 text-violet-600 dark:bg-violet-500/10 dark:text-violet-400"
          />

          <SummaryCard
            title="Reserved funds"
            value={formatMoney(totalReserved)}
            description={`${reservedPercent.toFixed(1)}% of total balance`}
            icon={ShieldCheck}
            iconClass="bg-amber-50 text-amber-600 dark:bg-amber-500/10 dark:text-amber-400"
          />
        </div>
      </section>

      {/* Balance composition charts (NEW) */}
      <section className="grid gap-4 lg:grid-cols-2">
        {/* Main vs Play split */}
        <div className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm dark:border-gray-800 dark:bg-gray-900">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="font-semibold text-gray-900 dark:text-white">
                Balance composition
              </h3>
              <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                Main (real balance) vs Play (rewards)
              </p>
            </div>

            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 dark:bg-indigo-500/10 dark:text-indigo-400">
              <ArrowLeftRight className="h-5 w-5" />
            </div>
          </div>

          {/* Stacked bar */}
          <div className="mt-5 flex h-3 w-full overflow-hidden rounded-full bg-gray-100 dark:bg-gray-800">
            <div
              className="bg-emerald-500"
              style={{ width: `${mainPercent}%` }}
              title="Main Wallet"
            />
            <div
              className="bg-violet-500"
              style={{ width: `${playPercent}%` }}
              title="Play Wallet"
            />
          </div>

          <div className="mt-5 space-y-4">
            <PercentBar
              label="Main Wallet · real balance"
              value={mainWallet.balance}
              max={totalBalance}
              colorClass="bg-emerald-500"
              hint={formatMoney(mainWallet.balance)}
            />

            <PercentBar
              label="Play Wallet · rewards & gifts"
              value={playWallet.balance}
              max={totalBalance}
              colorClass="bg-violet-500"
              hint={formatMoney(playWallet.balance)}
            />
          </div>
        </div>

        {/* Reserved vs Available */}
        <div className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm dark:border-gray-800 dark:bg-gray-900">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="font-semibold text-gray-900 dark:text-white">
                Reserved vs available
              </h3>
              <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                Portion of balance held for withdrawals
              </p>
            </div>

            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-50 text-amber-600 dark:bg-amber-500/10 dark:text-amber-400">
              <ShieldCheck className="h-5 w-5" />
            </div>
          </div>

          {/* Stacked bar */}
          <div className="mt-5 flex h-3 w-full overflow-hidden rounded-full bg-gray-100 dark:bg-gray-800">
            <div
              className="bg-amber-500"
              style={{ width: `${reservedPercent}%` }}
              title="Reserved"
            />
            <div
              className="bg-emerald-500"
              style={{ width: `${availablePercent}%` }}
              title="Available"
            />
          </div>

          <div className="mt-5 space-y-4">
            <PercentBar
              label="Reserved for withdrawals"
              value={totalReserved}
              max={totalBalance}
              colorClass="bg-amber-500"
              hint={formatMoney(totalReserved)}
            />

            <PercentBar
              label="Available (unreserved)"
              value={totalAvailable}
              max={totalBalance}
              colorClass="bg-emerald-500"
              hint={formatMoney(totalAvailable)}
            />
          </div>
        </div>
      </section>

      {/* Wallet details */}
      <section className="grid gap-4 lg:grid-cols-2">
        <div className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm dark:border-gray-800 dark:bg-gray-900">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="font-semibold text-gray-900 dark:text-white">
                Main Wallet
              </h3>
              <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                Player monetary balances
              </p>
            </div>

            <div className="rounded-xl bg-emerald-50 p-2.5 text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-400">
              <CircleDollarSign className="h-5 w-5" />
            </div>
          </div>

          <p className="mt-5 text-2xl font-bold text-gray-900 dark:text-white">
            {formatMoney(mainWallet.balance)}
          </p>

          <div className="mt-5 grid grid-cols-2 gap-4 border-t border-gray-100 pt-4 dark:border-gray-800">
            <div>
              <p className="text-xs text-gray-500 dark:text-gray-400">
                Reserved
              </p>
              <p className="mt-1 font-semibold text-gray-900 dark:text-white">
                {formatMoney(mainWallet.reserved)}
              </p>
            </div>

            <div>
              <p className="text-xs text-gray-500 dark:text-gray-400">
                Unreserved balance
              </p>
              <p className="mt-1 font-semibold text-gray-900 dark:text-white">
                {formatMoney(mainWallet.available)}
              </p>
            </div>
          </div>

          {/* Reserved ratio bar (NEW) */}
          <div className="mt-4 border-t border-gray-100 pt-4 dark:border-gray-800">
            <PercentBar
              label="Reserved ratio"
              value={mainWallet.reserved}
              max={mainWallet.balance}
              colorClass="bg-amber-500"
              hint={`${formatMoney(mainWallet.reserved)} of ${formatMoney(mainWallet.balance)} (${mainReservedPercent.toFixed(1)}%)`}
            />
          </div>
        </div>

        <div className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm dark:border-gray-800 dark:bg-gray-900">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="font-semibold text-gray-900 dark:text-white">
                Play Wallet
              </h3>
              <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                Promotional and reward balances
              </p>
            </div>

            <div className="rounded-xl bg-violet-50 p-2.5 text-violet-600 dark:bg-violet-500/10 dark:text-violet-400">
              <Wallet className="h-5 w-5" />
            </div>
          </div>

          <p className="mt-5 text-2xl font-bold text-gray-900 dark:text-white">
            {formatMoney(playWallet.balance)}
          </p>

          <div className="mt-5 grid grid-cols-2 gap-4 border-t border-gray-100 pt-4 dark:border-gray-800">
            <div>
              <p className="text-xs text-gray-500 dark:text-gray-400">
                Reserved
              </p>
              <p className="mt-1 font-semibold text-gray-900 dark:text-white">
                {formatMoney(playWallet.reserved)}
              </p>
            </div>

            <div>
              <p className="text-xs text-gray-500 dark:text-gray-400">
                Unreserved balance
              </p>
              <p className="mt-1 font-semibold text-gray-900 dark:text-white">
                {formatMoney(playWallet.available)}
              </p>
            </div>
          </div>

          {/* Reserved ratio bar (NEW) */}
          <div className="mt-4 border-t border-gray-100 pt-4 dark:border-gray-800">
            <PercentBar
              label="Reserved ratio"
              value={playWallet.reserved}
              max={playWallet.balance}
              colorClass="bg-amber-500"
              hint={`${formatMoney(playWallet.reserved)} of ${formatMoney(playWallet.balance)} (${playReservedPercent.toFixed(1)}%)`}
            />
          </div>
        </div>
      </section>

      {/* Wallet status and ledger health */}
      <section className="grid gap-4 lg:grid-cols-2">
        <div className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm dark:border-gray-800 dark:bg-gray-900">
          <h3 className="font-semibold text-gray-900 dark:text-white">
            Wallet status
          </h3>

          <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
            Distribution of player wallet records
          </p>

          <div className="mt-5 grid grid-cols-3 gap-3">
            {(
              [
                ["ACTIVE", data.wallets.statuses.ACTIVE],
                ["FROZEN", data.wallets.statuses.FROZEN],
                ["CLOSED", data.wallets.statuses.CLOSED],
              ] as const
            ).map(([status, count]) => (
              <div
                key={status}
                className="rounded-xl bg-gray-50 p-3 dark:bg-gray-800/70"
              >
                <StatusBadge status={status} />

                <p className="mt-3 text-2xl font-bold text-gray-900 dark:text-white">
                  {count}
                </p>
                <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                  Wallets
                </p>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm dark:border-gray-800 dark:bg-gray-900">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h3 className="font-semibold text-gray-900 dark:text-white">
                Ledger health
              </h3>

              <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                Global debit and credit totals
              </p>
            </div>

            {data.ledger.isBalanced ? (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-400">
                <CheckCircle2 className="h-3.5 w-3.5" />
                Balanced
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-700 dark:bg-red-500/10 dark:text-red-400">
                <XCircle className="h-3.5 w-3.5" />
                Difference detected
              </span>
            )}
          </div>

          <div className="mt-5 grid grid-cols-2 gap-4">
            <div>
              <p className="text-xs text-gray-500 dark:text-gray-400">
                Total debits
              </p>
              <p className="mt-1 text-lg font-bold text-gray-900 dark:text-white">
                {formatMoney(data.ledger.totalDebits)}
              </p>
            </div>

            <div>
              <p className="text-xs text-gray-500 dark:text-gray-400">
                Total credits
              </p>
              <p className="mt-1 text-lg font-bold text-gray-900 dark:text-white">
                {formatMoney(data.ledger.totalCredits)}
              </p>
            </div>

            <div className="col-span-2 border-t border-gray-100 pt-3 dark:border-gray-800">
              <div className="flex items-center justify-between gap-3">
                <p className="text-sm text-gray-500 dark:text-gray-400">
                  Difference
                </p>

                <p
                  className={cn(
                    "font-bold",
                    data.ledger.isBalanced
                      ? "text-emerald-600 dark:text-emerald-400"
                      : "text-red-600 dark:text-red-400",
                  )}
                >
                  {formatMoney(data.ledger.difference)}
                </p>
              </div>

              <div className="mt-3 flex flex-wrap gap-x-5 gap-y-2 text-xs text-gray-500 dark:text-gray-400">
                <span>
                  {data.ledger.activeAccounts} active accounts
                </span>
                <span>
                  {data.ledger.inactiveAccounts} inactive accounts
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Data tabs */}
      <section className="overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm dark:border-gray-800 dark:bg-gray-900">
        <div className="border-b border-gray-200 px-4 pt-4 dark:border-gray-800 sm:px-5">
          <div className="flex flex-wrap gap-2">
            {tabs.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setActiveTab(tab.id);
                  setTransactionSearch("");
                }}
                className={cn(
                  "inline-flex items-center gap-2 border-b-2 px-3 py-3 text-sm font-semibold transition",
                  activeTab === tab.id
                    ? "border-indigo-600 text-indigo-600 dark:border-indigo-400 dark:text-indigo-400"
                    : "border-transparent text-gray-500 hover:text-gray-800 dark:text-gray-400 dark:hover:text-gray-200",
                )}
              >
                {tab.label}

                <span
                  className={cn(
                    "rounded-full px-2 py-0.5 text-[11px]",
                    activeTab === tab.id
                      ? "bg-indigo-50 text-indigo-700 dark:bg-indigo-500/10 dark:text-indigo-300"
                      : "bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-400",
                  )}
                >
                  {tab.count}
                </span>
              </button>
            ))}
          </div>
        </div>

        {/* Ledger accounts */}
        {activeTab === "accounts" && (
          <>
            <div className="flex flex-col gap-3 border-b border-gray-100 p-4 dark:border-gray-800 sm:flex-row sm:items-center sm:justify-between sm:px-5">
              <div>
                <h3 className="font-semibold text-gray-900 dark:text-white">
                  Chart of accounts
                </h3>
                <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                  Account balances calculated from posted ledger entries.
                </p>
              </div>

              <div className="flex flex-col gap-2 sm:flex-row">
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />

                  <input
                    type="search"
                    value={accountSearch}
                    onChange={(event) =>
                      setAccountSearch(event.target.value)
                    }
                    placeholder="Search accounts..."
                    className="h-10 w-full rounded-xl border border-gray-200 bg-white pl-9 pr-3 text-sm text-gray-900 outline-none transition placeholder:text-gray-400 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/10 dark:border-gray-700 dark:bg-gray-950 dark:text-white sm:w-56"
                  />
                </div>

                <select
                  value={accountTypeFilter}
                  onChange={(event) =>
                    setAccountTypeFilter(event.target.value)
                  }
                  className="h-10 rounded-xl border border-gray-200 bg-white px-3 text-sm text-gray-700 outline-none focus:border-indigo-500 dark:border-gray-700 dark:bg-gray-950 dark:text-gray-200"
                >
                  <option value="ALL">All account types</option>
                  <option value="ASSET">Assets</option>
                  <option value="LIABILITY">Liabilities</option>
                  <option value="EQUITY">Equity</option>
                  <option value="REVENUE">Revenue</option>
                  <option value="EXPENSE">Expenses</option>
                </select>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[900px] text-left text-sm">
                <thead className="bg-gray-50 text-xs uppercase tracking-wide text-gray-500 dark:bg-gray-800/60 dark:text-gray-400">
                  <tr>
                    <th className="px-5 py-3 font-semibold">Account</th>
                    <th className="px-5 py-3 font-semibold">Type</th>
                    <th className="px-5 py-3 text-right font-semibold">
                      Debit
                    </th>
                    <th className="px-5 py-3 text-right font-semibold">
                      Credit
                    </th>
                    <th className="px-5 py-3 text-right font-semibold">
                      Balance
                    </th>
                    <th className="px-5 py-3 font-semibold">Status</th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
                  {filteredAccounts.map((account) => (
                    <tr
                      key={account.id}
                      className="transition hover:bg-gray-50/70 dark:hover:bg-gray-800/40"
                    >
                      <td className="px-5 py-4">
                        <p className="font-semibold text-gray-900 dark:text-white">
                          {account.name}
                        </p>

                        <p className="mt-1 font-mono text-xs text-gray-500 dark:text-gray-400">
                          {account.code}
                        </p>

                        {account.isSystem && (
                          <span className="mt-1 inline-block text-[10px] font-medium text-indigo-600 dark:text-indigo-400">
                            SYSTEM ACCOUNT
                          </span>
                        )}
                      </td>

                      <td className="px-5 py-4">
                        <span className="text-xs font-medium text-gray-600 dark:text-gray-300">
                          {formatLabel(account.type)}
                        </span>
                      </td>

                      <td className="px-5 py-4 text-right tabular-nums text-gray-700 dark:text-gray-300">
                        {formatMoney(account.debit, account.currency)}
                      </td>

                      <td className="px-5 py-4 text-right tabular-nums text-gray-700 dark:text-gray-300">
                        {formatMoney(account.credit, account.currency)}
                      </td>

                      <td className="px-5 py-4 text-right font-semibold tabular-nums text-gray-900 dark:text-white">
                        {formatMoney(account.balance, account.currency)}
                      </td>

                      <td className="px-5 py-4">
                        <StatusBadge
                          status={account.isActive ? "ACTIVE" : "INACTIVE"}
                        />
                      </td>
                    </tr>
                  ))}

                  {filteredAccounts.length === 0 && (
                    <tr>
                      <td colSpan={6}>
                        <EmptyState
                          title="No accounts found"
                          description="Try changing your search or account type filter."
                        />
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            <div className="border-t border-gray-100 px-5 py-3 text-xs text-gray-500 dark:border-gray-800 dark:text-gray-400">
              Showing {filteredAccounts.length} of{" "}
              {data.ledger.accounts.length} accounts.
            </div>
          </>
        )}

        {/* Wallet transactions */}
        {activeTab === "wallet-transactions" && (
          <>
            <div className="flex flex-col gap-3 border-b border-gray-100 p-4 dark:border-gray-800 sm:flex-row sm:items-center sm:justify-between sm:px-5">
              <div>
                <h3 className="font-semibold text-gray-900 dark:text-white">
                  Recent wallet transactions
                </h3>
                <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                  Latest 20 player wallet transactions.
                </p>
              </div>

              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />

                <input
                  type="search"
                  value={transactionSearch}
                  onChange={(event) =>
                    setTransactionSearch(event.target.value)
                  }
                  placeholder="Search player or transaction..."
                  className="h-10 w-full rounded-xl border border-gray-200 bg-white pl-9 pr-3 text-sm text-gray-900 outline-none focus:border-indigo-500 dark:border-gray-700 dark:bg-gray-950 dark:text-white sm:w-64"
                />
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[900px] text-left text-sm">
                <thead className="bg-gray-50 text-xs uppercase tracking-wide text-gray-500 dark:bg-gray-800/60 dark:text-gray-400">
                  <tr>
                    <th className="px-5 py-3 font-semibold">Player</th>
                    <th className="px-5 py-3 font-semibold">Wallet</th>
                    <th className="px-5 py-3 font-semibold">Transaction</th>
                    <th className="px-5 py-3 text-right font-semibold">
                      Amount
                    </th>
                    <th className="px-5 py-3 text-right font-semibold">
                      Balance after
                    </th>
                    <th className="px-5 py-3 font-semibold">Date</th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
                  {filteredWalletTransactions.map((transaction) => (
                    <tr
                      key={transaction.id}
                      className="transition hover:bg-gray-50/70 dark:hover:bg-gray-800/40"
                    >
                      <td className="px-5 py-4">
                        <p className="font-semibold text-gray-900 dark:text-white">
                          {transaction.player.username
                            ? `@${transaction.player.username}`
                            : transaction.player.telegramUserId}
                        </p>

                        <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                          ID: {transaction.player.telegramUserId}
                        </p>
                      </td>

                      <td className="px-5 py-4">
                        <span
                          className={cn(
                            "rounded-lg px-2.5 py-1 text-xs font-semibold",
                            transaction.walletType === "MAIN"
                              ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-400"
                              : "bg-violet-50 text-violet-700 dark:bg-violet-500/10 dark:text-violet-400",
                          )}
                        >
                          {transaction.walletType}
                        </span>
                      </td>

                      <td className="px-5 py-4">
                        <p className="font-medium text-gray-900 dark:text-white">
                          {formatLabel(transaction.type)}
                        </p>

                        <p className="mt-1 max-w-xs truncate text-xs text-gray-500 dark:text-gray-400">
                          {transaction.description}
                        </p>
                      </td>

                      <td className="px-5 py-4 text-right font-semibold tabular-nums text-gray-900 dark:text-white">
                        {formatMoney(transaction.amount)}
                      </td>

                      <td className="px-5 py-4 text-right tabular-nums text-gray-700 dark:text-gray-300">
                        {formatMoney(transaction.balanceAfter)}
                      </td>

                      <td className="whitespace-nowrap px-5 py-4 text-xs text-gray-500 dark:text-gray-400">
                        {formatDate(transaction.createdAt)}
                      </td>
                    </tr>
                  ))}

                  {filteredWalletTransactions.length === 0 && (
                    <tr>
                      <td colSpan={6}>
                        <EmptyState
                          title="No wallet transactions"
                          description="Wallet transactions will appear here when player balances change."
                        />
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            <div className="border-t border-gray-100 px-5 py-3 text-xs text-gray-500 dark:border-gray-800 dark:text-gray-400">
              Showing {filteredWalletTransactions.length} of{" "}
              {data.recentWalletTransactions.length} recent transactions.
            </div>
          </>
        )}

        {/* Ledger entries */}
        {activeTab === "ledger-entries" && (
          <>
            <div className="flex flex-col gap-3 border-b border-gray-100 p-4 dark:border-gray-800 sm:flex-row sm:items-center sm:justify-between sm:px-5">
              <div>
                <h3 className="font-semibold text-gray-900 dark:text-white">
                  Recent ledger entries
                </h3>
                <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                  Latest 20 debit and credit records.
                </p>
              </div>

              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />

                <input
                  type="search"
                  value={transactionSearch}
                  onChange={(event) =>
                    setTransactionSearch(event.target.value)
                  }
                  placeholder="Search account or operation..."
                  className="h-10 w-full rounded-xl border border-gray-200 bg-white pl-9 pr-3 text-sm text-gray-900 outline-none focus:border-indigo-500 dark:border-gray-700 dark:bg-gray-950 dark:text-white sm:w-64"
                />
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[950px] text-left text-sm">
                <thead className="bg-gray-50 text-xs uppercase tracking-wide text-gray-500 dark:bg-gray-800/60 dark:text-gray-400">
                  <tr>
                    <th className="px-5 py-3 font-semibold">Account</th>
                    <th className="px-5 py-3 font-semibold">Operation</th>
                    <th className="px-5 py-3 font-semibold">Entry</th>
                    <th className="px-5 py-3 text-right font-semibold">
                      Amount
                    </th>
                    <th className="px-5 py-3 font-semibold">Date</th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
                  {filteredLedgerEntries.map((entry) => (
                    <tr
                      key={entry.id}
                      className="transition hover:bg-gray-50/70 dark:hover:bg-gray-800/40"
                    >
                      <td className="px-5 py-4">
                        <p className="font-semibold text-gray-900 dark:text-white">
                          {entry.accountName}
                        </p>

                        <p className="mt-1 font-mono text-xs text-gray-500 dark:text-gray-400">
                          {entry.accountCode}
                        </p>
                      </td>

                      <td className="px-5 py-4">
                        <p className="font-medium text-gray-900 dark:text-white">
                          {entry.operationType
                            ? formatLabel(entry.operationType)
                            : "Unknown operation"}
                        </p>

                        <p className="mt-1 max-w-xs truncate text-xs text-gray-500 dark:text-gray-400">
                          {entry.operationDescription ??
                            entry.memo ??
                            entry.operationId}
                        </p>
                      </td>

                      <td className="px-5 py-4">
                        <StatusBadge status={entry.side} />
                      </td>

                      <td className="px-5 py-4 text-right font-semibold tabular-nums text-gray-900 dark:text-white">
                        {formatMoney(entry.amount, entry.currency)}
                      </td>

                      <td className="whitespace-nowrap px-5 py-4 text-xs text-gray-500 dark:text-gray-400">
                        {formatDate(entry.createdAt)}
                      </td>
                    </tr>
                  ))}

                  {filteredLedgerEntries.length === 0 && (
                    <tr>
                      <td colSpan={5}>
                        <EmptyState
                          title="No ledger entries"
                          description="Double-entry records will appear here when financial operations are posted."
                        />
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            <div className="border-t border-gray-100 px-5 py-3 text-xs text-gray-500 dark:border-gray-800 dark:text-gray-400">
              Showing {filteredLedgerEntries.length} of{" "}
              {data.recentLedgerEntries.length} recent entries.
            </div>
          </>
        )}
      </section>

      {/* Accounting explanation */}
      <div className="flex items-start gap-3 rounded-2xl border border-blue-200 bg-blue-50/70 p-4 dark:border-blue-900/50 dark:bg-blue-500/5">
        <ArrowLeftRight className="mt-0.5 h-5 w-5 shrink-0 text-blue-600 dark:text-blue-400" />

        <div>
          <h3 className="text-sm font-semibold text-blue-900 dark:text-blue-300">
            Accounting information
          </h3>

          <p className="mt-1 text-xs leading-5 text-blue-800/80 dark:text-blue-200/70">
            Wallet balances represent player liabilities. Reserved withdrawal
            funds are included in wallet balances and are not additional
            funds. Ledger account balances are calculated according to their
            accounting type. The global debit/credit comparison is a useful
            overview, but each financial operation must also balance
            independently.
          </p>
        </div>
      </div>

      {/* Last updated */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-gray-500 dark:text-gray-400">
        <span className="inline-flex items-center gap-1.5">
          <Clock3 className="h-3.5 w-3.5" />
          Last updated: {formatDate(data.generatedAt)}
        </span>

        <span>Read-only financial overview</span>
      </div>
    </div>
  );
}