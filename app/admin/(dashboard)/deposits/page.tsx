
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type { FormEvent } from "react";
import {
  AlertCircle,
  ArrowDownToLine,
  CheckCircle2,
  Clock,
  Eye,
  Loader2,
  RefreshCw,
  Search,
  X,
  XCircle,
} from "lucide-react";

type DepositStatus = "PENDING" | "APPROVED" | "REJECTED";
type PaymentMethod = "TELEBIRR" | "CBE";

type Deposit = {
  id: string;
  userId: string;
  method: PaymentMethod;
  amount: string | number;
  transactionRef: string;
  receiptPath: string | null;
  senderPhone: string | null;
  status: DepositStatus;
  rejectionReason: string | null;
  submittedAt: string;
  reviewedAt: string | null;
  reviewedByAdminId: string | null;
  financialOperationId: string | null;
  incomingPayment: IncomingPayment | null;
  playerSubmittedSms: string | null;
  playerSmsDecryptionError?: boolean;
  user: {
    id: string;
    telegramUserId: string;
    telegramUsername: string | null;
    firstName: string;
    lastName: string | null;
    phoneNumber: string | null;
  };
};

type StatusFilter = "ALL" | DepositStatus;

type IncomingPayment = {
  id: string;
  method: "TELEBIRR" | "CBE";
  providerTransactionId: string;
  senderPhone: string | null;
  senderName: string | null;
  receiverAccount: string;
  amount: string | number;
  currency: string;
  transactionAt: string;
  status:
    | "UNMATCHED"
    | "MATCHED"
    | "AMBIGUOUS"
    | "PROCESSED"
    | "IGNORED";
  rawPayload: unknown;
  importedAt: string;
};

type IncomingSmsDetails = {
  message: string | null;
  source: string | null;
  format: string | null;
  sender: string | null;
  bridgeReceivedAt: string | null;
};

function getIncomingSmsDetails(
  rawPayload: unknown,
): IncomingSmsDetails {
  if (
    !rawPayload ||
    typeof rawPayload !== "object" ||
    Array.isArray(rawPayload)
  ) {
    return {
      message: null,
      source: null,
      format: null,
      sender: null,
      bridgeReceivedAt: null,
    };
  }

  const payload = rawPayload as Record<string, unknown>;

  let bridgeReceivedAt: string | null = null;

  if (
    typeof payload.bridgeReceivedAt === "string" &&
    payload.bridgeReceivedAt.trim()
  ) {
    bridgeReceivedAt = payload.bridgeReceivedAt;
  } else if (typeof payload.bridgeReceivedAt === "number") {
    const timestamp =
      payload.bridgeReceivedAt < 10_000_000_000
        ? payload.bridgeReceivedAt * 1000
        : payload.bridgeReceivedAt;

    if (Number.isFinite(timestamp)) {
      bridgeReceivedAt = new Date(timestamp).toISOString();
    }
  }

  return {
    message:
      typeof payload.message === "string"
        ? payload.message
        : null,
    source:
      typeof payload.source === "string"
        ? payload.source
        : null,
    format:
      typeof payload.format === "string"
        ? payload.format
        : null,
    sender:
      typeof payload.sender === "string"
        ? payload.sender
        : null,
    bridgeReceivedAt,
  };
}

function formatOptionalDate(value: string | null) {
  if (!value) return "Not available";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "Invalid date";
  }

  return new Intl.DateTimeFormat("en-ET", {
    dateStyle: "medium",
    timeStyle: "medium",
  }).format(date);
}

const PAGE_SIZE = 10;

const STATUS_OPTIONS: {
  label: string;
  value: StatusFilter;
}[] = [
  { label: "All deposits", value: "ALL" },
  { label: "Pending", value: "PENDING" },
  { label: "Approved", value: "APPROVED" },
  { label: "Rejected", value: "REJECTED" },
];

function formatAmount(amount: string | number) {
  return new Intl.NumberFormat("en-ET", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number(amount));
}

