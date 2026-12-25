
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  BadgePercent,
  Check,
  Gift,
  Loader2,
  Plus,
  RefreshCw,
  Search,
  Settings2,
  Users,
  X,
} from "lucide-react";

type RewardType = "FIXED_AMOUNT" | "PERCENTAGE";
type WalletType = "PLAY" | "MAIN";
type RewardBasis = "FIRST_APPROVED_DEPOSIT" | "CARD_PURCHASE";

interface PromoRedemption {
  id: string;
  redeemedAt: string;
  status: "PENDING" | "REWARDED" | "REJECTED";
  rewardAmount: string | null;
  walletType: WalletType | null;
  user?: {
    id: string;
    firstName?: string | null;
    lastName?: string | null;
    telegramUsername?: string | null;
  };
}

interface PromoCode {
  id: string;
  code: string;
  rewardType: RewardType;
  rewardValue: string;
  walletType: WalletType;
  maxRedemptions: number | null;
  perUserLimit: number;
  redeemedCount: number;
  startsAt: string | null;
  expiresAt: string | null;
  isActive: boolean;
  rewardBasis: RewardBasis;
  minQualifyingAmount: string | null;
  createdAt: string;
  _count?: {
    redemptions: number;
  };
  redemptions?: PromoRedemption[];
}

interface PromoResponse {
  promoCodes: PromoCode[];
  total: number;
}

interface ReferralSettings {
  isEnabled: boolean;
  referrerRewardEnabled: boolean;
  referrerRewardAmount: string;
  referrerWalletType: WalletType;
  referredPlayerRewardEnabled: boolean;
  referredPlayerRewardAmount: string;
  referredPlayerWalletType: WalletType;
  minQualifyingDeposit: string;
}

interface PromoForm {
  code: string;
  rewardType: RewardType;
  rewardValue: string;
  walletType: WalletType;
  maxRedemptions: string;
  perUserLimit: string;
  startsAt: string;
  expiresAt: string;
  isActive: boolean;
  rewardBasis: RewardBasis;
  minQualifyingAmount: string;
}

const EMPTY_PROMO_FORM: PromoForm = {
  code: "",
  rewardType: "FIXED_AMOUNT",
  rewardValue: "",
  walletType: "PLAY",
  maxRedemptions: "",
  perUserLimit: "1",
  startsAt: "",
  expiresAt: "",
  isActive: true,
  rewardBasis: "FIRST_APPROVED_DEPOSIT",
  minQualifyingAmount: "",
};

const EMPTY_REFERRAL_SETTINGS: ReferralSettings = {
  isEnabled: false,
  referrerRewardEnabled: false,
  referrerRewardAmount: "0",
  referrerWalletType: "PLAY",
  referredPlayerRewardEnabled: false,
  referredPlayerRewardAmount: "0",
  referredPlayerWalletType: "PLAY",
  minQualifyingDeposit: "10",
};

type Tab = "PROMOS" | "REFERRALS";

async function readApiError(response: Response) {
  const data = await response.json().catch(() => null);

  return (
    data?.error ||
    data?.message ||
    `Request failed (${response.status}).`
  );
}

function formatMoney(value: string | number | null | undefined) {
  return `${Number(value ?? 0).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })} ETB`;
}

