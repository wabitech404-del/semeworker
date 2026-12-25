"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type { FormEvent } from "react";
import {
  AlertCircle,
  ArrowUpRight,
  CheckCircle2,
  Clock,
  Clock3,
  CreditCard,
  Eye,
  Loader2,
  Phone,
  RefreshCw,
  Search,
  UserRound,
  Wallet,
  X,
  XCircle,
} from "lucide-react";

type WithdrawalStatus =
  | "PENDING"
  | "PROCESSING"
  | "PAID"
  | "REJECTED"
  | "CANCELLED";

type Withdrawal = {
  id: string;
  userId: string;
  method: "TELEBIRR" | "CBE";
  amount: string | number;
  destination: string;
  status: WithdrawalStatus;
  rejectionReason: string | null;
  reviewedByAdminId: string | null;
  financialOperationId: string | null;
  requestedAt: string;
  completedAt: string | null;
  user: {
    id: string;
    telegramUserId: string;
    telegramUsername: string | null;
    firstName: string;
    lastName: string | null;
    phoneNumber: string | null;
  };
};

type StatusFilter = "ALL" | WithdrawalStatus;

type WithdrawalPagination = {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPreviousPage: boolean;
};

const PAGE_SIZE = 10;

const EMPTY_PAGINATION: WithdrawalPagination = {
  page: 1,
  limit: PAGE_SIZE,
  total: 0,
  totalPages: 0,
  hasNextPage: false,
  hasPreviousPage: false,
};

const STATUS_OPTIONS: { label: string; value: StatusFilter }[] = [
  { label: "All requests", value: "ALL" },
  { label: "Pending", value: "PENDING" },
  { label: "Processing", value: "PROCESSING" },
  { label: "Paid", value: "PAID" },
  { label: "Rejected", value: "REJECTED" },
  { label: "Cancelled", value: "CANCELLED" },
];

function formatETB(value: string | number) {
  const amount = Number(value);

  if (!Number.isFinite(amount)) return "0.00";

  return new Intl.NumberFormat("en-ET", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);
}

