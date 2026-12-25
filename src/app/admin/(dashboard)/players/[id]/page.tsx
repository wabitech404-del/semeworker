
"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import {
  ArrowLeft,
  UserRound,
  Wallet,
  CreditCard,
  RefreshCw,
  ShieldCheck,
  AlertTriangle,
} from "lucide-react";

type PlayerStatus = "ACTIVE" | "RESTRICTED" | "SUSPENDED" | "CLOSED";

interface PlayerDetails {
  id: string;
  firstName: string | null;
  lastName: string | null;
  telegramUsername: string | null;
  preferredLanguage: string;
  theme: string;
  status: PlayerStatus;
  createdAt: string;
  updatedAt: string;
  wallets: {
    id: string;
    type: "PLAY" | "MAIN";
    currency: string;
    balance: string;
    reservedAmount: string;
    status: string;
  }[];
  _count: {
    cards: number;
    deposits: number;
    withdrawals: number;
    referrals: number;
    promoRedemptions: number;
  };
}

interface DetailsResponse {
  player: PlayerDetails;
  permissions: {
    canChangeStatus: boolean;
  };
}

const STATUS_OPTIONS: PlayerStatus[] = [
  "ACTIVE",
  "RESTRICTED",
  "SUSPENDED",
  "CLOSED",
];

function money(value: string) {
  return `${Number(value).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })} ETB`;
}

function statusClass(status: PlayerStatus) {
  switch (status) {
    case "ACTIVE":
      return "border-emerald-500/20 bg-emerald-500/10 text-emerald-400";
    case "RESTRICTED":
      return "border-amber-500/20 bg-amber-500/10 text-amber-400";
    case "SUSPENDED":
      return "border-orange-500/20 bg-orange-500/10 text-orange-400";
    case "CLOSED":
      return "border-red-500/20 bg-red-500/10 text-red-400";
  }
}

export default function AdminPlayerDetailsPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const playerId = params.id;

  const [data, setData] = useState<DetailsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [newStatus, setNewStatus] = useState<PlayerStatus>("ACTIVE");
  const [reason, setReason] = useState("");
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");

  const loadPlayer = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const response = await fetch(
        `/api/admin/players/${encodeURIComponent(playerId)}`,
        { cache: "no-store" },
      );

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error ?? "Unable to load player.");
      }

      const details = result as DetailsResponse;
      setData(details);
      setNewStatus(details.player.status);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to load player.",
      );
    } finally {
      setLoading(false);
    }
  }, [playerId]);

