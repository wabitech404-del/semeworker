
"use client";

import { useCallback, useEffect, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Info,
  Landmark,
  Loader2,
  Save,
  ShieldCheck,
  WalletCards,
} from "lucide-react";

type PaymentMethod = "TELEBIRR" | "CBE";

type PaymentAccount = {
  id: string;
  method: PaymentMethod;
  accountName: string;
  accountNumber: string;
  instructions: string | null;
  isEnabled: boolean;
  verificationMode: "MANUAL" | "AUTOMATIC";
  createdAt?: string;
  updatedAt: string;
};

type PaymentAccountDraft = {
  accountName: string;
  accountNumber: string;
  instructions: string;
  isEnabled: boolean;
  verificationMode: "MANUAL" | "AUTOMATIC";
};

type Drafts = Record<PaymentMethod, PaymentAccountDraft>;

const EMPTY_DRAFT: PaymentAccountDraft = {
  accountName: "",
  accountNumber: "",
  instructions: "",
  isEnabled: false,
  verificationMode: "MANUAL",
};

const METHODS: {
  value: PaymentMethod;
  label: string;
  description: string;
}[] = [
  {
    value: "TELEBIRR",
    label: "Telebirr",
    description: "Configure your Telebirr receiving account.",
  },
  {
    value: "CBE",
    label: "CBE Mobile Banking",
    description: "Configure your Commercial Bank of Ethiopia account.",
  },
];

function createEmptyDrafts(): Drafts {
  return {
    TELEBIRR: { ...EMPTY_DRAFT },
    CBE: { ...EMPTY_DRAFT },
  };
}