function formatDate(value: string | null) {
  if (!value) return "—";

  return new Intl.DateTimeFormat("en-ET", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}

function getPlayerName(deposit: Deposit) {
  return [deposit.user.firstName, deposit.user.lastName]
    .filter(Boolean)
    .join(" ");
}

function StatusBadge({ status }: { status: DepositStatus }) {
  const styles: Record<DepositStatus, string> = {
    PENDING:
      "bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-400",
    APPROVED:
      "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-400",
    REJECTED:
      "bg-red-50 text-red-700 dark:bg-red-500/10 dark:text-red-400",
  };

  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-semibold ${styles[status]}`}
    >
      {status.charAt(0) + status.slice(1).toLowerCase()}
    </span>
  );
}

export default function AdminDepositsPage() {
  const [deposits, setDeposits] = useState<Deposit[]>([]);
  const [status, setStatus] = useState<StatusFilter>("PENDING");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [processingId, setProcessingId] = useState<string | null>(null);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [selectedDeposit, setSelectedDeposit] =
    useState<Deposit | null>(null);

  const [rejectingDeposit, setRejectingDeposit] =
    useState<Deposit | null>(null);

  const [rejectionReason, setRejectionReason] = useState("");

  const selectedIncomingSms = getIncomingSmsDetails(
  selectedDeposit?.incomingPayment?.rawPayload,
);

  const fetchDeposits = useCallback(async () => {
    const params = new URLSearchParams();

    if (status !== "ALL") {
      params.set("status", status);
    }

    const response = await fetch(
      `/api/admin/deposits?${params.toString()}`,
      {
        method: "GET",
        cache: "no-store",
      },
    );

    const result = await response.json();

    if (!response.ok) {
      throw new Error(result.error ?? "Unable to load deposits.");
    }

    if (!Array.isArray(result.deposits)) {
      throw new Error("Invalid deposit response from server.");
    }

    setDeposits(result.deposits as Deposit[]);
  }, [status]);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      try {
        const params = new URLSearchParams();

        if (status !== "ALL") {
          params.set("status", status);
        }

        const response = await fetch(
          `/api/admin/deposits?${params.toString()}`,
          {
            method: "GET",
            cache: "no-store",
          },
        );

        const result = await response.json();

        if (!response.ok) {
          throw new Error(result.error ?? "Unable to load deposits.");
        }

        if (!Array.isArray(result.deposits)) {
          throw new Error("Invalid deposit response from server.");
        }

        if (!cancelled) {
          setDeposits(result.deposits as Deposit[]);
          setError("");
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message
              : "Unable to load deposits.",
          );
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    void load();

    return () => {
      cancelled = true;
    };
  }, [status]);

  async function handleRefresh() {
    setRefreshing(true);
    setError("");
    setSuccess("");

    try {
      await fetchDeposits();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to refresh deposits.",
      );
    } finally {
      setRefreshing(false);
    }
  }

  const filteredDeposits = useMemo(() => {
    const query = search.trim().toLowerCase();

    if (!query) return deposits;

    return deposits.filter((deposit) => {
      const searchable = [
        deposit.transactionRef,
        deposit.user.firstName,
        deposit.user.lastName,
        deposit.user.telegramUsername,
        deposit.user.telegramUserId,
        deposit.user.phoneNumber,
        deposit.id,
        deposit.method,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();

      return searchable.includes(query);
    });
  }, [deposits, search]);

  const totalPages = Math.max(
    1,
    Math.ceil(filteredDeposits.length / PAGE_SIZE),
  );

  const currentPage = Math.min(page, totalPages);

  const paginatedDeposits = filteredDeposits.slice(
    (currentPage - 1) * PAGE_SIZE,
    currentPage * PAGE_SIZE,
  );

  const statistics = useMemo(() => {
    const pending = deposits.filter(
      (deposit) => deposit.status === "PENDING",
    );

    const approved = deposits.filter(
      (deposit) => deposit.status === "APPROVED",
    );

    const rejected = deposits.filter(
      (deposit) => deposit.status === "REJECTED",
    );

    return {
      pendingCount: pending.length,
      pendingAmount: pending.reduce(
        (sum, deposit) => sum + Number(deposit.amount),
        0,
      ),
      approvedCount: approved.length,
      approvedAmount: approved.reduce(
        (sum, deposit) => sum + Number(deposit.amount),
        0,
      ),
      rejectedCount: rejected.length,
    };
  }, [deposits]);

  async function processDeposit(
    deposit: Deposit,
    action: "APPROVE" | "REJECT",
    reason?: string,
  ) {
    setProcessingId(deposit.id);
    setError("");
    setSuccess("");

    try {
      const response = await fetch(
        `/api/admin/deposits/${encodeURIComponent(deposit.id)}`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            action,
            ...(action === "REJECT" ? { reason } : {}),
          }),
        },
      );

      const result = await response.json();

      if (!response.ok) {
        throw new Error(
          result.error ?? "Unable to process deposit.",
        );
      }

      setSuccess(
        action === "APPROVE"
          ? "Deposit approved. The player&apos;s PLAY wallet has been credited."
          : "Deposit rejected successfully.",
      );

      setSelectedDeposit(null);
      setRejectingDeposit(null);
      setRejectionReason("");

      await fetchDeposits();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to process deposit.",
      );
    } finally {
      setProcessingId(null);
    }
  }

  function handleRejectSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!rejectingDeposit) return;

    const reason = rejectionReason.trim();

    if (reason.length < 5 || reason.length > 500) {
      setError("The rejection reason must be between 5 and 500 characters.");
      return;
    }

    void processDeposit(rejectingDeposit, "REJECT", reason);
  }

  function handleApprove(deposit: Deposit) {
    const confirmed = window.confirm(
      `Approve ${formatAmount(deposit.amount)} ETB deposit from ${getPlayerName(deposit)}?\n\nThis will credit the player&apos;s PLAY wallet.`,
    );

    if (confirmed) {
      void processDeposit(deposit, "APPROVE");
    }
  }

  return (
    <div className="mx-auto w-full max-w-7xl space-y-6">
      {/* Page heading */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="text-sm text-gray-500 dark:text-gray-400">
            Finance / Deposits
          </div>

          <h1 className="mt-2 text-2xl font-bold tracking-tight text-gray-950 dark:text-white">
            Deposit management
          </h1>

          <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
            Review player payment submissions and manage deposit approvals.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void handleRefresh()}
          disabled={refreshing || loading || processingId !== null}
          className="inline-flex items-center justify-center gap-2 rounded-lg border border-gray-200 bg-white px-4 py-2.5 text-sm font-medium text-gray-700 transition hover:bg-gray-50 disabled:opacity-60 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-200 dark:hover:bg-gray-800"
        >
          <RefreshCw
            className={`h-4 w-4 ${
              refreshing ? "animate-spin" : ""
            }`}
          />
          Refresh
        </button>
      </div>

      {/* Alerts */}
      {error && (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-300"
        >
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" />
          <p>{error}</p>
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

      {success && (
        <div
          role="status"
          className="flex items-start gap-3 rounded-lg border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-700 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-300"
        >
          <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0" />
          <p>{success}</p>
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
              Pending deposits
            </p>
            <Clock className="h-5 w-5 text-amber-500" />
          </div>

          <p className="mt-3 text-2xl font-bold text-gray-950 dark:text-white">
            {statistics.pendingCount}
          </p>

          <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
            {formatAmount(statistics.pendingAmount)} ETB awaiting review
          </p>
        </div>

        <div className="rounded-xl border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-gray-900">
          <div className="flex items-center justify-between">
            <p className="text-sm text-gray-500 dark:text-gray-400">
              Approved deposits
            </p>
            <CheckCircle2 className="h-5 w-5 text-emerald-500" />
          </div>

          <p className="mt-3 text-2xl font-bold text-gray-950 dark:text-white">
            {statistics.approvedCount}
          </p>

          <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
            {formatAmount(statistics.approvedAmount)} ETB approved
          </p>
        </div>

        <div className="rounded-xl border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-gray-900">
          <div className="flex items-center justify-between">
            <p className="text-sm text-gray-500 dark:text-gray-400">
              Rejected deposits
            </p>
            <XCircle className="h-5 w-5 text-red-500" />
          </div>

          <p className="mt-3 text-2xl font-bold text-gray-950 dark:text-white">
            {statistics.rejectedCount}
          </p>

          <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
            Rejected requests
          </p>
        </div>

        <div className="rounded-xl border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-gray-900">
          <div className="flex items-center justify-between">
            <p className="text-sm text-gray-500 dark:text-gray-400">
              Loaded records
            </p>
            <ArrowDownToLine className="h-5 w-5 text-blue-500" />
          </div>

          <p className="mt-3 text-2xl font-bold text-gray-950 dark:text-white">
            {deposits.length}
          </p>

          <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
            Records returned by the API
          </p>
        </div>
      </div>

      {/* Deposit list */}
      <section className="overflow-hidden rounded-xl border border-gray-200 bg-white dark:border-gray-800 dark:bg-gray-900">
        <div className="flex flex-col gap-4 border-b border-gray-200 p-5 dark:border-gray-800">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <h2 className="font-semibold text-gray-950 dark:text-white">
                Deposit requests
              </h2>
              <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
                Review and process player-submitted deposits.
              </p>
            </div>

            <div className="relative w-full lg:max-w-sm">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />

              <input
                type="search"
                value={search}
                onChange={(event) => {
                  setSearch(event.target.value);
                  setPage(1);
                }}
                placeholder="Search player or transaction..."
                className="w-full rounded-lg border border-gray-200 bg-white py-2.5 pl-9 pr-3 text-sm text-gray-900 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 dark:border-gray-700 dark:bg-gray-950 dark:text-white"
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            {STATUS_OPTIONS.map((option) => (
              <button
                key={option.value}
                type="button"
                onClick={() => {
                  setStatus(option.value);
                  setPage(1);
                  setSuccess("");
                  setError("");
                }}
                className={`rounded-lg px-3.5 py-2 text-sm font-medium transition ${
                  status === option.value
                    ? "bg-blue-600 text-white"
                    : "bg-gray-100 text-gray-600 hover:bg-gray-200 dark:bg-gray-800 dark:text-gray-300 dark:hover:bg-gray-700"
                }`}
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>

        {loading ? (
          <div className="flex min-h-64 items-center justify-center gap-3 text-sm text-gray-500">
            <Loader2 className="h-5 w-5 animate-spin" />
            Loading deposit requests...
          </div>
        ) : paginatedDeposits.length === 0 ? (
          <div className="flex min-h-64 flex-col items-center justify-center px-5 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-gray-100 dark:bg-gray-800">
              <Search className="h-5 w-5 text-gray-400" />
            </div>

            <h3 className="mt-4 font-semibold text-gray-900 dark:text-white">
              No deposits found
            </h3>

            <p className="mt-1 max-w-sm text-sm text-gray-500 dark:text-gray-400">
              No deposit requests match your selected filter or search.
            </p>
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[950px] text-left">
                <thead className="bg-gray-50 text-xs uppercase tracking-wide text-gray-500 dark:bg-gray-950/60 dark:text-gray-400">
                  <tr>
                    <th className="px-5 py-3 font-semibold">Player</th>
                    <th className="px-5 py-3 font-semibold">Method</th>
                    <th className="px-5 py-3 font-semibold">Amount</th>
                    <th className="px-5 py-3 font-semibold">
                      Transaction reference
                    </th>
                    <th className="px-5 py-3 font-semibold">Submitted</th>
                    <th className="px-5 py-3 font-semibold">Status</th>
                    <th className="px-5 py-3 text-right font-semibold">
                      Actions
                    </th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
                  {paginatedDeposits.map((deposit) => (
                    <tr
                      key={deposit.id}
                      className="transition hover:bg-gray-50/70 dark:hover:bg-gray-800/30"
                    >
                      <td className="px-5 py-4">
                        <p className="font-medium text-gray-900 dark:text-white">
                          {getPlayerName(deposit) || "Unknown player"}
                        </p>

                        <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                          {deposit.user.telegramUsername
                            ? `@${deposit.user.telegramUsername}`
                            : `Telegram ID: ${deposit.user.telegramUserId}`}
                        </p>
                      </td>

                      <td className="px-5 py-4">
                        <span className="text-sm font-medium text-gray-800 dark:text-gray-200">
                          {deposit.method === "TELEBIRR"
                            ? "Telebirr"
                            : "CBE"}
                        </span>
                      </td>

                      <td className="px-5 py-4">
                        <span className="font-semibold tabular-nums text-gray-950 dark:text-white">
                          {formatAmount(deposit.amount)} ETB
                        </span>
                      </td>

                      <td className="px-5 py-4">
                        <span className="font-mono text-xs text-gray-600 dark:text-gray-300">
                          {deposit.transactionRef}
                        </span>
                      </td>

                      <td className="px-5 py-4 text-sm text-gray-500 dark:text-gray-400">
                        {formatDate(deposit.submittedAt)}
                      </td>

                      <td className="px-5 py-4">
                        <StatusBadge status={deposit.status} />
                      </td>

                      <td className="px-5 py-4">
                        <div className="flex items-center justify-end gap-2">
                          <button
                            type="button"
                            title="View deposit details"
                            onClick={() => setSelectedDeposit(deposit)}
                            className="rounded-lg border border-gray-200 p-2 text-gray-600 transition hover:bg-gray-100 dark:border-gray-700 dark:text-gray-300 dark:hover:bg-gray-800"
                          >
                            <Eye className="h-4 w-4" />
                          </button>

                          {deposit.status === "PENDING" && (
                            <>
                              <button
                                type="button"
                                disabled={processingId !== null}
                                onClick={() => handleApprove(deposit)}
                                title="Approve deposit"
                                className="rounded-lg bg-emerald-600 p-2 text-white transition hover:bg-emerald-700 disabled:opacity-50"
                              >
                                <CheckCircle2 className="h-4 w-4" />
                              </button>

                              <button
                                type="button"
                                disabled={processingId !== null}
                                onClick={() => {
                                  setRejectingDeposit(deposit);
                                  setRejectionReason("");
                                  setError("");
                                }}
                                title="Reject deposit"
                                className="rounded-lg bg-red-600 p-2 text-white transition hover:bg-red-700 disabled:opacity-50"
                              >
                                <XCircle className="h-4 w-4" />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Pagination */}
            <div className="flex flex-col gap-3 border-t border-gray-200 px-5 py-4 sm:flex-row sm:items-center sm:justify-between dark:border-gray-800">
              <p className="text-sm text-gray-500 dark:text-gray-400">
                Showing{" "}
                {(currentPage - 1) * PAGE_SIZE + 1}–
                {Math.min(
                  currentPage * PAGE_SIZE,
                  filteredDeposits.length,
                )}{" "}
                of {filteredDeposits.length} deposits
              </p>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={currentPage <= 1}
                  onClick={() => setPage((previous) => previous - 1)}
                  className="rounded-lg border border-gray-200 px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-40 dark:border-gray-700 dark:text-gray-300 dark:hover:bg-gray-800"
                >
                  Previous
                </button>

                <span className="px-2 text-sm text-gray-600 dark:text-gray-300">
                  {currentPage} / {totalPages}
                </span>

                <button
                  type="button"
                  disabled={currentPage >= totalPages}
                  onClick={() => setPage((previous) => previous + 1)}
                  className="rounded-lg border border-gray-200 px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-40 dark:border-gray-700 dark:text-gray-300 dark:hover:bg-gray-800"
                >
                  Next
                </button>
              </div>
            </div>
          </>
        )}
      </section>

      {/* Deposit details dialog */}
      {selectedDeposit && (
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/50 p-4">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="deposit-details-title"
            className="my-auto w-full max-w-xl rounded-2xl bg-white shadow-xl dark:bg-gray-900"
          >
            <div className="flex items-center justify-between border-b border-gray-200 p-5 dark:border-gray-800">
              <div>
                <h2
                  id="deposit-details-title"
                  className="text-lg font-semibold text-gray-950 dark:text-white"
                >
                  Deposit details
                </h2>
                <p className="mt-1 text-xs text-gray-500">
                  Request ID: {selectedDeposit.id}
                </p>
              </div>

              <button
                type="button"
                onClick={() => setSelectedDeposit(null)}
                className="rounded-lg p-2 text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-800"
                aria-label="Close details"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-5 p-5">
              <div className="flex items-center justify-between">
                <span className="text-sm text-gray-500">Deposit status</span>
                <StatusBadge status={selectedDeposit.status} />
              </div>

              <div className="rounded-xl bg-gray-50 p-4 dark:bg-gray-800/60">
                <p className="text-sm text-gray-500 dark:text-gray-400">
                  Deposit amount
                </p>
                <p className="mt-1 text-2xl font-bold text-gray-950 dark:text-white">
                  {formatAmount(selectedDeposit.amount)} ETB
                </p>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <p className="text-xs text-gray-500">Player</p>
                  <p className="mt-1 text-sm font-medium text-gray-900 dark:text-white">
                    {getPlayerName(selectedDeposit)}
                  </p>
                </div>

                <div>
                  <p className="text-xs text-gray-500">Telegram username</p>
                  <p className="mt-1 text-sm font-medium text-gray-900 dark:text-white">
                    {selectedDeposit.user.telegramUsername
                      ? `@${selectedDeposit.user.telegramUsername}`
                      : "Not available"}
                  </p>
                </div>

                <div>
                  <p className="text-xs text-gray-500">Payment method</p>
                  <p className="mt-1 text-sm font-medium text-gray-900 dark:text-white">
                    {selectedDeposit.method === "TELEBIRR"
                      ? "Telebirr"
                      : "CBE Mobile Banking"}
                  </p>
                </div>

                <div>
                  <p className="text-xs text-gray-500">Sender phone</p>
                  <p className="mt-1 text-sm font-medium text-gray-900 dark:text-white">
                    {selectedDeposit.senderPhone ||
                      selectedDeposit.user.phoneNumber ||
                      "Not provided"}
                  </p>
                </div>

                <div className="sm:col-span-2">
                  <p className="text-xs text-gray-500">
                    Transaction reference
                  </p>
                  <p className="mt-1 break-all font-mono text-sm text-gray-900 dark:text-white">
                    {selectedDeposit.transactionRef}
                  </p>
                </div>

                <div>
                  <p className="text-xs text-gray-500">Submitted at</p>
                  <p className="mt-1 text-sm text-gray-900 dark:text-white">
                    {formatDate(selectedDeposit.submittedAt)}
                  </p>
                </div>

                <div>
                  <p className="text-xs text-gray-500">Reviewed at</p>
                  <p className="mt-1 text-sm text-gray-900 dark:text-white">
                    {formatDate(selectedDeposit.reviewedAt)}
                  </p>
                </div>
              </div>

              <div className="rounded-xl border border-blue-200 bg-blue-50/70 p-4 dark:border-blue-900/50 dark:bg-blue-950/20">
  <div className="flex items-center justify-between gap-3">
    <h3 className="font-semibold text-gray-900 dark:text-white">
      Player-submitted SMS
    </h3>

    <span className="rounded-full bg-amber-100 px-2.5 py-1 text-xs font-semibold text-amber-800 dark:bg-amber-500/10 dark:text-amber-300">
      Untrusted evidence
    </span>
  </div>

  <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
    This message was submitted by the player. It is displayed for manual
    review and does not independently verify payment.
  </p>

  {selectedDeposit.playerSmsDecryptionError ? (
    <p className="mt-3 text-sm text-red-600 dark:text-red-400">
      Unable to decrypt the submitted SMS. Check the server encryption key.
    </p>
  ) : selectedDeposit.playerSubmittedSms ? (
    <pre className="mt-3 max-h-64 overflow-auto whitespace-pre-wrap break-words rounded-lg border border-gray-200 bg-white p-3 text-xs leading-5 text-gray-800 dark:border-gray-700 dark:bg-gray-950 dark:text-gray-200">
      {selectedDeposit.playerSubmittedSms}
    </pre>
  ) : (
    <p className="mt-3 text-sm text-gray-500 dark:text-gray-400">
      No player-submitted SMS is available for this deposit.
    </p>
  )}
</div>

<div className="rounded-xl border border-gray-200 bg-gray-50/70 p-4 dark:border-gray-800 dark:bg-gray-800/40">
  <div className="mb-4">
    <h3 className="font-semibold text-gray-900 dark:text-white">
      Bridge-received incoming SMS
    </h3>

    <p className="mt-1 text-xs leading-5 text-gray-500 dark:text-gray-400">
      This message was received through the configured Android SMS
      bridge. Its reliability depends on the bridge validating the
      actual sender on the device.
    </p>
  </div>

  {selectedDeposit.incomingPayment ? (
    <>
      <div className="mb-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div>
          <p className="text-xs text-gray-500 dark:text-gray-400">
            Matching status
          </p>
          <p className="mt-1 text-sm font-semibold text-gray-900 dark:text-white">
            {selectedDeposit.incomingPayment.status}
          </p>
        </div>

        <div>
          <p className="text-xs text-gray-500 dark:text-gray-400">
            Payment method
          </p>
          <p className="mt-1 text-sm font-medium text-gray-900 dark:text-white">
            {selectedDeposit.incomingPayment.method}
          </p>
        </div>

        <div>
          <p className="text-xs text-gray-500 dark:text-gray-400">
            Provider transaction ID
          </p>
          <p className="mt-1 break-all font-mono text-sm font-medium text-gray-900 dark:text-white">
            {selectedDeposit.incomingPayment.providerTransactionId}
          </p>
        </div>

        <div>
          <p className="text-xs text-gray-500 dark:text-gray-400">
            SMS format
          </p>
          <p className="mt-1 text-sm font-medium text-gray-900 dark:text-white">
            {selectedIncomingSms.format || "Not available"}
          </p>
        </div>

        <div>
          <p className="text-xs text-gray-500 dark:text-gray-400">
            Bridge source
          </p>
          <p className="mt-1 break-all text-sm font-medium text-gray-900 dark:text-white">
            {selectedIncomingSms.source || "Not available"}
          </p>
        </div>

        <div>
          <p className="text-xs text-gray-500 dark:text-gray-400">
            Bridge-reported sender
          </p>
          <p className="mt-1 break-all text-sm font-medium text-gray-900 dark:text-white">
            {selectedIncomingSms.sender || "Not available"}
          </p>
        </div>

        <div>
          <p className="text-xs text-gray-500 dark:text-gray-400">
            SMS sender name
          </p>
          <p className="mt-1 text-sm font-medium text-gray-900 dark:text-white">
            {selectedDeposit.incomingPayment.senderName ||
              "Not provided"}
          </p>
        </div>

        <div>
          <p className="text-xs text-gray-500 dark:text-gray-400">
            SMS sender phone
          </p>
          <p className="mt-1 text-sm font-medium text-gray-900 dark:text-white">
            {selectedDeposit.incomingPayment.senderPhone ||
              "Not provided"}
          </p>
        </div>

        <div>
          <p className="text-xs text-gray-500 dark:text-gray-400">
            Receiver account
          </p>
          <p className="mt-1 break-all text-sm font-medium text-gray-900 dark:text-white">
            {selectedDeposit.incomingPayment.receiverAccount}
          </p>
        </div>

        <div>
          <p className="text-xs text-gray-500 dark:text-gray-400">
            Incoming amount
          </p>
          <p className="mt-1 text-sm font-semibold text-gray-900 dark:text-white">
            {formatAmount(selectedDeposit.incomingPayment.amount)}{" "}
            {selectedDeposit.incomingPayment.currency}
          </p>
        </div>

        <div>
          <p className="text-xs text-gray-500 dark:text-gray-400">
            Transaction time
          </p>
          <p className="mt-1 text-sm font-medium text-gray-900 dark:text-white">
            {formatDate(
              selectedDeposit.incomingPayment.transactionAt,
            )}
          </p>
        </div>

        <div>
          <p className="text-xs text-gray-500 dark:text-gray-400">
            Bridge received at
          </p>
          <p className="mt-1 text-sm font-medium text-gray-900 dark:text-white">
            {formatOptionalDate(
              selectedIncomingSms.bridgeReceivedAt,
            )}
          </p>
        </div>

        <div>
          <p className="text-xs text-gray-500 dark:text-gray-400">
            Imported into server
          </p>
          <p className="mt-1 text-sm font-medium text-gray-900 dark:text-white">
            {formatDate(
              selectedDeposit.incomingPayment.importedAt,
            )}
          </p>
        </div>
      </div>

      <div className="border-t border-gray-200 pt-4 dark:border-gray-700">
        <div className="flex items-center justify-between gap-3">
          <h4 className="text-sm font-semibold text-gray-900 dark:text-white">
            Original incoming SMS message
          </h4>

          <span className="rounded-full bg-blue-100 px-2.5 py-1 text-xs font-semibold text-blue-800 dark:bg-blue-500/10 dark:text-blue-300">
            Bridge received
          </span>
        </div>

        {selectedIncomingSms.message ? (
          <pre className="mt-3 max-h-72 overflow-auto whitespace-pre-wrap break-words rounded-lg border border-gray-200 bg-white p-3 text-xs leading-5 text-gray-800 dark:border-gray-700 dark:bg-gray-950 dark:text-gray-200">
            {selectedIncomingSms.message}
          </pre>
        ) : (
          <p className="mt-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-700 dark:border-amber-900/50 dark:bg-amber-950/20 dark:text-amber-300">
            The incoming payment record exists, but its original
            SMS message is not available in the stored payload.
          </p>
        )}
      </div>
    </>
  ) : (
    <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 dark:border-amber-900/50 dark:bg-amber-950/20">
      <p className="text-sm font-medium text-amber-800 dark:text-amber-300">
        No bridge-received incoming SMS is linked to this deposit.
      </p>

      <p className="mt-1 text-xs leading-5 text-amber-700 dark:text-amber-400">
        The player&apos;s submitted SMS is not sufficient to
        automatically verify or credit this deposit. It must be
        matched against an independently received incoming payment.
      </p>
    </div>
  )}
</div>

              {selectedDeposit.receiptPath && (
                <div className="rounded-lg border border-gray-200 p-3 dark:border-gray-800">
                  <p className="text-sm font-medium text-gray-900 dark:text-white">
                    Receipt uploaded
                  </p>
                  <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                    A receipt is attached to this request. Secure receipt
                    preview will be connected through a protected storage
                    endpoint.
                  </p>
                </div>
              )}

              {selectedDeposit.rejectionReason && (
                <div className="rounded-lg border border-red-200 bg-red-50 p-3 dark:border-red-900/50 dark:bg-red-950/30">
                  <p className="text-sm font-semibold text-red-700 dark:text-red-300">
                    Rejection reason
                  </p>
                  <p className="mt-1 text-sm text-red-700 dark:text-red-300">
                    {selectedDeposit.rejectionReason}
                  </p>
                </div>
              )}
            </div>

            {selectedDeposit.status === "PENDING" && (
              <div className="flex flex-col-reverse gap-3 border-t border-gray-200 p-5 sm:flex-row sm:justify-end dark:border-gray-800">
                <button
                  type="button"
                  onClick={() => {
                    setRejectingDeposit(selectedDeposit);
                    setSelectedDeposit(null);
                    setRejectionReason("");
                  }}
                  disabled={processingId !== null}
                  className="rounded-lg border border-red-200 px-4 py-2.5 text-sm font-semibold text-red-600 hover:bg-red-50 disabled:opacity-50 dark:border-red-900/50 dark:hover:bg-red-950/30"
                >
                  Reject deposit
                </button>

                <button
                  type="button"
                  onClick={() => handleApprove(selectedDeposit)}
                  disabled={processingId !== null}
                  className="inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                >
                  {processingId === selectedDeposit.id ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <CheckCircle2 className="h-4 w-4" />
                  )}
                  Approve and credit wallet
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Reject dialog */}
      {rejectingDeposit && (
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/50 p-4">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="reject-deposit-title"
            className="my-auto w-full max-w-md rounded-2xl bg-white shadow-xl dark:bg-gray-900"
          >
            <form onSubmit={handleRejectSubmit}>
              <div className="flex items-center justify-between border-b border-gray-200 p-5 dark:border-gray-800">
                <h2
                  id="reject-deposit-title"
                  className="text-lg font-semibold text-gray-950 dark:text-white"
                >
                  Reject deposit
                </h2>

                <button
                  type="button"
                  onClick={() => setRejectingDeposit(null)}
                  disabled={processingId !== null}
                  className="rounded-lg p-2 text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-800"
                  aria-label="Close rejection dialog"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <div className="space-y-4 p-5">
                <p className="text-sm text-gray-600 dark:text-gray-300">
                  You are rejecting a deposit of{" "}
                  <strong>
                    {formatAmount(rejectingDeposit.amount)} ETB
                  </strong>{" "}
                  from {getPlayerName(rejectingDeposit)}.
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
                    placeholder="Explain why this deposit cannot be approved..."
                    className="w-full resize-y rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-sm text-gray-900 outline-none focus:border-red-500 focus:ring-2 focus:ring-red-500/20 dark:border-gray-700 dark:bg-gray-950 dark:text-white"
                  />

                  <p className="text-right text-xs text-gray-400">
                    {rejectionReason.length}/500
                  </p>
                </div>

                <p className="text-xs text-gray-500 dark:text-gray-400">
                  The reason will be saved in the deposit record and audit log.
                </p>
              </div>

              <div className="flex flex-col-reverse gap-3 border-t border-gray-200 p-5 sm:flex-row sm:justify-end dark:border-gray-800">
                <button
                  type="button"
                  onClick={() => setRejectingDeposit(null)}
                  disabled={processingId !== null}
                  className="rounded-lg border border-gray-200 px-4 py-2.5 text-sm font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-50 dark:border-gray-700 dark:text-gray-300 dark:hover:bg-gray-800"
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  disabled={
                    processingId !== null ||
                    rejectionReason.trim().length < 5
                  }
                  className="inline-flex items-center justify-center gap-2 rounded-lg bg-red-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {processingId === rejectingDeposit.id ? (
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
