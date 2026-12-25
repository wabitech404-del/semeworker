
"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowUpRight,
  CheckCircle2,
  Copy,
  CreditCard,
  ExternalLink,
  Gift,
  Loader2,
  RefreshCw,
  Save,
  Settings2,
  ShieldCheck,
  Smartphone,
  Trophy,
  Users,
  Zap,
} from "lucide-react";

type WalletType = "PLAY" | "MAIN";
type PaymentMethod = "TELEBIRR" | "CBE";
type LeaderboardPeriod = "TODAY" | "WEEK" | "MONTH" | "ALL_TIME";

type ReferralSettings = {
  id: string;
  isEnabled: boolean;
  referrerRewardEnabled: boolean;
  referrerRewardAmount: string;
  referrerWalletType: WalletType;
  referredPlayerRewardEnabled: boolean;
  referredPlayerRewardAmount: string;
  referredPlayerWalletType: WalletType;
  minQualifyingDeposit: string;
  createdAt: string;
  updatedAt: string;
};

type PaymentAccount = {
  id: string;
  method: PaymentMethod;
  accountName: string;
  accountNumber: string;
  instructions: string | null;
  isEnabled: boolean;
  verificationMode: "MANUAL" | "AUTOMATIC";
  createdAt: string;
  updatedAt: string;
};

type PaymentForm = {
  accountName: string;
  accountNumber: string;
  instructions: string;
  isEnabled: boolean;
};

type RewardConfig = {
  id: string;
  rank: number;
  rewardAmount: string;
  isActive: boolean;
};

const PERIODS: { value: LeaderboardPeriod; label: string }[] = [
  { value: "TODAY", label: "Today" },
  { value: "WEEK", label: "Weekly" },
  { value: "MONTH", label: "Monthly" },
  { value: "ALL_TIME", label: "All time" },
];

const EMPTY_PAYMENT_FORM: PaymentForm = {
  accountName: "",
  accountNumber: "",
  instructions: "",
  isEnabled: false,
};

const DEFAULT_REFERRAL_SETTINGS: ReferralSettings = {
  id: "global",
  isEnabled: false,
  referrerRewardEnabled: false,
  referrerRewardAmount: "0",
  referrerWalletType: "PLAY",
  referredPlayerRewardEnabled: false,
  referredPlayerRewardAmount: "0",
  referredPlayerWalletType: "PLAY",
  minQualifyingDeposit: "10",
  createdAt: "",
  updatedAt: "",
};

async function readJson<T>(response: Response): Promise<T> {
  const result = await response.json();

  if (!response.ok) {
    throw new Error(
      result?.error || result?.message || "The request could not be completed.",
    );
  }

  return result as T;
}

function SectionHeading({
  icon: Icon,
  title,
  description,
}: {
  icon: React.ElementType;
  title: string;
  description: string;
}) {
  return (
    <div className="mb-5 flex items-start gap-3">
      <div className="rounded-xl border border-white/10 bg-white/[0.06] p-2.5">
        <Icon className="h-5 w-5 text-cyan-300" />
      </div>
      <div>
        <h2 className="text-base font-semibold text-white">{title}</h2>
        <p className="mt-1 text-sm text-slate-400">{description}</p>
      </div>
    </div>
  );
}

function Field({
  label,
  value,
  onChange,
  type = "text",
  placeholder,
  disabled = false,
  min,
  step,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  type?: string;
  placeholder?: string;
  disabled?: boolean;
  min?: string;
  step?: string;
}) {
  return (
    <label className="block">
      <span className="mb-2 block text-sm font-medium text-slate-300">
        {label}
      </span>
      <input
        type={type}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        disabled={disabled}
        min={min}
        step={step}
        className="w-full rounded-xl border border-white/10 bg-slate-950/70 px-3.5 py-3 text-sm text-white outline-none transition placeholder:text-slate-600 focus:border-cyan-500/60 focus:ring-2 focus:ring-cyan-500/10 disabled:cursor-not-allowed disabled:opacity-50"
      />
    </label>
  );
}