useEffect(() => {
  let cancelled = false;

  async function fetchPlayer() {
    try {
      const response = await fetch(
        `/api/admin/players/${encodeURIComponent(playerId)}`,
        { cache: "no-store" },
      );

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error ?? "Unable to load player.");
      }

      if (!cancelled) {
        const details = result as DetailsResponse;

        setData(details);
        setNewStatus(details.player.status);
        setError("");
      }
    } catch (err) {
      if (!cancelled) {
        setError(
          err instanceof Error
            ? err.message
            : "Unable to load player.",
        );
      }
    } finally {
      if (!cancelled) {
        setLoading(false);
      }
    }
  }

  void fetchPlayer();

  return () => {
    cancelled = true;
  };
}, [playerId]);

  async function updateStatus(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    setError("");

    if (!data || !data.permissions.canChangeStatus) {
      setError("You do not have permission to change player status.");
      return;
    }

    if (newStatus === data.player.status) {
      setError("Choose a different status.");
      return;
    }

    if (reason.trim().length < 5) {
      setError("Please provide a reason with at least 5 characters.");
      return;
    }

    const confirmed = window.confirm(
      `Change this player's status from ${data.player.status} to ${newStatus}?`,
    );

    if (!confirmed) return;

    setSaving(true);

    try {
      const response = await fetch(
        `/api/admin/players/${encodeURIComponent(playerId)}/status`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            status: newStatus,
            reason: reason.trim(),
          }),
        },
      );

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error ?? "Unable to update player status.");
      }

      setMessage("Player status updated successfully.");
      setReason("");
      await loadPlayer();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to update player status.",
      );
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <div className="rounded-2xl border border-slate-800 bg-slate-900 p-10 text-center text-slate-400">
        Loading player details...
      </div>
    );
  }

  if (!data) {
    return (
      <div className="space-y-4">
        <Link
          href="/admin/players"
          className="inline-flex items-center gap-2 text-sm text-slate-400 hover:text-white"
        >
          <ArrowLeft size={16} />
          Back to players
        </Link>
        <div className="rounded-2xl border border-red-500/20 bg-red-500/10 p-5 text-sm text-red-300">
          {error || "Player could not be found."}
        </div>
      </div>
    );
  }

  const player = data.player;
  const fullName =
    [player.firstName, player.lastName].filter(Boolean).join(" ") ||
    "Unnamed player";

  const playWallet = player.wallets.find(
    (wallet) => wallet.type === "PLAY",
  );
  const mainWallet = player.wallets.find(
    (wallet) => wallet.type === "MAIN",
  );

  return (
    <div className="space-y-6">
      <Link
        href="/admin/players"
        className="inline-flex items-center gap-2 text-sm text-slate-400 transition hover:text-white"
      >
        <ArrowLeft size={16} />
        Back to Player Directory
      </Link>

      <div className="flex flex-col gap-4 rounded-2xl border border-slate-800 bg-slate-900 p-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-4">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-indigo-500/10 text-indigo-400">
            <UserRound size={27} />
          </div>
          <div>
            <h1 className="text-xl font-bold text-white">{fullName}</h1>
            <p className="mt-1 text-sm text-slate-400">
              {player.telegramUsername
                ? `@${player.telegramUsername.replace(/^@/, "")}`
                : "No Telegram username"}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <span
            className={`rounded-full border px-3 py-1.5 text-xs font-semibold ${statusClass(player.status)}`}
          >
            {player.status}
          </span>
          <button
            type="button"
            onClick={() => void loadPlayer()}
            disabled={loading}
            aria-label="Refresh player details"
            className="rounded-xl border border-slate-700 p-2.5 text-slate-300 hover:bg-slate-800 disabled:opacity-50"
          >
            <RefreshCw size={17} />
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-red-500/20 bg-red-500/10 p-4 text-sm text-red-300">
          {error}
        </div>
      )}

      {message && (
        <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/10 p-4 text-sm text-emerald-300">
          {message}
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-2xl border border-slate-800 bg-slate-900 p-4">
          <div className="flex items-center gap-2 text-sm text-slate-400">
            <CreditCard size={16} />
            Purchased cards
          </div>
          <p className="mt-3 text-2xl font-bold text-white tabular-nums">
            {player._count.cards.toLocaleString()}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-800 bg-slate-900 p-4">
          <div className="flex items-center gap-2 text-sm text-slate-400">
            <Wallet size={16} />
            Deposits
          </div>
          <p className="mt-3 text-2xl font-bold text-white tabular-nums">
            {player._count.deposits.toLocaleString()}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-800 bg-slate-900 p-4">
          <div className="flex items-center gap-2 text-sm text-slate-400">
            <Wallet size={16} />
            Withdrawals
          </div>
          <p className="mt-3 text-2xl font-bold text-white tabular-nums">
            {player._count.withdrawals.toLocaleString()}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-800 bg-slate-900 p-4">
          <div className="flex items-center gap-2 text-sm text-slate-400">
            <ShieldCheck size={16} />
            Referrals
          </div>
          <p className="mt-3 text-2xl font-bold text-white tabular-nums">
            {player._count.referrals.toLocaleString()}
          </p>
        </div>
      </div>

      <div className="grid gap-6 xl:grid-cols-2">
        <section className="rounded-2xl border border-slate-800 bg-slate-900 p-5">
          <h2 className="font-semibold text-white">Account information</h2>

          <dl className="mt-5 space-y-4">
            <div className="flex justify-between gap-4">
              <dt className="text-sm text-slate-400">Player name</dt>
              <dd className="text-right text-sm text-slate-200">{fullName}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-sm text-slate-400">Telegram username</dt>
              <dd className="text-right text-sm text-slate-200">
                {player.telegramUsername
                  ? `@${player.telegramUsername.replace(/^@/, "")}`
                  : "Not provided"}
              </dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-sm text-slate-400">Language</dt>
              <dd className="text-right text-sm uppercase text-slate-200">
                {player.preferredLanguage}
              </dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-sm text-slate-400">Theme</dt>
              <dd className="text-right text-sm capitalize text-slate-200">
                {player.theme}
              </dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-sm text-slate-400">Registered</dt>
              <dd className="text-right text-sm text-slate-200">
                {new Date(player.createdAt).toLocaleString()}
              </dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-sm text-slate-400">Last profile update</dt>
              <dd className="text-right text-sm text-slate-200">
                {new Date(player.updatedAt).toLocaleString()}
              </dd>
            </div>
          </dl>
        </section>

        <section className="rounded-2xl border border-slate-800 bg-slate-900 p-5">
          <h2 className="font-semibold text-white">Wallet overview</h2>

          <div className="mt-5 space-y-4">
            {[
              { title: "Play Wallet", wallet: playWallet },
              { title: "Main Wallet", wallet: mainWallet },
            ].map(({ title, wallet }) => (
              <div
                key={title}
                className="rounded-xl border border-slate-800 bg-slate-950 p-4"
              >
                <div className="flex items-center justify-between gap-3">
                  <p className="text-sm font-medium text-slate-200">{title}</p>
                  <span className="text-xs text-slate-500">
                    {wallet?.status ?? "Not available"}
                  </span>
                </div>
                <p className="mt-3 text-xl font-bold text-white tabular-nums">
                  {wallet ? money(wallet.balance) : "—"}
                </p>
                <p className="mt-2 text-xs text-slate-500">
                  Reserved:{" "}
                  {wallet ? money(wallet.reservedAmount) : "—"}
                </p>
              </div>
            ))}
          </div>
        </section>
      </div>

      {data.permissions.canChangeStatus && (
        <section className="rounded-2xl border border-slate-800 bg-slate-900 p-5">
          <div className="flex items-start gap-3">
            <div className="rounded-xl bg-amber-500/10 p-2 text-amber-400">
              <AlertTriangle size={19} />
            </div>
            <div>
              <h2 className="font-semibold text-white">
                Account status management
              </h2>
              <p className="mt-1 text-sm text-slate-400">
                Status changes are recorded in the admin audit log.
              </p>
            </div>
          </div>

          {player.status === "CLOSED" ? (
            <p className="mt-5 rounded-xl border border-red-500/20 bg-red-500/10 p-4 text-sm text-red-300">
              This account is permanently closed and cannot be reopened here.
            </p>
          ) : (
            <form onSubmit={updateStatus} className="mt-5 space-y-4">
              <div>
                <label
                  htmlFor="player-status"
                  className="mb-2 block text-sm font-medium text-slate-300"
                >
                  New account status
                </label>
                <select
                  id="player-status"
                  value={newStatus}
                  onChange={(event) =>
                    setNewStatus(event.target.value as PlayerStatus)
                  }
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-3 text-sm text-white outline-none focus:border-indigo-500 sm:max-w-sm"
                >
                  {STATUS_OPTIONS.filter(
                    (status) => status !== "CLOSED" || player.status !== "CLOSED",
                  ).map((status) => (
                    <option key={status} value={status}>
                      {status}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="status-reason"
                  className="mb-2 block text-sm font-medium text-slate-300"
                >
                  Reason for this change
                </label>
                <textarea
                  id="status-reason"
                  value={reason}
                  onChange={(event) => setReason(event.target.value)}
                  rows={3}
                  maxLength={500}
                  placeholder="Explain why this account status is changing..."
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-3 text-sm text-white outline-none placeholder:text-slate-500 focus:border-indigo-500"
                />
                <p className="mt-1 text-right text-xs text-slate-500">
                  {reason.length}/500
                </p>
              </div>

              <button
                type="submit"
                disabled={
                  saving ||
                  newStatus === player.status ||
                  reason.trim().length < 5
                }
                className="rounded-xl bg-indigo-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-40"
              >
                {saving ? "Updating..." : "Update account status"}
              </button>
            </form>
          )}
        </section>
      )}

      {!data.permissions.canChangeStatus && (
        <div className="rounded-xl border border-slate-800 bg-slate-900 p-4 text-sm text-slate-400">
          Your admin role has view-only access to player accounts.
        </div>
      )}
    </div>
  );
}