function formatDate(value: string | null | undefined) {
  if (!value) return "—";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "—";

  return new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

function toDateTimeLocal(value: string | null) {
  if (!value) return "";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "";

  const offset = date.getTimezoneOffset() * 60_000;

  return new Date(date.getTime() - offset)
    .toISOString()
    .slice(0, 16);
}

function statusStyle(status: string) {
  switch (status) {
    case "REWARDED":
      return "border-emerald-500/20 bg-emerald-500/10 text-emerald-400";
    case "PENDING":
      return "border-amber-500/20 bg-amber-500/10 text-amber-400";
    case "REJECTED":
      return "border-red-500/20 bg-red-500/10 text-red-400";
    default:
      return "border-slate-700 bg-slate-800 text-slate-400";
  }
}

function inputClass() {
  return "w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-white outline-none transition placeholder:text-slate-600 focus:border-amber-500";
}

function selectClass() {
  return inputClass();
}

function sectionClass() {
  return "rounded-2xl border border-slate-800 bg-slate-900";
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return (
    typeof value === "object" &&
    value !== null &&
    !Array.isArray(value)
  );
}

function parseReferralSettings(data: unknown): ReferralSettings {
  const root = isRecord(data) ? data : {};

  const nested = root.settings ?? root.referralSettings;

  const settings = isRecord(nested) ? nested : root;

  return {
    isEnabled:
      typeof settings.isEnabled === "boolean"
        ? settings.isEnabled
        : false,

    referrerRewardEnabled:
      typeof settings.referrerRewardEnabled === "boolean"
        ? settings.referrerRewardEnabled
        : false,

    referrerRewardAmount: String(
      settings.referrerRewardAmount ?? "0",
    ),

    referrerWalletType:
      settings.referrerWalletType === "MAIN" ? "MAIN" : "PLAY",

    referredPlayerRewardEnabled:
      typeof settings.referredPlayerRewardEnabled === "boolean"
        ? settings.referredPlayerRewardEnabled
        : false,

    referredPlayerRewardAmount: String(
      settings.referredPlayerRewardAmount ?? "0",
    ),

    referredPlayerWalletType:
      settings.referredPlayerWalletType === "MAIN"
        ? "MAIN"
        : "PLAY",

    minQualifyingDeposit: String(
      settings.minQualifyingDeposit ?? "10",
    ),
  };
}

function promoToForm(promo: PromoCode): PromoForm {
  return {
    code: promo.code,
    rewardType: promo.rewardType,
    rewardValue: String(promo.rewardValue),
    walletType: promo.walletType,
    maxRedemptions:
      promo.maxRedemptions === null
        ? ""
        : String(promo.maxRedemptions),
    perUserLimit: String(promo.perUserLimit),
    startsAt: toDateTimeLocal(promo.startsAt),
    expiresAt: toDateTimeLocal(promo.expiresAt),
    isActive: promo.isActive,
    rewardBasis: promo.rewardBasis,
    minQualifyingAmount:
      promo.minQualifyingAmount === null
        ? ""
        : String(promo.minQualifyingAmount),
  };
}

function promoFormPayload(form: PromoForm) {
  return {
    code: form.code.trim().toUpperCase(),
    rewardType: form.rewardType,
    rewardValue: form.rewardValue,
    walletType: form.walletType,
    maxRedemptions:
      form.maxRedemptions.trim() === ""
        ? null
        : Number(form.maxRedemptions),
    perUserLimit: Number(form.perUserLimit),
    startsAt: form.startsAt
      ? new Date(form.startsAt).toISOString()
      : null,
    expiresAt: form.expiresAt
      ? new Date(form.expiresAt).toISOString()
      : null,
    isActive: form.isActive,
    rewardBasis: form.rewardBasis,
    minQualifyingAmount:
      form.minQualifyingAmount.trim() === ""
        ? null
        : form.minQualifyingAmount,
  };
}

function FieldLabel({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <label className="mb-1.5 block text-xs font-medium text-slate-400">
      {children}
    </label>
  );
}

function Toggle({
  checked,
  onChange,
  label,
  description,
  disabled = false,
}: {
  checked: boolean;
  onChange: (value: boolean) => void;
  label: string;
  description?: string;
  disabled?: boolean;
}) {
  return (
    <div className="flex items-center justify-between gap-4">
      <div>
        <p className="text-sm font-medium text-white">{label}</p>
        {description && (
          <p className="mt-1 text-xs text-slate-500">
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
          checked ? "bg-amber-500" : "bg-slate-700"
        }`}
      >
        <span
          className={`absolute top-1 h-4 w-4 rounded-full bg-white transition ${
            checked ? "left-6" : "left-1"
          }`}
        />
      </button>
    </div>
  );
}

export default function AdminPromotionsPage() {
  const [activeTab, setActiveTab] = useState<Tab>("PROMOS");

  const [promoCodes, setPromoCodes] = useState<PromoCode[]>([]);
  const [totalPromoCodes, setTotalPromoCodes] = useState(0);

  const [promoLoading, setPromoLoading] = useState(true);
  const [promoError, setPromoError] = useState("");
  const [promoNotice, setPromoNotice] = useState("");

  const [searchInput, setSearchInput] = useState("");
  const [activeFilter, setActiveFilter] = useState("ALL");

  const [formOpen, setFormOpen] = useState(false);
  const [editingPromo, setEditingPromo] =
    useState<PromoCode | null>(null);
  const [promoForm, setPromoForm] =
    useState<PromoForm>(EMPTY_PROMO_FORM);
  const [promoSaving, setPromoSaving] = useState(false);
  const [busyPromoId, setBusyPromoId] = useState<string | null>(
    null,
  );

  const [referralSettings, setReferralSettings] =
    useState<ReferralSettings>(EMPTY_REFERRAL_SETTINGS);
  const [referralLoading, setReferralLoading] = useState(true);
  const [referralSaving, setReferralSaving] = useState(false);
  const [referralError, setReferralError] = useState("");
  const [referralNotice, setReferralNotice] = useState("");

  const loadPromoCodes = useCallback(async () => {
    setPromoLoading(true);
    setPromoError("");

    try {
      const response = await fetch("/api/admin/promotions", {
        method: "GET",
        cache: "no-store",
      });

      if (!response.ok) {
        throw new Error(await readApiError(response));
      }

      const data: PromoResponse = await response.json();

      setPromoCodes(data.promoCodes ?? []);
      setTotalPromoCodes(data.total ?? data.promoCodes?.length ?? 0);
    } catch (error) {
      setPromoError(
        error instanceof Error
          ? error.message
          : "Unable to load promo codes.",
      );
    } finally {
      setPromoLoading(false);
    }
  }, []);

  const loadReferralSettings = useCallback(async () => {
    setReferralLoading(true);
    setReferralError("");

    try {
      const response = await fetch(
        "/api/admin/referrals/settings",
        {
          method: "GET",
          cache: "no-store",
        },
      );

      if (!response.ok) {
        throw new Error(await readApiError(response));
      }

      const data = await response.json();

      setReferralSettings(parseReferralSettings(data));
    } catch (error) {
      setReferralError(
        error instanceof Error
          ? error.message
          : "Unable to load referral settings.",
      );
    } finally {
      setReferralLoading(false);
    }
  }, []);

useEffect(() => {
  const timer = window.setTimeout(() => {
    void loadPromoCodes();
    void loadReferralSettings();
  }, 0);

  return () => window.clearTimeout(timer);
}, [loadPromoCodes, loadReferralSettings]);

  const filteredPromoCodes = useMemo(() => {
    const search = searchInput.trim().toUpperCase();

    return promoCodes.filter((promo) => {
      const matchesSearch =
        !search || promo.code.toUpperCase().includes(search);

      const matchesStatus =
        activeFilter === "ALL" ||
        (activeFilter === "ACTIVE" && promo.isActive) ||
        (activeFilter === "INACTIVE" && !promo.isActive);

      return matchesSearch && matchesStatus;
    });
  }, [promoCodes, searchInput, activeFilter]);

  const activePromoCount = promoCodes.filter(
    (promo) => promo.isActive,
  ).length;

  const totalRedemptions = promoCodes.reduce(
    (total, promo) =>
      total + (promo._count?.redemptions ?? promo.redeemedCount ?? 0),
    0,
  );

  const openCreateForm = () => {
    setEditingPromo(null);
    setPromoForm(EMPTY_PROMO_FORM);
    setPromoError("");
    setPromoNotice("");
    setFormOpen(true);
  };

  const openEditForm = (promo: PromoCode) => {
    setEditingPromo(promo);
    setPromoForm(promoToForm(promo));
    setPromoError("");
    setPromoNotice("");
    setFormOpen(true);
  };

  const closePromoForm = () => {
    if (promoSaving) return;

    setFormOpen(false);
    setEditingPromo(null);
    setPromoForm(EMPTY_PROMO_FORM);
  };

  function updatePromoField<K extends keyof PromoForm>(
    field: K,
    value: PromoForm[K],
  ) {
    setPromoForm((current) => ({
      ...current,
      [field]: value,
    }));
  }

  async function submitPromoForm(
    event: React.FormEvent<HTMLFormElement>,
  ) {
    event.preventDefault();

    setPromoSaving(true);
    setPromoError("");
    setPromoNotice("");

    try {
      const payload = promoFormPayload(promoForm);

      const response = await fetch(
        editingPromo
          ? `/api/admin/promotions/${editingPromo.id}`
          : "/api/admin/promotions",
        {
          method: editingPromo ? "PATCH" : "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify(payload),
        },
      );

      if (!response.ok) {
        throw new Error(await readApiError(response));
      }

      setFormOpen(false);
      setEditingPromo(null);
      setPromoForm(EMPTY_PROMO_FORM);
      setPromoNotice(
        editingPromo
          ? "Promo code updated successfully."
          : "Promo code created successfully.",
      );

      await loadPromoCodes();
    } catch (error) {
      setPromoError(
        error instanceof Error
          ? error.message
          : "Unable to save promo code.",
      );
    } finally {
      setPromoSaving(false);
    }
  }

  async function togglePromoStatus(promo: PromoCode) {
    const action = promo.isActive ? "deactivate" : "activate";

    if (
      !window.confirm(
        `Are you sure you want to ${action} promo code ${promo.code}?`,
      )
    ) {
      return;
    }

    setBusyPromoId(promo.id);
    setPromoError("");
    setPromoNotice("");

    try {
      const response = await fetch(
        `/api/admin/promotions/${promo.id}`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            isActive: !promo.isActive,
          }),
        },
      );

      if (!response.ok) {
        throw new Error(await readApiError(response));
      }

      setPromoNotice(
        promo.isActive
          ? `${promo.code} has been deactivated.`
          : `${promo.code} has been activated.`,
      );

      await loadPromoCodes();
    } catch (error) {
      setPromoError(
        error instanceof Error
          ? error.message
          : "Unable to update promo status.",
      );
    } finally {
      setBusyPromoId(null);
    }
  }

  function updateReferralField<K extends keyof ReferralSettings>(
    field: K,
    value: ReferralSettings[K],
  ) {
    setReferralSettings((current) => ({
      ...current,
      [field]: value,
    }));
  }

  async function saveReferralSettings(
    event: React.FormEvent<HTMLFormElement>,
  ) {
    event.preventDefault();

    setReferralSaving(true);
    setReferralError("");
    setReferralNotice("");

    try {
      const payload = {
        isEnabled: referralSettings.isEnabled,
        referrerRewardEnabled:
          referralSettings.referrerRewardEnabled,
        referrerRewardAmount:
          referralSettings.referrerRewardAmount,
        referrerWalletType:
          referralSettings.referrerWalletType,
        referredPlayerRewardEnabled:
          referralSettings.referredPlayerRewardEnabled,
        referredPlayerRewardAmount:
          referralSettings.referredPlayerRewardAmount,
        referredPlayerWalletType:
          referralSettings.referredPlayerWalletType,
        minQualifyingDeposit:
          referralSettings.minQualifyingDeposit,
      };

      const response = await fetch(
        "/api/admin/referrals/settings",
        {
          method: "PUT",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify(payload),
        },
      );

      if (!response.ok) {
        throw new Error(await readApiError(response));
      }

      const data = await response.json();

      setReferralSettings(parseReferralSettings(data));
      setReferralNotice(
        data.message || "Referral settings saved successfully.",
      );
    } catch (error) {
      setReferralError(
        error instanceof Error
          ? error.message
          : "Unable to save referral settings.",
      );
    } finally {
      setReferralSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Page heading */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2 text-sm text-slate-400">
            <Gift size={16} className="text-amber-400" />
            <span>Growth management</span>
          </div>

          <h1 className="mt-2 text-2xl font-bold text-white">
            Promos & Referrals
          </h1>

          <p className="mt-1 text-sm text-slate-400">
            Manage promotional campaigns and player referral rewards.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            void loadPromoCodes();
            void loadReferralSettings();
          }}
          disabled={promoLoading || referralLoading}
          className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-700 bg-slate-900 px-4 py-2.5 text-sm font-medium text-slate-200 transition hover:bg-slate-800 disabled:opacity-50"
        >
          <RefreshCw
            size={16}
            className={
              promoLoading || referralLoading ? "animate-spin" : ""
            }
          />
          Refresh
        </button>
      </div>

      {/* Summary cards */}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <div className={sectionClass() + " p-4"}>
          <div className="flex items-center justify-between">
            <p className="text-sm text-slate-400">Total promo codes</p>
            <BadgePercent size={19} className="text-amber-400" />
          </div>
          <p className="mt-3 text-2xl font-bold tabular-nums text-white">
            {promoLoading ? "—" : totalPromoCodes.toLocaleString()}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            All created promo codes
          </p>
        </div>

        <div className={sectionClass() + " p-4"}>
          <div className="flex items-center justify-between">
            <p className="text-sm text-slate-400">Active promo codes</p>
            <Check size={19} className="text-emerald-400" />
          </div>
          <p className="mt-3 text-2xl font-bold tabular-nums text-emerald-400">
            {promoLoading ? "—" : activePromoCount.toLocaleString()}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Currently enabled codes
          </p>
        </div>

        <div className={sectionClass() + " p-4"}>
          <div className="flex items-center justify-between">
            <p className="text-sm text-slate-400">Total redemptions</p>
            <Gift size={19} className="text-blue-400" />
          </div>
          <p className="mt-3 text-2xl font-bold tabular-nums text-blue-400">
            {promoLoading ? "—" : totalRedemptions.toLocaleString()}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Recorded promo redemption entries
          </p>
        </div>

        <div className={sectionClass() + " p-4"}>
          <div className="flex items-center justify-between">
            <p className="text-sm text-slate-400">Referral program</p>
            <Users size={19} className="text-amber-400" />
          </div>
          <p
            className={`mt-3 text-2xl font-bold ${
              referralSettings.isEnabled
                ? "text-emerald-400"
                : "text-slate-400"
            }`}
          >
            {referralLoading
              ? "—"
              : referralSettings.isEnabled
                ? "Enabled"
                : "Disabled"}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Global referral program status
          </p>
        </div>
      </div>

      {/* Main tabs */}
      <div className="flex flex-wrap gap-2 border-b border-slate-800">
        <button
          type="button"
          onClick={() => setActiveTab("PROMOS")}
          className={`inline-flex items-center gap-2 border-b-2 px-4 py-3 text-sm font-semibold transition ${
            activeTab === "PROMOS"
              ? "border-amber-400 text-amber-400"
              : "border-transparent text-slate-400 hover:text-white"
          }`}
        >
          <BadgePercent size={16} />
          Promo codes
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("REFERRALS")}
          className={`inline-flex items-center gap-2 border-b-2 px-4 py-3 text-sm font-semibold transition ${
            activeTab === "REFERRALS"
              ? "border-amber-400 text-amber-400"
              : "border-transparent text-slate-400 hover:text-white"
          }`}
        >
          <Users size={16} />
          Referral settings
        </button>
      </div>

      {/* Promo codes tab */}
      {activeTab === "PROMOS" && (
        <div className="space-y-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-lg font-semibold text-white">
                Promo code management
              </h2>
              <p className="mt-1 text-sm text-slate-400">
                Create, edit, and control promotional codes.
              </p>
            </div>

            <button
              type="button"
              onClick={openCreateForm}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-amber-400 px-4 py-2.5 text-sm font-bold text-slate-950 transition hover:bg-amber-300"
            >
              <Plus size={17} />
              Create promo code
            </button>
          </div>

          {promoNotice && (
            <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/10 p-3 text-sm text-emerald-300">
              {promoNotice}
            </div>
          )}

          {promoError && !formOpen && (
            <div className="rounded-xl border border-red-500/20 bg-red-500/10 p-3 text-sm text-red-300">
              {promoError}
            </div>
          )}

          {/* Search and filters */}
          <div className={sectionClass() + " p-4"}>
            <div className="flex flex-col gap-3 sm:flex-row">
              <div className="relative flex-1">
                <Search
                  size={17}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500"
                />
                <input
                  value={searchInput}
                  onChange={(event) =>
                    setSearchInput(event.target.value)
                  }
                  placeholder="Search promo code..."
                  className={`${inputClass()} pl-10`}
                />
              </div>

              <select
                value={activeFilter}
                onChange={(event) =>
                  setActiveFilter(event.target.value)
                }
                className={`${selectClass()} sm:w-48`}
              >
                <option value="ALL">All codes</option>
                <option value="ACTIVE">Active only</option>
                <option value="INACTIVE">Inactive only</option>
              </select>
            </div>
          </div>

          {/* Promo table */}
          <div className={`${sectionClass()} overflow-hidden`}>
            <div className="flex items-center justify-between border-b border-slate-800 px-4 py-4">
              <h3 className="font-semibold text-white">
                Promo codes
              </h3>
              <span className="text-xs text-slate-500">
                {filteredPromoCodes.length} shown
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[1050px] text-left text-sm">
                <thead className="bg-slate-950/70 text-xs uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-4 py-3 font-medium">Code</th>
                    <th className="px-4 py-3 font-medium">Reward</th>
                    <th className="px-4 py-3 font-medium">Wallet</th>
                    <th className="px-4 py-3 font-medium">Redemptions</th>
                    <th className="px-4 py-3 font-medium">Per user</th>
                    <th className="px-4 py-3 font-medium">Expiry</th>
                    <th className="px-4 py-3 font-medium">Status</th>
                    <th className="px-4 py-3 text-right font-medium">
                      Actions
                    </th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-slate-800">
                  {promoLoading ? (
                    <tr>
                      <td
                        colSpan={8}
                        className="px-4 py-14 text-center text-slate-400"
                      >
                        <Loader2
                          size={20}
                          className="mx-auto mb-2 animate-spin"
                        />
                        Loading promo codes...
                      </td>
                    </tr>
                  ) : filteredPromoCodes.length === 0 ? (
                    <tr>
                      <td
                        colSpan={8}
                        className="px-4 py-14 text-center text-slate-400"
                      >
                        No promo codes found.
                      </td>
                    </tr>
                  ) : (
                    filteredPromoCodes.map((promo) => (
                      <tr
                        key={promo.id}
                        className="transition hover:bg-slate-800/40"
                      >
                        <td className="px-4 py-4">
                          <p className="font-bold tracking-wide text-white">
                            {promo.code}
                          </p>
                          <p className="mt-1 text-xs text-slate-500">
                            {promo.rewardBasis ===
                            "FIRST_APPROVED_DEPOSIT"
                              ? "First approved deposit"
                              : "Card purchase"}
                          </p>
                        </td>

                        <td className="px-4 py-4 font-semibold text-amber-400">
                          {promo.rewardType === "PERCENTAGE"
                            ? `${Number(promo.rewardValue)}%`
                            : formatMoney(promo.rewardValue)}
                        </td>

                        <td className="px-4 py-4 text-slate-300">
                          {promo.walletType}
                        </td>

                        <td className="px-4 py-4 text-slate-300 tabular-nums">
                          <span className="font-semibold text-white">
                            {promo.redeemedCount}
                          </span>
                          <span className="text-slate-500">
                            {" "}
                            / {promo.maxRedemptions ?? "Unlimited"}
                          </span>
                        </td>

                        <td className="px-4 py-4 text-slate-300 tabular-nums">
                          {promo.perUserLimit}
                        </td>

                        <td className="px-4 py-4 text-slate-400">
                          {formatDate(promo.expiresAt)}
                        </td>

                        <td className="px-4 py-4">
                          <span
                            className={`inline-flex rounded-full border px-2.5 py-1 text-xs font-medium ${
                              promo.isActive
                                ? "border-emerald-500/20 bg-emerald-500/10 text-emerald-400"
                                : "border-slate-700 bg-slate-800 text-slate-400"
                            }`}
                          >
                            {promo.isActive ? "Active" : "Inactive"}
                          </span>
                        </td>

                        <td className="px-4 py-4">
                          <div className="flex justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => openEditForm(promo)}
                              className="rounded-lg border border-slate-700 px-3 py-2 text-xs font-medium text-slate-200 transition hover:border-amber-500 hover:bg-amber-500/10"
                            >
                              Edit
                            </button>

                            <button
                              type="button"
                              disabled={busyPromoId === promo.id}
                              onClick={() =>
                                void togglePromoStatus(promo)
                              }
                              className={`rounded-lg border px-3 py-2 text-xs font-medium transition disabled:opacity-50 ${
                                promo.isActive
                                  ? "border-red-500/20 text-red-300 hover:bg-red-500/10"
                                  : "border-emerald-500/20 text-emerald-300 hover:bg-emerald-500/10"
                              }`}
                            >
                              {busyPromoId === promo.id
                                ? "Saving..."
                                : promo.isActive
                                  ? "Deactivate"
                                  : "Activate"}
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Recent redemption activity */}
          <div className={`${sectionClass()} overflow-hidden`}>
            <div className="border-b border-slate-800 px-4 py-4">
              <h3 className="font-semibold text-white">
                Recent redemption activity
              </h3>
              <p className="mt-1 text-xs text-slate-500">
                Recent records returned with each promo code.
              </p>
            </div>

            {(() => {
              const redemptions = promoCodes
                .flatMap((promo) =>
                  (promo.redemptions ?? []).map((redemption) => ({
                    ...redemption,
                    promoCode: promo.code,
                  })),
                )
                .sort(
                  (a, b) =>
                    new Date(b.redeemedAt).getTime() -
                    new Date(a.redeemedAt).getTime(),
                )
                .slice(0, 10);

              if (promoLoading) {
                return (
                  <div className="px-4 py-10 text-center text-sm text-slate-400">
                    Loading redemption activity...
                  </div>
                );
              }

              if (redemptions.length === 0) {
                return (
                  <div className="px-4 py-10 text-center text-sm text-slate-400">
                    No redemption activity available yet.
                  </div>
                );
              }

              return (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[700px] text-left text-sm">
                    <thead className="bg-slate-950/70 text-xs uppercase tracking-wide text-slate-500">
                      <tr>
                        <th className="px-4 py-3 font-medium">
                          Promo code
                        </th>
                        <th className="px-4 py-3 font-medium">
                          Player
                        </th>
                        <th className="px-4 py-3 font-medium">
                          Reward
                        </th>
                        <th className="px-4 py-3 font-medium">
                          Date
                        </th>
                        <th className="px-4 py-3 font-medium">
                          Status
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800">
                      {redemptions.map((redemption) => {
                        const playerName =
                          [
                            redemption.user?.firstName,
                            redemption.user?.lastName,
                          ]
                            .filter(Boolean)
                            .join(" ") ||
                          (redemption.user?.telegramUsername
                            ? `@${redemption.user.telegramUsername}`
                            : redemption.user?.id ?? "Player");

                        return (
                          <tr key={redemption.id}>
                            <td className="px-4 py-3 font-semibold text-white">
                              {redemption.promoCode}
                            </td>
                            <td className="px-4 py-3 text-slate-300">
                              {playerName}
                            </td>
                            <td className="px-4 py-3 text-slate-300">
                              {redemption.rewardAmount
                                ? formatMoney(redemption.rewardAmount)
                                : "Pending"}
                            </td>
                            <td className="px-4 py-3 text-slate-400">
                              {formatDate(redemption.redeemedAt)}
                            </td>
                            <td className="px-4 py-3">
                              <span
                                className={`inline-flex rounded-full border px-2.5 py-1 text-xs font-medium ${statusStyle(
                                  redemption.status,
                                )}`}
                              >
                                {redemption.status}
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              );
            })()}
          </div>
        </div>
      )}

      {/* Referral settings tab */}
      {activeTab === "REFERRALS" && (
        <div className="space-y-5">
          <div>
            <h2 className="text-lg font-semibold text-white">
              Referral program settings
            </h2>
            <p className="mt-1 text-sm text-slate-400">
              Configure eligibility and rewards for both players in a referral.
            </p>
          </div>

          {referralError && (
            <div className="rounded-xl border border-red-500/20 bg-red-500/10 p-3 text-sm text-red-300">
              {referralError}
            </div>
          )}

          {referralNotice && (
            <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/10 p-3 text-sm text-emerald-300">
              {referralNotice}
            </div>
          )}

          {referralLoading ? (
            <div className={`${sectionClass()} px-4 py-14 text-center text-slate-400`}>
              <Loader2
                size={22}
                className="mx-auto mb-2 animate-spin"
              />
              Loading referral settings...
            </div>
          ) : (
            <form
              onSubmit={saveReferralSettings}
              className="space-y-5"
            >
              <div className={`${sectionClass()} space-y-5 p-5`}>
                <div className="flex items-center gap-3">
                  <div className="rounded-xl bg-amber-500/10 p-2.5 text-amber-400">
                    <Settings2 size={20} />
                  </div>
                  <div>
                    <h3 className="font-semibold text-white">
                      Global referral controls
                    </h3>
                    <p className="text-xs text-slate-500">
                      Turn the referral program on or off.
                    </p>
                  </div>
                </div>

                <div className="border-t border-slate-800 pt-4">
                  <Toggle
                    checked={referralSettings.isEnabled}
                    onChange={(value) =>
                      updateReferralField("isEnabled", value)
                    }
                    label="Enable referral program"
                    description="New referral rewards can be processed when the program is enabled."
                  />
                </div>

                <div className="max-w-sm">
                  <FieldLabel>
                    Minimum qualifying deposit (ETB)
                  </FieldLabel>
                  <input
                    type="number"
                    min="0.01"
                    step="0.01"
                    required
                    value={referralSettings.minQualifyingDeposit}
                    onChange={(event) =>
                      updateReferralField(
                        "minQualifyingDeposit",
                        event.target.value,
                      )
                    }
                    className={inputClass()}
                  />
                  <p className="mt-1.5 text-xs text-slate-500">
                    The referred player&apos;s first approved deposit must meet this amount.
                  </p>
                </div>
              </div>

              <div className={`${sectionClass()} space-y-5 p-5`}>
                <div className="flex items-center gap-3">
                  <div className="rounded-xl bg-blue-500/10 p-2.5 text-blue-400">
                    <Users size={20} />
                  </div>
                  <div>
                    <h3 className="font-semibold text-white">
                      Referrer reward
                    </h3>
                    <p className="text-xs text-slate-500">
                      Reward the player who invited the new player.
                    </p>
                  </div>
                </div>

                <div className="border-t border-slate-800 pt-4">
                  <Toggle
                    checked={
                      referralSettings.referrerRewardEnabled
                    }
                    onChange={(value) =>
                      updateReferralField(
                        "referrerRewardEnabled",
                        value,
                      )
                    }
                    label="Enable referrer reward"
                    description="Credit the referring player's wallet after qualification."
                  />
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <FieldLabel>Reward amount (ETB)</FieldLabel>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      required
                      value={referralSettings.referrerRewardAmount}
                      onChange={(event) =>
                        updateReferralField(
                          "referrerRewardAmount",
                          event.target.value,
                        )
                      }
                      className={inputClass()}
                    />
                  </div>

                  <div>
                    <FieldLabel>Reward wallet</FieldLabel>
                    <select
                      value={referralSettings.referrerWalletType}
                      onChange={(event) =>
                        updateReferralField(
                          "referrerWalletType",
                          event.target.value as WalletType,
                        )
                      }
                      className={selectClass()}
                    >
                      <option value="PLAY">Play Wallet</option>
                      <option value="MAIN">Main Wallet</option>
                    </select>
                  </div>
                </div>
              </div>

              <div className={`${sectionClass()} space-y-5 p-5`}>
                <div className="flex items-center gap-3">
                  <div className="rounded-xl bg-emerald-500/10 p-2.5 text-emerald-400">
                    <Gift size={20} />
                  </div>
                  <div>
                    <h3 className="font-semibold text-white">
                      Referred player reward
                    </h3>
                    <p className="text-xs text-slate-500">
                      Reward the new player who joined through a referral.
                    </p>
                  </div>
                </div>

                <div className="border-t border-slate-800 pt-4">
                  <Toggle
                    checked={
                      referralSettings.referredPlayerRewardEnabled
                    }
                    onChange={(value) =>
                      updateReferralField(
                        "referredPlayerRewardEnabled",
                        value,
                      )
                    }
                    label="Enable referred player reward"
                    description="Credit the new player's wallet after their qualifying deposit."
                  />
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <FieldLabel>Reward amount (ETB)</FieldLabel>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      required
                      value={
                        referralSettings.referredPlayerRewardAmount
                      }
                      onChange={(event) =>
                        updateReferralField(
                          "referredPlayerRewardAmount",
                          event.target.value,
                        )
                      }
                      className={inputClass()}
                    />
                  </div>

                  <div>
                    <FieldLabel>Reward wallet</FieldLabel>
                    <select
                      value={
                        referralSettings.referredPlayerWalletType
                      }
                      onChange={(event) =>
                        updateReferralField(
                          "referredPlayerWalletType",
                          event.target.value as WalletType,
                        )
                      }
                      className={selectClass()}
                    >
                      <option value="PLAY">Play Wallet</option>
                      <option value="MAIN">Main Wallet</option>
                    </select>
                  </div>
                </div>
              </div>

              <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
                <button
                  type="button"
                  onClick={() => void loadReferralSettings()}
                  disabled={referralSaving}
                  className="rounded-xl border border-slate-700 px-5 py-2.5 text-sm font-medium text-slate-300 transition hover:bg-slate-800 disabled:opacity-50"
                >
                  Reset changes
                </button>

                <button
                  type="submit"
                  disabled={referralSaving}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-amber-400 px-5 py-2.5 text-sm font-bold text-slate-950 transition hover:bg-amber-300 disabled:opacity-50"
                >
                  {referralSaving ? (
                    <>
                      <Loader2 size={16} className="animate-spin" />
                      Saving...
                    </>
                  ) : (
                    <>
                      <Check size={16} />
                      Save referral settings
                    </>
                  )}
                </button>
              </div>
            </form>
          )}
        </div>
      )}

      {/* Create / edit promo form */}
      {formOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/70 p-4">
          <div className="my-auto w-full max-w-2xl rounded-2xl border border-slate-700 bg-slate-900 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-800 px-5 py-4">
              <div>
                <h2 className="text-lg font-bold text-white">
                  {editingPromo
                    ? `Edit ${editingPromo.code}`
                    : "Create promo code"}
                </h2>
                <p className="mt-1 text-xs text-slate-500">
                  Configure the reward, eligibility, and redemption limits.
                </p>
              </div>

              <button
                type="button"
                onClick={closePromoForm}
                disabled={promoSaving}
                aria-label="Close promo form"
                className="rounded-lg p-2 text-slate-400 transition hover:bg-slate-800 hover:text-white disabled:opacity-50"
              >
                <X size={19} />
              </button>
            </div>

            <form
              onSubmit={submitPromoForm}
              className="max-h-[calc(100vh-150px)] space-y-5 overflow-y-auto p-5"
            >
              {promoError && (
                <div className="rounded-xl border border-red-500/20 bg-red-500/10 p-3 text-sm text-red-300">
                  {promoError}
                </div>
              )}

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <FieldLabel>Promo code</FieldLabel>
                  <input
                    type="text"
                    required
                    minLength={3}
                    maxLength={40}
                    pattern="[A-Za-z0-9_-]+"
                    value={promoForm.code}
                    onChange={(event) =>
                      updatePromoField(
                        "code",
                        event.target.value.toUpperCase(),
                      )
                    }
                    placeholder="WELCOME2026"
                    className={inputClass()}
                  />
                  <p className="mt-1 text-xs text-slate-500">
                    Letters, numbers, underscores, and hyphens only.
                  </p>
                </div>

                <div>
                  <FieldLabel>Reward type</FieldLabel>
                  <select
                    value={promoForm.rewardType}
                    onChange={(event) =>
                      updatePromoField(
                        "rewardType",
                        event.target.value as RewardType,
                      )
                    }
                    className={selectClass()}
                    disabled={
                      Boolean(editingPromo) &&
                      (editingPromo?._count?.redemptions ?? 0) > 0
                    }
                  >
                    <option value="FIXED_AMOUNT">Fixed amount</option>
                    <option value="PERCENTAGE">Percentage</option>
                  </select>
                </div>

                <div>
                  <FieldLabel>
                    Reward value{" "}
                    {promoForm.rewardType === "PERCENTAGE"
                      ? "(%)"
                      : "(ETB)"}
                  </FieldLabel>
                  <input
                    type="number"
                    min="0.01"
                    max={
                      promoForm.rewardType === "PERCENTAGE"
                        ? "100"
                        : undefined
                    }
                    step="0.01"
                    required
                    value={promoForm.rewardValue}
                    onChange={(event) =>
                      updatePromoField(
                        "rewardValue",
                        event.target.value,
                      )
                    }
                    className={inputClass()}
                    disabled={
                      Boolean(editingPromo) &&
                      (editingPromo?._count?.redemptions ?? 0) > 0
                    }
                  />
                </div>

                <div>
                  <FieldLabel>Reward wallet</FieldLabel>
                  <select
                    value={promoForm.walletType}
                    onChange={(event) =>
                      updatePromoField(
                        "walletType",
                        event.target.value as WalletType,
                      )
                    }
                    className={selectClass()}
                    disabled={
                      Boolean(editingPromo) &&
                      (editingPromo?._count?.redemptions ?? 0) > 0
                    }
                  >
                    <option value="PLAY">Play Wallet</option>
                    <option value="MAIN">Main Wallet</option>
                  </select>
                </div>

                <div>
                  <FieldLabel>Reward qualification</FieldLabel>
                  <select
                    value={promoForm.rewardBasis}
                    onChange={(event) =>
                      updatePromoField(
                        "rewardBasis",
                        event.target.value as RewardBasis,
                      )
                    }
                    className={selectClass()}
                    disabled={
                      Boolean(editingPromo) &&
                      (editingPromo?._count?.redemptions ?? 0) > 0
                    }
                  >
                    <option value="FIRST_APPROVED_DEPOSIT">
                      First approved deposit
                    </option>
                    <option value="CARD_PURCHASE">
                      Card purchase
                    </option>
                  </select>
                </div>

                <div>
                  <FieldLabel>Maximum total redemptions</FieldLabel>
                  <input
                    type="number"
                    min="1"
                    step="1"
                    value={promoForm.maxRedemptions}
                    onChange={(event) =>
                      updatePromoField(
                        "maxRedemptions",
                        event.target.value,
                      )
                    }
                    placeholder="Unlimited"
                    className={inputClass()}
                  />
                </div>

                <div>
                  <FieldLabel>Redemptions per player</FieldLabel>
                  <input
                    type="number"
                    min="1"
                    max="100000"
                    step="1"
                    required
                    value={promoForm.perUserLimit}
                    onChange={(event) =>
                      updatePromoField(
                        "perUserLimit",
                        event.target.value,
                      )
                    }
                    className={inputClass()}
                  />
                </div>

                <div>
                  <FieldLabel>Minimum qualifying amount (ETB)</FieldLabel>
                  <input
                    type="number"
                    min="0.01"
                    step="0.01"
                    value={promoForm.minQualifyingAmount}
                    onChange={(event) =>
                      updatePromoField(
                        "minQualifyingAmount",
                        event.target.value,
                      )
                    }
                    placeholder="No minimum"
                    className={inputClass()}
                    disabled={
                      Boolean(editingPromo) &&
                      (editingPromo?._count?.redemptions ?? 0) > 0
                    }
                  />
                </div>

                <div>
                  <FieldLabel>Start date and time</FieldLabel>
                  <input
                    type="datetime-local"
                    value={promoForm.startsAt}
                    onChange={(event) =>
                      updatePromoField(
                        "startsAt",
                        event.target.value,
                      )
                    }
                    className={inputClass()}
                  />
                </div>

                <div>
                  <FieldLabel>Expiry date and time</FieldLabel>
                  <input
                    type="datetime-local"
                    value={promoForm.expiresAt}
                    onChange={(event) =>
                      updatePromoField(
                        "expiresAt",
                        event.target.value,
                      )
                    }
                    className={inputClass()}
                  />
                </div>
              </div>

              <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-4">
                <Toggle
                  checked={promoForm.isActive}
                  onChange={(value) =>
                    updatePromoField("isActive", value)
                  }
                  label="Promo code active"
                  description="Inactive codes cannot be used for new redemptions."
                />
              </div>

              {editingPromo &&
                (editingPromo._count?.redemptions ?? 0) > 0 && (
                  <p className="rounded-xl border border-amber-500/20 bg-amber-500/10 p-3 text-xs text-amber-300">
                    Reward rules are locked because this promo code has redemption records. You can still change its code, dates, limits, and active status where permitted.
                  </p>
                )}

              <div className="flex flex-col-reverse gap-3 border-t border-slate-800 pt-4 sm:flex-row sm:justify-end">
                <button
                  type="button"
                  onClick={closePromoForm}
                  disabled={promoSaving}
                  className="rounded-xl border border-slate-700 px-5 py-2.5 text-sm font-medium text-slate-300 transition hover:bg-slate-800 disabled:opacity-50"
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  disabled={promoSaving}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-amber-400 px-5 py-2.5 text-sm font-bold text-slate-950 transition hover:bg-amber-300 disabled:opacity-50"
                >
                  {promoSaving ? (
                    <>
                      <Loader2 size={16} className="animate-spin" />
                      Saving...
                    </>
                  ) : (
                    <>
                      <Check size={16} />
                      {editingPromo
                        ? "Save changes"
                        : "Create promo code"}
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