function Toggle({
  label,
  description,
  checked,
  onChange,
  disabled = false,
}: {
  label: string;
  description?: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <div className="flex items-center justify-between gap-4">
      <div className="min-w-0">
        <p className="text-sm font-medium text-white">{label}</p>
        {description && (
          <p className="mt-1 text-xs leading-5 text-slate-400">
            {description}
          </p>
        )}
      </div>

      <button
        type="button"
        role="switch"
        aria-checked={checked}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={`relative h-6 w-11 shrink-0 rounded-full transition disabled:cursor-not-allowed disabled:opacity-50 ${
          checked ? "bg-cyan-500" : "bg-slate-700"
        }`}
      >
        <span
          className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition ${
            checked ? "left-[22px]" : "left-0.5"
          }`}
        />
      </button>
    </div>
  );
}

function SelectField({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: { value: string; label: string }[];
}) {
  return (
    <label className="block">
      <span className="mb-2 block text-sm font-medium text-slate-300">
        {label}
      </span>
      <select
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="w-full rounded-xl border border-white/10 bg-slate-950/70 px-3.5 py-3 text-sm text-white outline-none focus:border-cyan-500/60"
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </label>
  );
}

export default function SystemSettingsPage() {
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [saving, setSaving] = useState("");

  const [automationEnabled, setAutomationEnabled] = useState(false);

  const [accounts, setAccounts] = useState<
    Record<PaymentMethod, PaymentForm>
  >({
    TELEBIRR: { ...EMPTY_PAYMENT_FORM },
    CBE: { ...EMPTY_PAYMENT_FORM },
  });

  const [referral, setReferral] = useState<ReferralSettings>(
    DEFAULT_REFERRAL_SETTINGS,
  );

  const [period, setPeriod] = useState<LeaderboardPeriod>("TODAY");
  const [rewards, setRewards] = useState<RewardConfig[]>([]);
  const [leaderboardLoading, setLeaderboardLoading] = useState(false);

    const [pairingCode, setPairingCode] = useState("");
  const [pairingExpiresAt, setPairingExpiresAt] = useState("");
  const [pairingLoading, setPairingLoading] = useState(false);
  const [pairingCopied, setPairingCopied] = useState(false);

  const loadMainSettings = useCallback(async () => {
    const [automationResponse, paymentResponse, referralResponse] =
      await Promise.all([
        fetch("/api/admin/game-automation", {
          cache: "no-store",
        }),
        fetch("/api/admin/payment-accounts", {
          cache: "no-store",
        }),
        fetch("/api/admin/referrals/settings", {
          cache: "no-store",
        }),
      ]);

    const [automationData, paymentData, referralData] =
      await Promise.all([
        readJson<{
          automation: {
            enabled: boolean;
          };
        }>(automationResponse),
        readJson<{
          accounts: PaymentAccount[];
        }>(paymentResponse),
        readJson<{
          settings: ReferralSettings;
        }>(referralResponse),
      ]);

    setAutomationEnabled(automationData.automation.enabled);
    setReferral(referralData.settings);

    const nextAccounts: Record<PaymentMethod, PaymentForm> = {
      TELEBIRR: { ...EMPTY_PAYMENT_FORM },
      CBE: { ...EMPTY_PAYMENT_FORM },
    };

    for (const account of paymentData.accounts) {
      nextAccounts[account.method] = {
        accountName: account.accountName || "",
        accountNumber: account.accountNumber || "",
        instructions: account.instructions || "",
        isEnabled: account.isEnabled,
      };
    }

    setAccounts(nextAccounts);
  }, []);

  const loadLeaderboardRewards = useCallback(async () => {
    setLeaderboardLoading(true);

    try {
      const response = await fetch(
        `/api/admin/leaderboards?period=${period}`,
        { cache: "no-store" },
      );

      const data = await readJson<{
        rewardConfigs: RewardConfig[];
      }>(response);

      setRewards(
        [...data.rewardConfigs].sort((a, b) => a.rank - b.rank),
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to load leaderboard rewards.",
      );
    } finally {
      setLeaderboardLoading(false);
    }
  }, [period]);

  useEffect(() => {
    let active = true;

    const load = async () => {
      try {
        const [automationResponse, paymentResponse, referralResponse] =
          await Promise.all([
            fetch("/api/admin/game-automation", {
              cache: "no-store",
            }),
            fetch("/api/admin/payment-accounts", {
              cache: "no-store",
            }),
            fetch("/api/admin/referrals/settings", {
              cache: "no-store",
            }),
          ]);

        const [automationData, paymentData, referralData] =
          await Promise.all([
            readJson<{
              automation: { enabled: boolean };
            }>(automationResponse),
            readJson<{ accounts: PaymentAccount[] }>(paymentResponse),
            readJson<{ settings: ReferralSettings }>(referralResponse),
          ]);

        if (!active) return;

        setAutomationEnabled(automationData.automation.enabled);
        setReferral(referralData.settings);

        const nextAccounts: Record<PaymentMethod, PaymentForm> = {
          TELEBIRR: { ...EMPTY_PAYMENT_FORM },
          CBE: { ...EMPTY_PAYMENT_FORM },
        };

        for (const account of paymentData.accounts) {
          nextAccounts[account.method] = {
            accountName: account.accountName || "",
            accountNumber: account.accountNumber || "",
            instructions: account.instructions || "",
            isEnabled: account.isEnabled,
          };
        }

        setAccounts(nextAccounts);
        setError("");
      } catch (err) {
        if (!active) return;
        setError(
          err instanceof Error
            ? err.message
            : "Unable to load system settings.",
        );
      } finally {
        if (active) setLoading(false);
      }
    };

    void load();

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;

    const load = async () => {
      setLeaderboardLoading(true);

      try {
        const response = await fetch(
          `/api/admin/leaderboards?period=${period}`,
          { cache: "no-store" },
        );

        const data = await readJson<{
          rewardConfigs: RewardConfig[];
        }>(response);

        if (!active) return;

        setRewards(
          [...data.rewardConfigs].sort((a, b) => a.rank - b.rank),
        );
      } catch (err) {
        if (!active) return;
        setError(
          err instanceof Error
            ? err.message
            : "Unable to load leaderboard rewards.",
        );
      } finally {
        if (active) setLeaderboardLoading(false);
      }
    };

    void load();

    return () => {
      active = false;
    };
  }, [period]);

  const refreshAll = async () => {
    setRefreshing(true);
    setError("");
    setNotice("");

    try {
      await loadMainSettings();
      await loadLeaderboardRewards();
      setNotice("Settings refreshed successfully.");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to refresh settings.",
      );
    } finally {
      setRefreshing(false);
    }
  };

  const updateAutomation = async (enabled: boolean) => {
    setSaving("automation");
    setError("");
    setNotice("");

    try {
      const response = await fetch("/api/admin/game-automation", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ enabled }),
      });

      const data = await readJson<{
        automation: { enabled: boolean };
        message: string;
      }>(response);

      setAutomationEnabled(data.automation.enabled);
      setNotice(data.message || "Game automation updated.");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to update automation.",
      );
    } finally {
      setSaving("");
    }
  };

  const updatePaymentField = (
    method: PaymentMethod,
    field: keyof PaymentForm,
    value: string | boolean,
  ) => {
    setAccounts((current) => ({
      ...current,
      [method]: {
        ...current[method],
        [field]: value,
      },
    }));
  };

  const savePaymentAccount = async (method: PaymentMethod) => {
    const account = accounts[method];

    if (!account.accountName.trim() || !account.accountNumber.trim()) {
      setError(`Enter the account name and account number for ${method}.`);
      return;
    }

    setSaving(`payment-${method}`);
    setError("");
    setNotice("");

    try {
      const response = await fetch("/api/admin/payment-accounts", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          method,
          accountName: account.accountName.trim(),
          accountNumber: account.accountNumber.trim(),
          instructions: account.instructions.trim(),
          isEnabled: account.isEnabled,
        }),
      });

      const data = await readJson<{
        message: string;
        account: PaymentAccount;
      }>(response);

      setNotice(data.message || `${method} account saved.`);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : `Unable to save ${method} account.`,
      );
    } finally {
      setSaving("");
    }
  };

  const updateReferralField = <K extends keyof ReferralSettings>(
    field: K,
    value: ReferralSettings[K],
  ) => {
    setReferral((current) => ({
      ...current,
      [field]: value,
    }));
  };

  const saveReferralSettings = async () => {
    setSaving("referral");
    setError("");
    setNotice("");

    try {
      const response = await fetch("/api/admin/referrals/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          isEnabled: referral.isEnabled,
          referrerRewardEnabled: referral.referrerRewardEnabled,
          referrerRewardAmount: referral.referrerRewardAmount,
          referrerWalletType: referral.referrerWalletType,
          referredPlayerRewardEnabled:
            referral.referredPlayerRewardEnabled,
          referredPlayerRewardAmount:
            referral.referredPlayerRewardAmount,
          referredPlayerWalletType:
            referral.referredPlayerWalletType,
          minQualifyingDeposit: referral.minQualifyingDeposit,
        }),
      });

      const data = await readJson<{
        message: string;
        settings: ReferralSettings;
        rewardProcessing?: {
          status: "COMPLETED" | "NOT_RUN" | "FAILED";
          reason?: string;
        };
      }>(response);

      setReferral(data.settings);

      if (data.rewardProcessing?.status === "FAILED") {
        setNotice(
          "Referral settings were saved, but qualified rewards could not be processed. They can be retried later.",
        );
      } else if (data.rewardProcessing?.status === "NOT_RUN") {
        setNotice(
          "Referral settings saved. The referral program is disabled, so reward processing was not run.",
        );
      } else {
        setNotice(data.message || "Referral settings saved.");
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to save referral settings.",
      );
    } finally {
      setSaving("");
    }
  };

  const updateReward = (
    rank: number,
    field: "rewardAmount" | "isActive",
    value: string | boolean,
  ) => {
    setRewards((current) =>
      current.map((reward) =>
        reward.rank === rank
          ? { ...reward, [field]: value }
          : reward,
      ),
    );
  };

  const saveLeaderboardRewards = async () => {
    setSaving("leaderboard");
    setError("");
    setNotice("");

    try {
      const response = await fetch("/api/admin/leaderboards", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          period,
          rewards: rewards.map((reward) => ({
            rank: reward.rank,
            rewardAmount: reward.rewardAmount,
            isActive: reward.isActive,
          })),
        }),
      });

      const data = await readJson<{
        success: boolean;
        message: string;
      }>(response);

      setNotice(data.message || "Leaderboard rewards saved.");
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to save leaderboard rewards.",
      );
    } finally {
      setSaving("");
    }
  };

    const generateBridgePairingCode = async () => {
    setPairingLoading(true);
    setPairingCode("");
    setPairingExpiresAt("");
    setPairingCopied(false);
    setError("");
    setNotice("");

    try {
      const response = await fetch("/api/admin/bridge/pairing-codes", {
        method: "POST",
        cache: "no-store",
        headers: {
          "Content-Type": "application/json",
        },
      });

      const data = await readJson<{
        message: string;
        pairingCode: string;
        expiresAt: string;
      }>(response);

      setPairingCode(data.pairingCode);
      setPairingExpiresAt(data.expiresAt);
      setNotice(data.message || "Bridge pairing code generated.");
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to generate the bridge pairing code.",
      );
    } finally {
      setPairingLoading(false);
    }
  };

  const copyBridgePairingCode = async () => {
    if (!pairingCode) return;

    try {
      await navigator.clipboard.writeText(pairingCode);
      setPairingCopied(true);
      setNotice("Pairing code copied to clipboard.");
    } catch {
      setError("Unable to copy the pairing code. Please copy it manually.");
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <div className="flex items-center gap-3 text-sm text-slate-400">
          <Loader2 className="h-5 w-5 animate-spin text-cyan-400" />
          Loading system settings...
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-7xl space-y-6 pb-12">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <div className="mb-2 flex items-center gap-2 text-xs font-medium uppercase tracking-[0.18em] text-cyan-400">
            <Settings2 className="h-4 w-4" />
            Administration
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">
            System settings
          </h1>
          <p className="mt-2 max-w-2xl text-sm text-slate-400">
            Manage automation, payment accounts, referral rewards, and
            leaderboard reward configuration.
          </p>
        </div>

        <button
          type="button"
          onClick={refreshAll}
          disabled={refreshing}
          className="inline-flex items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/[0.05] px-4 py-2.5 text-sm font-medium text-slate-200 transition hover:bg-white/10 disabled:opacity-50"
        >
          <RefreshCw
            className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`}
          />
          Refresh settings
        </button>
      </div>

      {error && (
        <div className="flex items-start gap-3 rounded-xl border border-red-500/20 bg-red-500/[0.08] p-4 text-sm text-red-300">
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" />
          <p>{error}</p>
        </div>
      )}

      {notice && (
        <div className="flex items-start gap-3 rounded-xl border border-emerald-500/20 bg-emerald-500/[0.07] p-4 text-sm text-emerald-300">
          <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0" />
          <p>{notice}</p>
        </div>
      )}

      {/* Quick links */}
      <div className="grid gap-3 sm:grid-cols-2">
        <Link
          href="/admin/game-settings"
          className="group flex items-center justify-between rounded-2xl border border-white/10 bg-slate-900/60 p-4 transition hover:border-cyan-500/30 hover:bg-slate-900"
        >
          <div className="flex items-center gap-3">
            <div className="rounded-xl bg-cyan-500/10 p-2.5 text-cyan-300">
              <Zap className="h-5 w-5" />
            </div>
            <div>
              <p className="font-semibold text-white">Game configuration</p>
              <p className="mt-1 text-xs text-slate-400">
                Card prices, draw timing, and game rules
              </p>
            </div>
          </div>
          <ArrowUpRight className="h-5 w-5 text-slate-500 transition group-hover:text-cyan-300" />
        </Link>

        <Link
          href="/admin/promotions"
          className="group flex items-center justify-between rounded-2xl border border-white/10 bg-slate-900/60 p-4 transition hover:border-cyan-500/30 hover:bg-slate-900"
        >
          <div className="flex items-center gap-3">
            <div className="rounded-xl bg-purple-500/10 p-2.5 text-purple-300">
              <Gift className="h-5 w-5" />
            </div>
            <div>
              <p className="font-semibold text-white">Promotions</p>
              <p className="mt-1 text-xs text-slate-400">
                Promo codes, limits, and promotional rewards
              </p>
            </div>
          </div>
          <ArrowUpRight className="h-5 w-5 text-slate-500 transition group-hover:text-cyan-300" />
        </Link>
      </div>

      {/* Game automation */}
      <section className="rounded-2xl border border-white/10 bg-slate-900/60 p-5 sm:p-6">
        <SectionHeading
          icon={Zap}
          title="Game automation"
          description="Control automatic round scheduling and lifecycle execution."
        />

        <div className="rounded-xl border border-white/10 bg-slate-950/50 p-4">
          <Toggle
            label="Enable automatic game lifecycle"
            description="When enabled, the game worker can automatically manage round transitions and create or open subsequent rounds according to your configured schedule."
            checked={automationEnabled}
            onChange={updateAutomation}
            disabled={saving === "automation"}
          />

          <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-white/[0.07] pt-4">
            <span
              className={`inline-flex items-center gap-2 rounded-full px-3 py-1 text-xs font-medium ${
                automationEnabled
                  ? "bg-emerald-500/10 text-emerald-300"
                  : "bg-slate-700/40 text-slate-400"
              }`}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  automationEnabled ? "bg-emerald-400" : "bg-slate-500"
                }`}
              />
              {automationEnabled ? "Automation enabled" : "Automation disabled"}
            </span>

            {saving === "automation" && (
              <span className="inline-flex items-center gap-2 text-xs text-slate-400">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                Saving...
              </span>
            )}
          </div>
        </div>

        <p className="mt-3 text-xs leading-5 text-amber-300/80">
          Important: enabling this setting does not start the background
          worker process. The game worker must be running in your deployment
          environment for automatic round processing to occur.
        </p>
      </section>

      {/* Payment accounts */}
      <section className="rounded-2xl border border-white/10 bg-slate-900/60 p-5 sm:p-6">
        <SectionHeading
          icon={CreditCard}
          title="Payment accounts"
          description="Configure the Telebirr and CBE accounts used for manual deposits."
        />

        <div className="grid gap-5 lg:grid-cols-2">
          {(["TELEBIRR", "CBE"] as const).map((method) => {
            const account = accounts[method];
            const isSaving = saving === `payment-${method}`;

            return (
              <div
                key={method}
                className="rounded-xl border border-white/10 bg-slate-950/50 p-4"
              >
                <div className="mb-4 flex items-center justify-between">
                  <div>
                    <h3 className="font-semibold text-white">{method}</h3>
                    <p className="mt-1 text-xs text-slate-500">
                      Manual payment configuration
                    </p>
                  </div>
                  <span
                    className={`rounded-full px-2.5 py-1 text-xs ${
                      account.isEnabled
                        ? "bg-emerald-500/10 text-emerald-300"
                        : "bg-slate-700/40 text-slate-400"
                    }`}
                  >
                    {account.isEnabled ? "Enabled" : "Disabled"}
                  </span>
                </div>

                <div className="space-y-4">
                  <Field
                    label="Account name"
                    value={account.accountName}
                    onChange={(value) =>
                      updatePaymentField(method, "accountName", value)
                    }
                    placeholder="Enter account holder name"
                  />

                  <Field
                    label="Account number"
                    value={account.accountNumber}
                    onChange={(value) =>
                      updatePaymentField(method, "accountNumber", value)
                    }
                    placeholder="Enter payment account number"
                  />

                  <label className="block">
                    <span className="mb-2 block text-sm font-medium text-slate-300">
                      Payment instructions
                    </span>
                    <textarea
                      value={account.instructions}
                      onChange={(event) =>
                        updatePaymentField(
                          method,
                          "instructions",
                          event.target.value,
                        )
                      }
                      rows={3}
                      placeholder="Instructions shown to players..."
                      className="w-full resize-y rounded-xl border border-white/10 bg-slate-950/70 px-3.5 py-3 text-sm text-white outline-none placeholder:text-slate-600 focus:border-cyan-500/60"
                    />
                  </label>

                  <Toggle
                    label={`Enable ${method}`}
                    description="Allow players to use this payment method."
                    checked={account.isEnabled}
                    onChange={(value) =>
                      updatePaymentField(method, "isEnabled", value)
                    }
                    disabled={isSaving}
                  />

                  <button
                    type="button"
                    onClick={() => savePaymentAccount(method)}
                    disabled={!!saving}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-cyan-500 px-4 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-cyan-400 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {isSaving ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Save className="h-4 w-4" />
                    )}
                    {isSaving ? "Saving..." : `Save ${method} account`}
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        <p className="mt-4 text-xs leading-5 text-slate-500">
          Payment account details are sensitive. Only authorized administrators
          should access this page. Account numbers must never be written to
          audit logs.
        </p>
      </section>

                  {/* Android SMS Bridge */}
      <section className="rounded-2xl border border-white/10 bg-slate-900/60 p-5 sm:p-6">
        <SectionHeading
          icon={Smartphone}
          title="Android SMS Bridge"
          description="Securely connect your Android payment SMS bridge to TENKIR BINGO."
        />

        <div className="space-y-5">
          <div className="rounded-xl border border-cyan-500/20 bg-cyan-500/[0.05] p-4">
            <div className="flex items-start gap-3">
              <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-cyan-300" />

              <div>
                <p className="text-sm font-semibold text-white">
                  Secure device pairing
                </p>

                <p className="mt-1 text-xs leading-6 text-slate-400">
                  Generate a temporary pairing code to register your Android
                  SMS Bridge device. The code is single-use and expires after
                  10 minutes.
                </p>
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-white/10 bg-slate-950/50 p-4">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h3 className="font-semibold text-white">
                  Device pairing code
                </h3>

                <p className="mt-1 text-xs leading-5 text-slate-400">
                  Generate a code and enter it in the Android SMS Bridge app.
                </p>
              </div>

              <button
                type="button"
                onClick={generateBridgePairingCode}
                disabled={pairingLoading}
                className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-cyan-500 px-4 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-cyan-400 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {pairingLoading ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Smartphone className="h-4 w-4" />
                )}

                {pairingLoading
                  ? "Generating..."
                  : pairingCode
                    ? "Generate new code"
                    : "Generate pairing code"}
              </button>
            </div>

            {pairingCode && (
              <div className="mt-5 space-y-4 border-t border-white/[0.07] pt-5">
                <div>
                  <div className="mb-2 flex items-center justify-between gap-3">
                    <span className="text-xs font-medium uppercase tracking-wider text-slate-400">
                      Your one-time pairing code
                    </span>

                    <span className="rounded-full bg-amber-500/10 px-2.5 py-1 text-xs font-medium text-amber-300">
                      Expires in 10 minutes
                    </span>
                  </div>

                  <div className="rounded-xl border border-cyan-500/20 bg-slate-900 p-4">
                    <p className="break-all font-mono text-sm leading-7 text-cyan-300 sm:text-base">
                      {pairingCode}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={copyBridgePairingCode}
                    className="inline-flex items-center gap-2 rounded-xl border border-white/10 bg-white/[0.05] px-4 py-2.5 text-sm font-medium text-white transition hover:bg-white/10"
                  >
                    <Copy className="h-4 w-4" />
                    {pairingCopied ? "Copied" : "Copy code"}
                  </button>

                  {pairingExpiresAt && (
                    <p className="text-xs text-slate-400">
                      Expires at:{" "}
                      <span className="font-medium text-slate-300">
                        {new Date(pairingExpiresAt).toLocaleString()}
                      </span>
                    </p>
                  )}
                </div>

                <p className="text-xs leading-5 text-amber-300/80">
                  Keep this code private. It can only be used once. Generating
                  another code does not automatically invalidate an existing
                  unexpired code.
                </p>
              </div>
            )}
          </div>

          <div className="rounded-xl border border-white/10 bg-slate-950/50 p-4">
            <p className="text-sm font-medium text-white">
              How to connect your Android device
            </p>

            <ol className="mt-3 space-y-2 text-xs leading-5 text-slate-400">
              <li>1. Generate a pairing code above.</li>
              <li>2. Open the TENKIR SMS Bridge Android application.</li>
              <li>3. Enter the pairing code in the device pairing screen.</li>
              <li>4. Complete registration and confirm the device is paired.</li>
            </ol>
          </div>
        </div>
      </section>

      {/* Referral settings */}
      <section className="rounded-2xl border border-white/10 bg-slate-900/60 p-5 sm:p-6">
        <SectionHeading
          icon={Users}
          title="Referral program"
          description="Configure referral eligibility and rewards for both the referrer and the invited player."
        />

        <div className="space-y-5">
          <div className="rounded-xl border border-white/10 bg-slate-950/50 p-4">
            <Toggle
              label="Enable referral program"
              description="Allow referral qualification and reward processing."
              checked={referral.isEnabled}
              onChange={(value) => updateReferralField("isEnabled", value)}
            />
          </div>

          <div className="grid gap-5 lg:grid-cols-2">
            <div className="space-y-4 rounded-xl border border-white/10 bg-slate-950/50 p-4">
              <Toggle
                label="Reward the referrer"
                description="Give a reward to the player who invited the new player."
                checked={referral.referrerRewardEnabled}
                onChange={(value) =>
                  updateReferralField("referrerRewardEnabled", value)
                }
              />

              <Field
                label="Referrer reward amount (ETB)"
                type="number"
                min="0"
                step="0.01"
                value={referral.referrerRewardAmount}
                onChange={(value) =>
                  updateReferralField("referrerRewardAmount", value)
                }
                disabled={!referral.referrerRewardEnabled}
              />

              <SelectField
                label="Referrer reward wallet"
                value={referral.referrerWalletType}
                onChange={(value) =>
                  updateReferralField(
                    "referrerWalletType",
                    value as WalletType,
                  )
                }
                options={[
                  { value: "PLAY", label: "Play Wallet" },
                  { value: "MAIN", label: "Main Wallet" },
                ]}
              />
            </div>

            <div className="space-y-4 rounded-xl border border-white/10 bg-slate-950/50 p-4">
              <Toggle
                label="Reward the invited player"
                description="Give a reward to the newly registered player."
                checked={referral.referredPlayerRewardEnabled}
                onChange={(value) =>
                  updateReferralField("referredPlayerRewardEnabled", value)
                }
              />

              <Field
                label="Invited player reward amount (ETB)"
                type="number"
                min="0"
                step="0.01"
                value={referral.referredPlayerRewardAmount}
                onChange={(value) =>
                  updateReferralField("referredPlayerRewardAmount", value)
                }
                disabled={!referral.referredPlayerRewardEnabled}
              />

              <SelectField
                label="Invited player reward wallet"
                value={referral.referredPlayerWalletType}
                onChange={(value) =>
                  updateReferralField(
                    "referredPlayerWalletType",
                    value as WalletType,
                  )
                }
                options={[
                  { value: "PLAY", label: "Play Wallet" },
                  { value: "MAIN", label: "Main Wallet" },
                ]}
              />
            </div>
          </div>

          <div className="max-w-md rounded-xl border border-white/10 bg-slate-950/50 p-4">
            <Field
              label="Minimum qualifying deposit (ETB)"
              type="number"
              min="0.01"
              step="0.01"
              value={referral.minQualifyingDeposit}
              onChange={(value) =>
                updateReferralField("minQualifyingDeposit", value)
              }
            />
            <p className="mt-2 text-xs leading-5 text-slate-500">
              The invited player must make an approved deposit meeting this
              minimum before referral rewards qualify.
            </p>
          </div>

          <div className="flex flex-col justify-between gap-3 border-t border-white/[0.07] pt-4 sm:flex-row sm:items-center">
            <p className="text-xs leading-5 text-slate-500">
              Saving enabled referral settings may also process previously
              qualified, pending referral rewards.
            </p>

            <button
              type="button"
              onClick={saveReferralSettings}
              disabled={!!saving}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-cyan-500 px-5 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-cyan-400 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {saving === "referral" ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Save className="h-4 w-4" />
              )}
              {saving === "referral" ? "Saving..." : "Save referral settings"}
            </button>
          </div>
        </div>
      </section>

      {/* Leaderboard rewards */}
      <section className="rounded-2xl border border-white/10 bg-slate-900/60 p-5 sm:p-6">
        <SectionHeading
          icon={Trophy}
          title="Leaderboard rewards"
          description="Configure reward amounts and activation for each leaderboard period and rank."
        />

        <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div className="w-full sm:max-w-xs">
            <SelectField
              label="Leaderboard period"
              value={period}
              onChange={(value) =>
                setPeriod(value as LeaderboardPeriod)
              }
              options={PERIODS}
            />
          </div>

          <button
            type="button"
            onClick={loadLeaderboardRewards}
            disabled={leaderboardLoading}
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/[0.05] px-4 py-2.5 text-sm text-slate-300 transition hover:bg-white/10 disabled:opacity-50"
          >
            <RefreshCw
              className={`h-4 w-4 ${
                leaderboardLoading ? "animate-spin" : ""
              }`}
            />
            Reload rewards
          </button>
        </div>

        {leaderboardLoading ? (
          <div className="flex items-center justify-center gap-2 py-10 text-sm text-slate-400">
            <Loader2 className="h-5 w-5 animate-spin" />
            Loading reward configuration...
          </div>
        ) : rewards.length === 0 ? (
          <div className="rounded-xl border border-dashed border-white/10 py-10 text-center">
            <Trophy className="mx-auto h-8 w-8 text-slate-600" />
            <p className="mt-3 text-sm font-medium text-slate-300">
              No reward configurations found
            </p>
            <p className="mt-1 text-xs text-slate-500">
              There are no configured reward ranks for this period yet.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-white/10">
            <table className="w-full min-w-[520px] text-left text-sm">
              <thead className="bg-white/[0.04] text-xs uppercase tracking-wide text-slate-400">
                <tr>
                  <th className="px-4 py-3 font-medium">Rank</th>
                  <th className="px-4 py-3 font-medium">
                    Reward amount (ETB)
                  </th>
                  <th className="px-4 py-3 text-center font-medium">
                    Active
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.07]">
                {rewards.map((reward) => (
                  <tr key={reward.id}>
                    <td className="px-4 py-3 font-semibold text-white">
                      #{reward.rank}
                    </td>
                    <td className="px-4 py-3">
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={reward.rewardAmount}
                        onChange={(event) =>
                          updateReward(
                            reward.rank,
                            "rewardAmount",
                            event.target.value,
                          )
                        }
                        className="w-40 rounded-lg border border-white/10 bg-slate-950 px-3 py-2 text-sm text-white outline-none focus:border-cyan-500/60"
                      />
                    </td>
                    <td className="px-4 py-3 text-center">
                      <input
                        type="checkbox"
                        checked={reward.isActive}
                        onChange={(event) =>
                          updateReward(
                            reward.rank,
                            "isActive",
                            event.target.checked,
                          )
                        }
                        className="h-4 w-4 accent-cyan-500"
                        aria-label={`Enable reward for rank ${reward.rank}`}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="mt-5 flex justify-end">
          <button
            type="button"
            onClick={saveLeaderboardRewards}
            disabled={!!saving || leaderboardLoading || rewards.length === 0}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-cyan-500 px-5 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-cyan-400 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {saving === "leaderboard" ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Save className="h-4 w-4" />
            )}
            {saving === "leaderboard" ? "Saving..." : "Save leaderboard rewards"}
          </button>
        </div>

        <p className="mt-3 text-xs leading-5 text-slate-500">
          This updates reward configuration only. It does not automatically
          prepare or pay leaderboard rewards.
        </p>
      </section>

      {/* Security note */}
      <div className="flex items-start gap-3 rounded-2xl border border-amber-500/15 bg-amber-500/[0.04] p-4">
        <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-amber-300" />
        <div>
          <p className="text-sm font-semibold text-amber-200">
            Sensitive configuration
          </p>
          <p className="mt-1 text-xs leading-5 text-slate-400">
            Changes to payment accounts, referral rewards, automation, and
            leaderboard rewards should be made only by an authorized Owner.
            Review the audit log after making important configuration changes.
          </p>
          <Link
            href="/admin/audit"
            className="mt-2 inline-flex items-center gap-1.5 text-xs font-semibold text-cyan-300 hover:text-cyan-200"
          >
            Open audit logs
            <ExternalLink className="h-3.5 w-3.5" />
          </Link>
        </div>
      </div>
    </div>
  );
}