function formatDate(value: string | null) {
  if (!value) return "—";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "—";

  return new Intl.DateTimeFormat("en-ET", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

function getPlayerName(withdrawal: Withdrawal) {
  return [withdrawal.user.firstName, withdrawal.user.lastName]
    .filter(Boolean)
    .join(" ");
}

function getInitials(withdrawal: Withdrawal) {
  const first = withdrawal.user.firstName?.charAt(0) ?? "";
  const last = withdrawal.user.lastName?.charAt(0) ?? "";

  return `${first}${last}`.toUpperCase() || "P";
}

function StatusBadge({ status }: { status: WithdrawalStatus }) {
  const styles: Record<WithdrawalStatus, string> = {
    PENDING:
      "bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-400",
    PROCESSING:
      "bg-blue-50 text-blue-700 dark:bg-blue-500/10 dark:text-blue-400",
    PAID:
      "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-400",
    REJECTED:
      "bg-red-50 text-red-700 dark:bg-red-500/10 dark:text-red-400",
    CANCELLED:
      "bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-400",
  };

  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-semibold ${styles[status]}`}
    >
      {status.charAt(0) + status.slice(1).toLowerCase()}
    </span>
  );
}

export default function WithdrawalsPage() {
  // --------------------------------------------------
  // State
  // --------------------------------------------------

  const [withdrawals, setWithdrawals] = useState<Withdrawal[]>([]);

  const [pagination, setPagination] =
    useState<WithdrawalPagination>(EMPTY_PAGINATION);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");

  const [statusFilter, setStatusFilter] = useState<StatusFilter>("ALL");
  const [page, setPage] = useState(1);

  const [selectedWithdrawal, setSelectedWithdrawal] =
    useState<Withdrawal | null>(null);

  const [rejectingWithdrawal, setRejectingWithdrawal] =
    useState<Withdrawal | null>(null);

  const [rejectionReason, setRejectionReason] = useState("");

  const [actionLoadingId, setActionLoadingId] = useState<string | null>(null);

  // --------------------------------------------------
  // Search debounce
  // (setState runs inside setTimeout — async, so this
  //  does NOT trigger react-hooks/set-state-in-effect)
  // --------------------------------------------------

  useEffect(() => {
    const timeout = window.setTimeout(() => {
      const next = search.trim();

      if (next !== debouncedSearch) {
        setLoading(true);
        setDebouncedSearch(next);
      }
    }, 350);

    return () => window.clearTimeout(timeout);
  }, [search, debouncedSearch]);

  // --------------------------------------------------
  // Load withdrawals from server
  //
  // IMPORTANT: every setState inside this function runs
  // AFTER an `await`. That keeps it out of the "sync
  // setState in effect" territory flagged by the rule.
  // --------------------------------------------------

  const loadWithdrawals = useCallback(async () => {
    try {
      const params = new URLSearchParams({
        page: String(page),
        limit: String(PAGE_SIZE),
      });

      if (statusFilter !== "ALL") {
        params.set("status", statusFilter);
      }

      if (debouncedSearch) {
        params.set("search", debouncedSearch);
      }

      const response = await fetch(
        `/api/admin/withdrawals?${params.toString()}`,
        {
          method: "GET",
          cache: "no-store",
          headers: {
            Accept: "application/json",
          },
        },
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.error || "Unable to load withdrawal requests.",
        );
      }

      setWithdrawals(
        Array.isArray(data.withdrawals) ? data.withdrawals : [],
      );

      setPagination(data.pagination ?? EMPTY_PAGINATION);
      setError("");

      // Pagination correction — moved here from a separate
      // effect. If the requested page no longer exists
      // (e.g. records were deleted), snap to the last
      // valid page. This setState happens after `await`,
      // so the lint rule is happy.
      if (
        data.pagination &&
        data.pagination.totalPages > 0 &&
        page > data.pagination.totalPages
      ) {
        setPage(data.pagination.totalPages);
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Something went wrong while loading withdrawals.",
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [page, statusFilter, debouncedSearch]);

 useEffect(() => {
    let cancelled = false;

    const timerId = window.setTimeout(() => {
      if (!cancelled) {
        void loadWithdrawals();
      }
    }, 0);

    return () => {
      cancelled = true;
      window.clearTimeout(timerId);
    };
  }, [loadWithdrawals]);

  // --------------------------------------------------
  // Statistics for currently loaded page
  // --------------------------------------------------

  const statistics = useMemo(() => {
    const pending = withdrawals.filter((i) => i.status === "PENDING");
    const processing = withdrawals.filter(
      (i) => i.status === "PROCESSING",
    );
    const paid = withdrawals.filter((i) => i.status === "PAID");
    const rejected = withdrawals.filter((i) => i.status === "REJECTED");

    return {
      pendingCount: pending.length,
      pendingAmount: pending.reduce(
        (sum, item) => sum + Number(item.amount),
        0,
      ),

      processingCount: processing.length,

      paidCount: paid.length,
      paidAmount: paid.reduce(
        (sum, item) => sum + Number(item.amount),
        0,
      ),

      rejectedCount: rejected.length,

      total: pagination.total,
    };
  }, [withdrawals, pagination.total]);

  const currentPage = pagination.page;
  const totalPages = pagination.totalPages;

  // --------------------------------------------------
  // Mark withdrawal as paid
  // --------------------------------------------------

  async function markAsPaid(withdrawal: Withdrawal) {
    const confirmed = window.confirm(
      `Confirm that you have transferred ${formatETB(
        withdrawal.amount,
      )} ETB to ${withdrawal.destination}?\n\nOnly continue after the external payment has actually been completed.`,
    );

    if (!confirmed) return;

    setActionLoadingId(withdrawal.id);
    setError("");
    setSuccess("");

    try {
      const response = await fetch(
        `/api/admin/withdrawals/${withdrawal.id}`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Accept: "application/json",
          },
          body: JSON.stringify({
            action: "PAID",
          }),
        },
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.error || "Unable to mark withdrawal as paid.",
        );
      }

      setSuccess(
        "Withdrawal marked as paid. The financial transaction was recorded.",
      );

      setSelectedWithdrawal(null);

      await loadWithdrawals();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to process this request.",
      );
    } finally {
      setActionLoadingId(null);
    }
  }

  // --------------------------------------------------
  // Reject withdrawal
  // --------------------------------------------------

  function handleRejectSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void rejectWithdrawal();
  }

  async function rejectWithdrawal() {
    if (!rejectingWithdrawal) return;

    const reason = rejectionReason.trim();

    if (reason.length < 5 || reason.length > 500) {
      setError(
        "The rejection reason must be between 5 and 500 characters.",
      );
      return;
    }

    setActionLoadingId(rejectingWithdrawal.id);
    setError("");
    setSuccess("");

    try {
      const response = await fetch(
        `/api/admin/withdrawals/${rejectingWithdrawal.id}`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Accept: "application/json",
          },
          body: JSON.stringify({
            action: "REJECT",
            reason,
          }),
        },
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Unable to reject withdrawal.");
      }

      setSuccess(
        "Withdrawal rejected. Reserved funds were released to the player.",
      );

      setRejectingWithdrawal(null);
      setSelectedWithdrawal(null);
      setRejectionReason("");

      await loadWithdrawals();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to process this request.",
      );
    } finally {
      setActionLoadingId(null);
    }
  }

  function openRejectDialog(withdrawal: Withdrawal) {
    setError("");
    setSuccess("");
    setRejectionReason("");
    setRejectingWithdrawal(withdrawal);
  }

  const isActionable =
    selectedWithdrawal &&
    ["PENDING", "PROCESSING"].includes(selectedWithdrawal.status);

  // --------------------------------------------------
  // Page UI
  // --------------------------------------------------

  return (
    <div className="mx-auto w-full max-w-7xl space-y-6">
      {/* Page heading */}

      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="text-sm text-gray-500 dark:text-gray-400">
            Finance / Withdrawals
          </div>

          <h1 className="mt-2 text-2xl font-bold tracking-tight text-gray-950 dark:text-white">
            Withdrawal management
          </h1>

          <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
            Review player withdrawal requests and record completed payments.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setError("");
            setSuccess("");
            setRefreshing(true);
            void loadWithdrawals();
          }}
          disabled={loading || refreshing || actionLoadingId !== null}
          className="inline-flex items-center justify-center gap-2 rounded-lg border border-gray-200 bg-white px-4 py-2.5 text-sm font-medium text-gray-700 transition hover:bg-gray-50 disabled:opacity-60 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-200 dark:hover:bg-gray-800"
        >
          <RefreshCw
            className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`}
          />
          Refresh
        </button>
      </div>

      {/* Error alert */}

      {error && (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-300"
        >
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" />

          <p className="flex-1">{error}</p>

          <button
            type="button"
            onClick={() => setError("")}
            className="ml-auto"
            aria-label="Dismiss error"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Success alert */}

      {success && (
        <div
          role="status"
          className="flex items-start gap-3 rounded-lg border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-700 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-300"
        >
          <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0" />

          <p className="flex-1">{success}</p>

          <button
            type="button"
            onClick={() => setSuccess("")}
            className="ml-auto"
            aria-label="Dismiss message"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Statistics */}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-xl border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-gray-900">
          <div className="flex items-center justify-between">
            <p className="text-sm text-gray-500 dark:text-gray-400">
              Pending review
            </p>
            <Clock className="h-5 w-5 text-amber-500" />
          </div>

          <p className="mt-3 text-2xl font-bold text-gray-950 dark:text-white">
            {statistics.pendingCount}
          </p>

          <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
            {formatETB(statistics.pendingAmount)} ETB on this page
          </p>
        </div>

        <div className="rounded-xl border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-gray-900">
          <div className="flex items-center justify-between">
            <p className="text-sm text-gray-500 dark:text-gray-400">
              Processing
            </p>
            <Clock3 className="h-5 w-5 text-blue-500" />
          </div>

          <p className="mt-3 text-2xl font-bold text-gray-950 dark:text-white">
            {statistics.processingCount}
          </p>

          <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
            On this page
          </p>
        </div>

        <div className="rounded-xl border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-gray-900">
          <div className="flex items-center justify-between">
            <p className="text-sm text-gray-500 dark:text-gray-400">
              Paid withdrawals
            </p>
            <CheckCircle2 className="h-5 w-5 text-emerald-500" />
          </div>

          <p className="mt-3 text-2xl font-bold text-gray-950 dark:text-white">
            {statistics.paidCount}
          </p>

          <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
            {formatETB(statistics.paidAmount)} ETB on this page
          </p>
        </div>

        <div className="rounded-xl border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-gray-900">
          <div className="flex items-center justify-between">
            <p className="text-sm text-gray-500 dark:text-gray-400">
              Total requests
            </p>
            <Wallet className="h-5 w-5 text-blue-500" />
          </div>

          <p className="mt-3 text-2xl font-bold text-gray-950 dark:text-white">
            {statistics.total}
          </p>

          <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
            {statistics.rejectedCount} rejected on this page
          </p>
        </div>
      </div>

      {/* Withdrawal list */}

      <section className="overflow-hidden rounded-xl border border-gray-200 bg-white dark:border-gray-800 dark:bg-gray-900">
        {/* Search and filters */}

        <div className="flex flex-col gap-4 border-b border-gray-200 p-5 dark:border-gray-800">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <h2 className="font-semibold text-gray-950 dark:text-white">
                Withdrawal requests
              </h2>

              <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
                Review destination details before making an external transfer.
              </p>
            </div>

            <div className="relative w-full lg:max-w-sm">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />

              <input
                type="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search player, Telegram ID, destination..."
                className="w-full rounded-lg border border-gray-200 bg-white py-2.5 pl-9 pr-3 text-sm text-gray-900 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 dark:border-gray-700 dark:bg-gray-950 dark:text-white"
              />
            </div>
          </div>

          {/* Status filters */}

          <div className="flex flex-wrap gap-2">
            {STATUS_OPTIONS.map((option) => (
              <button
                key={option.value}
                type="button"
                onClick={() => {
                  setLoading(true);
                  setStatusFilter(option.value);
                  setPage(1);
                  setSuccess("");
                  setError("");
                }}
                className={`rounded-lg px-3.5 py-2 text-sm font-medium transition ${
                  statusFilter === option.value
                    ? "bg-blue-600 text-white"
                    : "bg-gray-100 text-gray-600 hover:bg-gray-200 dark:bg-gray-800 dark:text-gray-300 dark:hover:bg-gray-700"
                }`}
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>

        {/* Loading */}

        {loading ? (
          <div className="flex min-h-64 items-center justify-center gap-3 text-sm text-gray-500">
            <Loader2 className="h-5 w-5 animate-spin" />
            Loading withdrawal requests...
          </div>
        ) : withdrawals.length === 0 ? (
          /* Empty state */

          <div className="flex min-h-64 flex-col items-center justify-center px-5 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-gray-100 dark:bg-gray-800">
              <Search className="h-5 w-5 text-gray-400" />
            </div>

            <h3 className="mt-4 font-semibold text-gray-900 dark:text-white">
              No withdrawal requests found
            </h3>

            <p className="mt-1 max-w-sm text-sm text-gray-500 dark:text-gray-400">
              No requests match your selected filter or search.
            </p>

            {(search || statusFilter !== "ALL") && (
              <button
                type="button"
                onClick={() => {
                  setSearch("");
                  setDebouncedSearch("");
                  setStatusFilter("ALL");
                  setPage(1);
                }}
                className="mt-4 text-sm font-semibold text-blue-600 hover:text-blue-700 dark:text-blue-400 dark:hover:text-blue-300"
              >
                Clear filters
              </button>
            )}
          </div>
        ) : (
          <>
            {/* Table */}

            <div className="overflow-x-auto">
              <table className="w-full min-w-[950px] text-left">
                <thead className="bg-gray-50 text-xs uppercase tracking-wide text-gray-500 dark:bg-gray-950/60 dark:text-gray-400">
                  <tr>
                    <th className="px-5 py-3 font-semibold">Player</th>
                    <th className="px-5 py-3 font-semibold">Amount</th>
                    <th className="px-5 py-3 font-semibold">Method</th>
                    <th className="px-5 py-3 font-semibold">Requested</th>
                    <th className="px-5 py-3 font-semibold">Status</th>
                    <th className="px-5 py-3 text-right font-semibold">
                      Actions
                    </th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
                  {withdrawals.map((withdrawal) => (
                    <tr
                      key={withdrawal.id}
                      className="transition hover:bg-gray-50/70 dark:hover:bg-gray-800/30"
                    >
                      {/* Player */}

                      <td className="px-5 py-4">
                        <div className="flex items-center gap-3">
                          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-blue-50 text-xs font-bold text-blue-700 dark:bg-blue-500/10 dark:text-blue-400">
                            {getInitials(withdrawal)}
                          </div>

                          <div className="min-w-0">
                            <p className="max-w-48 truncate font-medium text-gray-900 dark:text-white">
                              {getPlayerName(withdrawal) || "Player"}
                            </p>

                            <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                              {withdrawal.user.telegramUsername
                                ? `@${withdrawal.user.telegramUsername}`
                                : `Telegram ID: ${withdrawal.user.telegramUserId}`}
                            </p>
                          </div>
                        </div>
                      </td>

                      {/* Amount */}

                      <td className="px-5 py-4">
                        <span className="font-semibold tabular-nums text-gray-950 dark:text-white">
                          {formatETB(withdrawal.amount)} ETB
                        </span>
                      </td>

                      {/* Payment method */}

                      <td className="px-5 py-4">
                        <p className="text-sm font-medium text-gray-800 dark:text-gray-200">
                          {withdrawal.method === "TELEBIRR"
                            ? "Telebirr"
                            : "CBE"}
                        </p>

                        <p className="mt-1 max-w-40 truncate text-xs text-gray-500 dark:text-gray-400">
                          {withdrawal.destination}
                        </p>
                      </td>

                      {/* Requested date */}

                      <td className="px-5 py-4 text-sm text-gray-500 dark:text-gray-400">
                        {formatDate(withdrawal.requestedAt)}
                      </td>

                      {/* Status */}

                      <td className="px-5 py-4">
                        <StatusBadge status={withdrawal.status} />
                      </td>

                      {/* Actions */}

                      <td className="px-5 py-4">
                        <div className="flex items-center justify-end gap-2">
                          <button
                            type="button"
                            title="View details"
                            onClick={() => {
                              setError("");
                              setSuccess("");
                              setSelectedWithdrawal(withdrawal);
                            }}
                            className="rounded-lg border border-gray-200 p-2 text-gray-600 transition hover:bg-gray-100 dark:border-gray-700 dark:text-gray-300 dark:hover:bg-gray-800"
                          >
                            <Eye className="h-4 w-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Server-side pagination */}

            <div className="flex flex-col gap-3 border-t border-gray-200 px-5 py-4 sm:flex-row sm:items-center sm:justify-between dark:border-gray-800">
              <p className="text-sm text-gray-500 dark:text-gray-400">
                Showing{" "}
                {pagination.total === 0
                  ? 0
                  : (currentPage - 1) * PAGE_SIZE + 1}
                {"–"}
                {Math.min(currentPage * PAGE_SIZE, pagination.total)}
                {" of "}
                {pagination.total} requests
              </p>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={!pagination.hasPreviousPage || loading}
                  onClick={() => {
                    setLoading(true);
                    setPage((previous) => Math.max(1, previous - 1));
                  }}
                  className="rounded-lg border border-gray-200 px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-40 dark:border-gray-700 dark:text-gray-300 dark:hover:bg-gray-800"
                >
                  Previous
                </button>

                <span className="px-2 text-sm text-gray-600 dark:text-gray-300">
                  {pagination.totalPages === 0 ? 0 : currentPage}
                  {" / "}
                  {totalPages}
                </span>

                <button
                  type="button"
                  disabled={!pagination.hasNextPage || loading}
                  onClick={() => {
                    setLoading(true);
                    setPage((previous) => previous + 1);
                  }}
                  className="rounded-lg border border-gray-200 px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-40 dark:border-gray-700 dark:text-gray-300 dark:hover:bg-gray-800"
                >
                  Next
                </button>
              </div>
            </div>
          </>
        )}
      </section>

      {/* Withdrawal details modal */}

      {selectedWithdrawal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/50 p-4">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="withdrawal-details-title"
            className="my-auto w-full max-w-2xl overflow-hidden rounded-2xl bg-white shadow-xl dark:bg-gray-900"
          >
            {/* Modal header */}

            <div className="flex items-start justify-between border-b border-gray-200 p-5 dark:border-gray-800">
              <div>
                <h2
                  id="withdrawal-details-title"
                  className="text-lg font-semibold text-gray-950 dark:text-white"
                >
                  Withdrawal details
                </h2>

                <p className="mt-1 break-all text-xs text-gray-500 dark:text-gray-400">
                  Request ID: {selectedWithdrawal.id}
                </p>
              </div>

              <button
                type="button"
                onClick={() => {
                  setSelectedWithdrawal(null);
                  setError("");
                }}
                className="rounded-lg p-2 text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-800"
                aria-label="Close details"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Modal content */}

            <div className="max-h-[70vh] space-y-5 overflow-y-auto p-5">
              {/* Status */}

              <div className="flex items-center justify-between">
                <span className="text-sm text-gray-500 dark:text-gray-400">
                  Request status
                </span>

                <StatusBadge status={selectedWithdrawal.status} />
              </div>

              {/* Amount */}

              <div className="rounded-xl bg-gray-50 p-4 dark:bg-gray-800/60">
                <p className="text-sm text-gray-500 dark:text-gray-400">
                  Requested amount
                </p>

                <p className="mt-1 text-2xl font-bold text-gray-950 dark:text-white">
                  {formatETB(selectedWithdrawal.amount)} ETB
                </p>

                <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                  Requested {formatDate(selectedWithdrawal.requestedAt)}
                </p>
              </div>

              {/* Player information */}

              <section>
                <h3 className="mb-3 text-sm font-semibold text-gray-950 dark:text-white">
                  Player information
                </h3>

                <div className="grid gap-4 rounded-xl border border-gray-200 p-4 sm:grid-cols-2 dark:border-gray-800">
                  <div className="flex items-start gap-3">
                    <UserRound className="mt-0.5 h-4 w-4 text-gray-400" />

                    <div>
                      <p className="text-xs text-gray-500 dark:text-gray-400">
                        Player name
                      </p>

                      <p className="mt-1 text-sm font-medium text-gray-900 dark:text-white">
                        {getPlayerName(selectedWithdrawal) || "—"}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-start gap-3">
                    <ArrowUpRight className="mt-0.5 h-4 w-4 text-gray-400" />

                    <div>
                      <p className="text-xs text-gray-500 dark:text-gray-400">
                        Telegram username
                      </p>

                      <p className="mt-1 text-sm font-medium text-gray-900 dark:text-white">
                        {selectedWithdrawal.user.telegramUsername
                          ? `@${selectedWithdrawal.user.telegramUsername}`
                          : "Not provided"}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-start gap-3">
                    <UserRound className="mt-0.5 h-4 w-4 text-gray-400" />

                    <div>
                      <p className="text-xs text-gray-500 dark:text-gray-400">
                        Telegram user ID
                      </p>

                      <p className="mt-1 break-all text-sm font-medium text-gray-900 dark:text-white">
                        {selectedWithdrawal.user.telegramUserId}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-start gap-3">
                    <Phone className="mt-0.5 h-4 w-4 text-gray-400" />

                    <div>
                      <p className="text-xs text-gray-500 dark:text-gray-400">
                        Phone number
                      </p>

                      <p className="mt-1 text-sm font-medium text-gray-900 dark:text-white">
                        {selectedWithdrawal.user.phoneNumber || "Not provided"}
                      </p>
                    </div>
                  </div>
                </div>
              </section>

              {/* Payment destination */}

              <section>
                <h3 className="mb-3 text-sm font-semibold text-gray-950 dark:text-white">
                  Payment destination
                </h3>

                <div className="rounded-xl border border-gray-200 p-4 dark:border-gray-800">
                  <div className="flex items-center gap-3">
                    <div className="rounded-lg bg-blue-50 p-2.5 text-blue-600 dark:bg-blue-500/10 dark:text-blue-400">
                      <CreditCard className="h-5 w-5" />
                    </div>

                    <div>
                      <p className="text-sm font-semibold text-gray-950 dark:text-white">
                        {selectedWithdrawal.method === "TELEBIRR"
                          ? "Telebirr"
                          : "Commercial Bank of Ethiopia"}
                      </p>

                      <p className="mt-0.5 text-xs text-gray-500 dark:text-gray-400">
                        Player-provided destination
                      </p>
                    </div>
                  </div>

                  <div className="mt-4 rounded-lg bg-gray-50 p-3 dark:bg-gray-800/60">
                    <p className="text-xs font-medium text-gray-500 dark:text-gray-400">
                      Destination account / phone number
                    </p>

                    <p className="mt-1 break-all font-mono text-sm font-semibold text-gray-900 dark:text-white">
                      {selectedWithdrawal.destination}
                    </p>
                  </div>
                </div>
              </section>

              {/* Rejection reason */}

              {selectedWithdrawal.rejectionReason && (
                <section className="rounded-lg border border-red-200 bg-red-50 p-3 dark:border-red-900/50 dark:bg-red-950/30">
                  <p className="text-sm font-semibold text-red-700 dark:text-red-300">
                    Rejection reason
                  </p>

                  <p className="mt-1 text-sm text-red-700 dark:text-red-300">
                    {selectedWithdrawal.rejectionReason}
                  </p>
                </section>
              )}

              {/* Completion information */}

              <section className="grid gap-4 sm:grid-cols-2">
                <div>
                  <p className="text-xs text-gray-500 dark:text-gray-400">
                    Completed at
                  </p>

                  <p className="mt-1 text-sm text-gray-900 dark:text-white">
                    {formatDate(selectedWithdrawal.completedAt)}
                  </p>
                </div>

                <div>
                  <p className="text-xs text-gray-500 dark:text-gray-400">
                    Financial operation
                  </p>

                  <p className="mt-1 break-all text-sm text-gray-900 dark:text-white">
                    {selectedWithdrawal.financialOperationId || "Not created"}
                  </p>
                </div>
              </section>

              {/* Payment reminder — ERROR #3 FIXED (apostrophe) */}

              {isActionable && (
                <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs leading-5 text-amber-800 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-300">
                  <strong>Payment reminder:</strong> Mark this request as paid
                  only after you have completed the transfer outside the app.
                  This action debits the player&apos;s reserved Main Wallet
                  funds and records the financial transaction.
                </div>
              )}
            </div>

            {/* Modal actions */}

            <div className="flex flex-col-reverse gap-3 border-t border-gray-200 p-5 sm:flex-row sm:justify-end dark:border-gray-800">
              <button
                type="button"
                onClick={() => openRejectDialog(selectedWithdrawal)}
                disabled={
                  actionLoadingId === selectedWithdrawal.id || !isActionable
                }
                className="rounded-lg border border-red-200 px-4 py-2.5 text-sm font-semibold text-red-600 hover:bg-red-50 disabled:opacity-50 dark:border-red-900/50 dark:hover:bg-red-950/30"
              >
                Reject request
              </button>

              <button
                type="button"
                onClick={() => void markAsPaid(selectedWithdrawal)}
                disabled={
                  actionLoadingId === selectedWithdrawal.id || !isActionable
                }
                className="inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
              >
                {actionLoadingId === selectedWithdrawal.id ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <CheckCircle2 className="h-4 w-4" />
                )}

                Mark as paid
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Rejection dialog */}

      {rejectingWithdrawal && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center overflow-y-auto bg-black/50 p-4">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="reject-withdrawal-title"
            className="my-auto w-full max-w-md rounded-2xl bg-white shadow-xl dark:bg-gray-900"
          >
            <form onSubmit={handleRejectSubmit}>
              {/* Dialog header — ERROR #4 FIXED (apostrophe) */}

              <div className="flex items-center justify-between border-b border-gray-200 p-5 dark:border-gray-800">
                <div>
                  <h2
                    id="reject-withdrawal-title"
                    className="text-lg font-semibold text-gray-950 dark:text-white"
                  >
                    Reject withdrawal
                  </h2>

                  <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                    The reserved amount will be released to the
                    player&apos;s Main Wallet.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setRejectingWithdrawal(null);
                    setError("");
                  }}
                  disabled={actionLoadingId === rejectingWithdrawal.id}
                  className="rounded-lg p-2 text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-800"
                  aria-label="Close rejection dialog"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              {/* Dialog content */}

              <div className="space-y-4 p-5">
                <p className="text-sm text-gray-600 dark:text-gray-300">
                  You are rejecting a withdrawal of{" "}
                  <strong>
                    {formatETB(rejectingWithdrawal.amount)} ETB
                  </strong>{" "}
                  to {rejectingWithdrawal.destination}.
                </p>

                <div className="space-y-2">
                  <label
                    htmlFor="rejectionReason"
                    className="text-sm font-medium text-gray-700 dark:text-gray-300"
                  >
                    Rejection reason
                  </label>

                  <textarea
                    id="rejectionReason"
                    rows={4}
                    minLength={5}
                    maxLength={500}
                    required
                    value={rejectionReason}
                    onChange={(event) =>
                      setRejectionReason(event.target.value)
                    }
                    placeholder="Explain why this withdrawal cannot be completed..."
                    className="w-full resize-y rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-sm text-gray-900 outline-none focus:border-red-500 focus:ring-2 focus:ring-red-500/20 dark:border-gray-700 dark:bg-gray-950 dark:text-white"
                  />

                  <p className="text-right text-xs text-gray-400">
                    {rejectionReason.length}/500
                  </p>
                </div>

                <p className="text-xs text-gray-500 dark:text-gray-400">
                  The reason will be saved in the withdrawal record and audit
                  log.
                </p>
              </div>

              {/* Dialog actions */}

              <div className="flex flex-col-reverse gap-3 border-t border-gray-200 p-5 sm:flex-row sm:justify-end dark:border-gray-800">
                <button
                  type="button"
                  onClick={() => {
                    setRejectingWithdrawal(null);
                    setError("");
                  }}
                  disabled={actionLoadingId === rejectingWithdrawal.id}
                  className="rounded-lg border border-gray-200 px-4 py-2.5 text-sm font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-50 dark:border-gray-700 dark:text-gray-300 dark:hover:bg-gray-800"
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  disabled={
                    actionLoadingId === rejectingWithdrawal.id ||
                    rejectionReason.trim().length < 5
                  }
                  className="inline-flex items-center justify-center gap-2 rounded-lg bg-red-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {actionLoadingId === rejectingWithdrawal.id ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <XCircle className="h-4 w-4" />
                  )}

                  Confirm rejection
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}