export default function PaymentAccountsPage() {
  const [accounts, setAccounts] = useState<
    Partial<Record<PaymentMethod, PaymentAccount>>
  >({});
  const [drafts, setDrafts] = useState<Drafts>(createEmptyDrafts);
  const [selectedMethod, setSelectedMethod] =
    useState<PaymentMethod>("TELEBIRR");

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const loadAccounts = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const response = await fetch("/api/admin/payment-accounts", {
        method: "GET",
        cache: "no-store",
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(
          result.error ?? "Unable to load payment account settings.",
        );
      }

      const nextAccounts: Partial<
        Record<PaymentMethod, PaymentAccount>
      > = {};

      const nextDrafts = createEmptyDrafts();

      for (const account of result.accounts as PaymentAccount[]) {
        nextAccounts[account.method] = account;

        nextDrafts[account.method] = {
          accountName: account.accountName,
          accountNumber: account.accountNumber,
          instructions: account.instructions ?? "",
          isEnabled: account.isEnabled,
          verificationMode: account.verificationMode ?? "MANUAL",
        };
      }

      setAccounts(nextAccounts);
      setDrafts(nextDrafts);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to load payment account settings.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

useEffect(() => {
  let cancelled = false;

  async function loadInitialAccounts() {
    setLoading(true);
    setError("");

    try {
      const response = await fetch("/api/admin/payment-accounts", {
        method: "GET",
        cache: "no-store",
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(
          result.error ?? "Unable to load payment account settings.",
        );
      }

      if (cancelled) return;

      const nextAccounts: Partial<
        Record<PaymentMethod, PaymentAccount>
      > = {};

      const nextDrafts = createEmptyDrafts();

      for (const account of result.accounts as PaymentAccount[]) {
        nextAccounts[account.method] = account;

        nextDrafts[account.method] = {
          accountName: account.accountName,
          accountNumber: account.accountNumber,
          instructions: account.instructions ?? "",
          isEnabled: account.isEnabled,
          verificationMode: account.verificationMode ?? "MANUAL",
        };
      }

      setAccounts(nextAccounts);
      setDrafts(nextDrafts);
    } catch (err) {
      if (cancelled) return;

      setError(
        err instanceof Error
          ? err.message
          : "Unable to load payment account settings.",
      );
    } finally {
      if (!cancelled) {
        setLoading(false);
      }
    }
  }

  void loadInitialAccounts();

  return () => {
    cancelled = true;
  };
}, []);

  const currentDraft = drafts[selectedMethod];
  const currentAccount = accounts[selectedMethod];

  function updateDraft(
    field: keyof PaymentAccountDraft,
    value: string | boolean,
  ) {
    setDrafts((previous) => ({
      ...previous,
      [selectedMethod]: {
        ...previous[selectedMethod],
        [field]: value,
      },
    }));

    setSuccess("");
    setError("");
  }

  async function handleSubmit(
    event: React.FormEvent<HTMLFormElement>,
  ) {
    event.preventDefault();

    setSaving(true);
    setError("");
    setSuccess("");

    try {
      const response = await fetch("/api/admin/payment-accounts", {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          method: selectedMethod,
          accountName: currentDraft.accountName,
          accountNumber: currentDraft.accountNumber,
          instructions: currentDraft.instructions,
          isEnabled: currentDraft.isEnabled,
          verificationMode: currentDraft.verificationMode,
        }),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(
          result.error ?? "Unable to save payment account settings.",
        );
      }

      const savedAccount = result.account as PaymentAccount;

      setAccounts((previous) => ({
        ...previous,
        [savedAccount.method]: savedAccount,
      }));

      setDrafts((previous) => ({
        ...previous,
        [savedAccount.method]: {
          accountName: savedAccount.accountName,
          accountNumber: savedAccount.accountNumber,
          instructions: savedAccount.instructions ?? "",
          isEnabled: savedAccount.isEnabled,
          verificationMode: savedAccount.verificationMode,
        },
      }));

      setSuccess(result.message ?? "Payment account saved successfully.");
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to save payment account settings.",
      );
    } finally {
      setSaving(false);
    }
  }

  const configuredCount = Object.values(accounts).filter(Boolean).length;
  const enabledCount = Object.values(accounts).filter(
    (account) => account?.isEnabled,
  ).length;

  return (
    <div className="mx-auto w-full max-w-7xl space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <div className="flex items-center gap-2 text-sm text-gray-500">
            <WalletCards className="h-4 w-4" />
            Finance
            <span>/</span>
            Payment accounts
          </div>

          <h1 className="mt-2 text-2xl font-bold tracking-tight text-gray-950 dark:text-white">
            Payment accounts
          </h1>

          <p className="mt-1 max-w-2xl text-sm text-gray-500 dark:text-gray-400">
            Manage the Telebirr and CBE accounts players use when submitting
            deposit requests.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadAccounts()}
          disabled={loading || saving}
          className="inline-flex items-center justify-center gap-2 rounded-lg border border-gray-200 bg-white px-4 py-2.5 text-sm font-medium text-gray-700 transition hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-60 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-200 dark:hover:bg-gray-800"
        >
          {loading ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <WalletCards className="h-4 w-4" />
          )}
          Refresh
        </button>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-gray-900">
          <div className="flex items-center justify-between">
            <p className="text-sm text-gray-500 dark:text-gray-400">
              Configured accounts
            </p>
            <Landmark className="h-5 w-5 text-gray-400" />
          </div>
          <p className="mt-3 text-2xl font-bold text-gray-950 dark:text-white">
            {configuredCount}/2
          </p>
        </div>

        <div className="rounded-xl border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-gray-900">
          <div className="flex items-center justify-between">
            <p className="text-sm text-gray-500 dark:text-gray-400">
              Enabled methods
            </p>
            <CheckCircle2 className="h-5 w-5 text-emerald-500" />
          </div>
          <p className="mt-3 text-2xl font-bold text-gray-950 dark:text-white">
            {enabledCount}/2
          </p>
        </div>

        <div className="rounded-xl border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-gray-900">
          <div className="flex items-center justify-between">
            <p className="text-sm text-gray-500 dark:text-gray-400">
              Verification
            </p>
            <ShieldCheck className="h-5 w-5 text-gray-400" />
          </div>
          <p className="mt-3 text-lg font-bold text-gray-950 dark:text-white">
            {Object.values(accounts).filter(
              (account) => account?.verificationMode === "AUTOMATIC",
            ).length} automatic
          </p>
          <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
            Payment methods configured for automatic verification.
          </p>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-[280px_minmax(0,1fr)]">
        <aside className="space-y-3">
          <h2 className="px-1 text-sm font-semibold text-gray-700 dark:text-gray-300">
            Payment methods
          </h2>

          {METHODS.map((method) => {
            const isSelected = selectedMethod === method.value;
            const account = accounts[method.value];

            return (
              <button
                key={method.value}
                type="button"
                onClick={() => {
                  setSelectedMethod(method.value);
                  setError("");
                  setSuccess("");
                }}
                className={`w-full rounded-xl border p-4 text-left transition ${
                  isSelected
                    ? "border-blue-500 bg-blue-50/70 dark:border-blue-500 dark:bg-blue-500/10"
                    : "border-gray-200 bg-white hover:border-gray-300 dark:border-gray-800 dark:bg-gray-900 dark:hover:border-gray-700"
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-gray-100 dark:bg-gray-800">
                      <Landmark className="h-5 w-5 text-gray-600 dark:text-gray-300" />
                    </div>

                    <div>
                      <p className="font-semibold text-gray-900 dark:text-white">
                        {method.label}
                      </p>
                      <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                        {account ? "Configured" : "Not configured"}
                      </p>
                    </div>
                  </div>

                  <span
                    className={`mt-1 h-2.5 w-2.5 shrink-0 rounded-full ${
                      account?.isEnabled
                        ? "bg-emerald-500"
                        : "bg-gray-300 dark:bg-gray-600"
                    }`}
                  />
                </div>

                <p className="mt-3 text-xs text-gray-500 dark:text-gray-400">
                  {method.description}
                </p>
              </button>
            );
          })}
        </aside>

        <section className="min-w-0 rounded-xl border border-gray-200 bg-white dark:border-gray-800 dark:bg-gray-900">
          <div className="border-b border-gray-200 p-5 dark:border-gray-800">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-lg font-semibold text-gray-950 dark:text-white">
                  {METHODS.find(
                    (method) => method.value === selectedMethod,
                  )?.label}{" "}
                  account settings
                </h2>
                <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
                  Set the receiving account details shown to players.
                </p>
              </div>

              <span
                className={`inline-flex w-fit items-center rounded-full px-3 py-1 text-xs font-medium ${
                  currentDraft.isEnabled
                    ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-400"
                    : "bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-400"
                }`}
              >
                {currentDraft.isEnabled ? "Enabled" : "Disabled"}
              </span>
            </div>
          </div>

          {loading ? (
            <div className="flex min-h-72 items-center justify-center gap-3 text-sm text-gray-500">
              <Loader2 className="h-5 w-5 animate-spin" />
              Loading payment accounts...
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-6 p-5">
              {error && (
                <div
                  role="alert"
                  className="flex items-start gap-3 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-300"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <p>{error}</p>
                </div>
              )}

              {success && (
                <div
                  role="status"
                  className="flex items-start gap-3 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-700 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-300"
                >
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                  <p>{success}</p>
                </div>
              )}

              <div className="grid gap-5 sm:grid-cols-2">
                <div className="space-y-2">
                  <label
                    htmlFor="accountName"
                    className="text-sm font-medium text-gray-700 dark:text-gray-300"
                  >
                    Account holder name
                  </label>
                  <input
                    id="accountName"
                    type="text"
                    maxLength={120}
                    required
                    value={currentDraft.accountName}
                    onChange={(event) =>
                      updateDraft("accountName", event.target.value)
                    }
                    placeholder="Enter account holder name"
                    className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-sm text-gray-900 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 dark:border-gray-700 dark:bg-gray-950 dark:text-white"
                  />
                </div>

                <div className="space-y-2">
                  <label
                    htmlFor="accountNumber"
                    className="text-sm font-medium text-gray-700 dark:text-gray-300"
                  >
                    Account number / phone number
                  </label>
                  <input
                    id="accountNumber"
                    type="text"
                    maxLength={80}
                    required
                    value={currentDraft.accountNumber}
                    onChange={(event) =>
                      updateDraft("accountNumber", event.target.value)
                    }
                    placeholder="Enter receiving account number"
                    className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-sm text-gray-900 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 dark:border-gray-700 dark:bg-gray-950 dark:text-white"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <label
                  htmlFor="instructions"
                  className="text-sm font-medium text-gray-700 dark:text-gray-300"
                >
                  Payment instructions
                </label>
                <textarea
                  id="instructions"
                  rows={5}
                  maxLength={1000}
                  value={currentDraft.instructions}
                  onChange={(event) =>
                    updateDraft("instructions", event.target.value)
                  }
                  placeholder="Explain how players should transfer money and what information they must submit."
                  className="w-full resize-y rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-sm text-gray-900 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 dark:border-gray-700 dark:bg-gray-950 dark:text-white"
                />
                <p className="text-right text-xs text-gray-400">
                  {currentDraft.instructions.length}/1000
                </p>
              </div>

              <div className="space-y-2">
                <label
                  htmlFor="verificationMode"
                  className="text-sm font-medium text-gray-700 dark:text-gray-300"
                >
                  Deposit verification mode
                </label>
                <select
                  id="verificationMode"
                  value={currentDraft.verificationMode}
                  onChange={(event) =>
                    updateDraft(
                      "verificationMode",
                      event.target.value as "MANUAL" | "AUTOMATIC",
                    )
                  }
                  className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-sm text-gray-900 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 dark:border-gray-700 dark:bg-gray-950 dark:text-white"
                >
                  <option value="MANUAL">Manual review</option>
                  <option value="AUTOMATIC">Automatic verification</option>
                </select>
                <p className="text-xs leading-5 text-gray-500 dark:text-gray-400">
                  Manual review requires an authorized Finance Admin or Owner
                  to approve each matched deposit. Automatic verification can
                  approve eligible deposits when a trusted incoming SMS matches
                  the submitted payment. CBE Bank SMS remains manual-review only.
                </p>
              </div>

              <div className="rounded-lg border border-gray-200 p-4 dark:border-gray-800">
                <label className="flex cursor-pointer items-start gap-3">
                  <input
                    type="checkbox"
                    checked={currentDraft.isEnabled}
                    onChange={(event) =>
                      updateDraft("isEnabled", event.target.checked)
                    }
                    className="mt-1 h-4 w-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                  />

                  <span>
                    <span className="block text-sm font-semibold text-gray-900 dark:text-white">
                      Enable this payment method
                    </span>
                    <span className="mt-1 block text-xs leading-5 text-gray-500 dark:text-gray-400">
                      When enabled, players can select this method and submit
                      deposit requests. Disable it to stop new deposit
                      submissions through this method.
                    </span>
                  </span>
                </label>
              </div>

              <div className="flex items-start gap-3 rounded-lg bg-blue-50 p-3 text-sm text-blue-800 dark:bg-blue-500/10 dark:text-blue-300">
                <Info className="mt-0.5 h-4 w-4 shrink-0" />
                <p>
                  {currentDraft.verificationMode === "MANUAL"
                    ? "Manual mode: a submitted deposit will not credit the player's Play Wallet until an authorized Finance Admin or Owner approves it."
                    : "Automatic mode: eligible deposits may be approved after a trusted SMS bridge payment is matched. Unmatched or ambiguous payments still require review."}
                </p>
              </div>

              <div className="flex flex-col-reverse gap-3 border-t border-gray-200 pt-5 sm:flex-row sm:items-center sm:justify-between dark:border-gray-800">
                <p className="text-xs text-gray-500 dark:text-gray-400">
                  {currentAccount?.updatedAt
                    ? `Last updated: ${new Date(
                        currentAccount.updatedAt,
                      ).toLocaleString()}`
                    : "This payment method has not been configured yet."}
                </p>

                <button
                  type="submit"
                  disabled={saving || loading}
                  className="inline-flex items-center justify-center gap-2 rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {saving ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Save className="h-4 w-4" />
                  )}
                  {saving ? "Saving..." : "Save account settings"}
                </button>
              </div>
            </form>
          )}
        </section>
      </div>
    </div>
  );
}
