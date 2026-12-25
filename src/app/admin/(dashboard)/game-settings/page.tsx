
"use client";

import {
  useCallback,
  useEffect,
  useState,
  type FormEvent,
} from "react";
import {
  Settings2,
  Save,
  RefreshCw,
  Clock,
  CheckCircle2,
  AlertCircle,
  History,
  Info,
  Coins,
  Ticket,
  Timer,
  Gauge,
  Trophy,
  CalendarClock,
} from "lucide-react";

type GameSettings = {
  cardPrice: string;
  maxCardsPerPlayer: number;
  maxCardsPerRound: number;
  salesDurationSeconds: number;
  drawIntervalMs: number;
  maxDrawCount: number;
  breakDurationSeconds: number;
  prizePoolPercent: string;
};

type GameConfigVersion = GameSettings & {
  id: string;
  version: number;
  isActive: boolean;
  createdAt: string;
  createdByAdminId: string | null;
};

type ApiResponse = {
  activeConfig: GameConfigVersion | null;
  versions: GameConfigVersion[];
};

const DEFAULT_SETTINGS: GameSettings = {
  cardPrice: "10.00",
  maxCardsPerPlayer: 10,
  maxCardsPerRound: 500,
  salesDurationSeconds: 300,
  drawIntervalMs: 3000,
  maxDrawCount: 75,
  breakDurationSeconds: 60,
  prizePoolPercent: "80.00",
};

const inputClass =
  "mt-2 w-full rounded-xl border border-white/10 bg-[#111827] px-4 py-3 text-sm text-white outline-none transition placeholder:text-gray-500 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 disabled:cursor-not-allowed disabled:opacity-60";

const labelClass =
  "block text-sm font-medium text-gray-200";

function formatDate(value: string) {
  return new Intl.DateTimeFormat("en-ET", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}

function formatETB(value: string) {
  const amount = Number(value);

  if (!Number.isFinite(amount)) return value;

  return new Intl.NumberFormat("en-ET", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);
}

function Field({
  label,
  description,
  value,
  onChange,
  type = "number",
  min,
  max,
  step,
  suffix,
  disabled,
}: {
  label: string;
  description: string;
  value: string | number;
  onChange: (value: string) => void;
  type?: string;
  min?: number;
  max?: number;
  step?: number;
  suffix?: string;
  disabled?: boolean;
}) {
  return (
    <div>
      <label className={labelClass}>
        {label}
      </label>

      <div className="relative">
        <input
          type={type}
          min={min}
          max={max}
          step={step}
          value={value}
          disabled={disabled}
          onChange={(event) => onChange(event.target.value)}
          className={`${inputClass} ${suffix ? "pr-16" : ""}`}
        />

        {suffix && (
          <span className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-xs text-gray-400">
            {suffix}
          </span>
        )}
      </div>

      <p className="mt-2 text-xs leading-5 text-gray-500">
        {description}
      </p>
    </div>
  );
}

function Section({
  icon: Icon,
  title,
  description,
  children,
}: {
  icon: typeof Settings2;
  title: string;
  description: string;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-2xl border border-white/10 bg-[#182235] p-5 sm:p-6">
      <div className="mb-6 flex items-start gap-3">
        <div className="rounded-xl bg-blue-500/10 p-3 text-blue-400">
          <Icon size={20} />
        </div>

        <div>
          <h2 className="font-semibold text-white">
            {title}
          </h2>
          <p className="mt-1 text-sm text-gray-400">
            {description}
          </p>
        </div>
      </div>

      {children}
    </section>
  );
}

export default function GameSettingsPage() {
  const [settings, setSettings] =
    useState<GameSettings>(DEFAULT_SETTINGS);

  const [activeConfig, setActiveConfig] =
    useState<GameConfigVersion | null>(null);

  const [versions, setVersions] =
    useState<GameConfigVersion[]>([]);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const updateSetting = <K extends keyof GameSettings>(
    key: K,
    value: GameSettings[K],
  ) => {
    setSettings((current) => ({
      ...current,
      [key]: value,
    }));
  };

  const loadSettings = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const response = await fetch(
        "/api/admin/game-settings",
        {
          method: "GET",
          cache: "no-store",
        },
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.error || "Unable to load game settings.",
        );
      }

      const result = data as ApiResponse;

      setActiveConfig(result.activeConfig);
      setVersions(result.versions ?? []);

      if (result.activeConfig) {
        setSettings({
          cardPrice: String(result.activeConfig.cardPrice),
          maxCardsPerPlayer:
            result.activeConfig.maxCardsPerPlayer,
          maxCardsPerRound:
            result.activeConfig.maxCardsPerRound,
          salesDurationSeconds:
            result.activeConfig.salesDurationSeconds,
          drawIntervalMs:
            result.activeConfig.drawIntervalMs,
          maxDrawCount:
            result.activeConfig.maxDrawCount,
          breakDurationSeconds:
            result.activeConfig.breakDurationSeconds,
          prizePoolPercent: String(
            result.activeConfig.prizePoolPercent,
          ),
        });
      } else {
        setSettings(DEFAULT_SETTINGS);
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to load game settings.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

 useEffect(() => {
  let cancelled = false;

  async function loadInitialSettings() {
    try {
      const response = await fetch("/api/admin/game-settings", {
        method: "GET",
        cache: "no-store",
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.error || "Unable to load game settings.",
        );
      }

      if (cancelled) return;

      const result = data as ApiResponse;

      setActiveConfig(result.activeConfig);
      setVersions(result.versions ?? []);

      if (result.activeConfig) {
        setSettings({
          cardPrice: String(result.activeConfig.cardPrice),
          maxCardsPerPlayer:
            result.activeConfig.maxCardsPerPlayer,
          maxCardsPerRound:
            result.activeConfig.maxCardsPerRound,
          salesDurationSeconds:
            result.activeConfig.salesDurationSeconds,
          drawIntervalMs:
            result.activeConfig.drawIntervalMs,
          maxDrawCount:
            result.activeConfig.maxDrawCount,
          breakDurationSeconds:
            result.activeConfig.breakDurationSeconds,
          prizePoolPercent: String(
            result.activeConfig.prizePoolPercent,
          ),
        });
      } else {
        setSettings(DEFAULT_SETTINGS);
      }
    } catch (err) {
      if (cancelled) return;

      setError(
        err instanceof Error
          ? err.message
          : "Unable to load game settings.",
      );
    } finally {
      if (!cancelled) {
        setLoading(false);
      }
    }
  }

  void loadInitialSettings();

  return () => {
    cancelled = true;
  };
}, []);

  const validateForm = (): string | null => {
    const cardPrice = Number(settings.cardPrice);
    const prizePoolPercent = Number(
      settings.prizePoolPercent,
    );

    if (
      !Number.isFinite(cardPrice) ||
      cardPrice <= 0 ||
      !/^\d+(\.\d{1,2})?$/.test(settings.cardPrice)
    ) {
      return "Enter a valid card price with up to two decimal places.";
    }

    if (
      !Number.isFinite(prizePoolPercent) ||
      prizePoolPercent <= 0 ||
      prizePoolPercent > 100 ||
      !/^\d+(\.\d{1,2})?$/.test(
        settings.prizePoolPercent,
      )
    ) {
      return "Prize pool percentage must be greater than 0 and no more than 100.";
    }

    const integerFields = [
      {
        name: "Maximum cards per player",
        value: settings.maxCardsPerPlayer,
        min: 1,
        max: 100000,
      },
      {
        name: "Maximum cards per round",
        value: settings.maxCardsPerRound,
        min: 1,
        max: 100000,
      },
      {
        name: "Sales duration",
        value: settings.salesDurationSeconds,
        min: 1,
        max: 86400,
      },
      {
        name: "Draw interval",
        value: settings.drawIntervalMs,
        min: 100,
        max: 60000,
      },
      {
        name: "Maximum draw count",
        value: settings.maxDrawCount,
        min: 1,
        max: 75,
      },
      {
        name: "Break duration",
        value: settings.breakDurationSeconds,
        min: 0,
        max: 86400,
      },
    ];

    for (const field of integerFields) {
      if (
        !Number.isSafeInteger(field.value) ||
        field.value < field.min ||
        field.value > field.max
      ) {
        return `${field.name} must be between ${field.min} and ${field.max}.`;
      }
    }

    if (
      settings.maxCardsPerPlayer >
      settings.maxCardsPerRound
    ) {
      return "Maximum cards per player cannot exceed maximum cards per round.";
    }

    return null;
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();

    setError("");
    setSuccess("");

    const validationError = validateForm();

    if (validationError) {
      setError(validationError);
      return;
    }

    const confirmed = window.confirm(
      activeConfig
        ? "Create and activate a new game settings version? Existing rounds will keep their current settings."
        : "Create and activate the first game configuration?",
    );

    if (!confirmed) return;

    setSaving(true);

    try {
      const response = await fetch(
        "/api/admin/game-settings",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify(settings),
        },
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.error || "Unable to save game settings.",
        );
      }

      setSuccess(
        data.message ||
          "Game settings saved and activated successfully.",
      );

      await loadSettings();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to save game settings.",
      );
    } finally {
      setSaving(false);
    }
  };

  const resetForm = () => {
    if (activeConfig) {
      setSettings({
        cardPrice: String(activeConfig.cardPrice),
        maxCardsPerPlayer:
          activeConfig.maxCardsPerPlayer,
        maxCardsPerRound:
          activeConfig.maxCardsPerRound,
        salesDurationSeconds:
          activeConfig.salesDurationSeconds,
        drawIntervalMs: activeConfig.drawIntervalMs,
        maxDrawCount: activeConfig.maxDrawCount,
        breakDurationSeconds:
          activeConfig.breakDurationSeconds,
        prizePoolPercent: String(
          activeConfig.prizePoolPercent,
        ),
      });
    } else {
      setSettings(DEFAULT_SETTINGS);
    }

    setError("");
    setSuccess("");
  };

  if (loading) {
    return (
      <div className="flex min-h-[400px] items-center justify-center">
        <div className="flex items-center gap-3 text-gray-400">
          <RefreshCw
            size={20}
            className="animate-spin"
          />
          Loading game settings...
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl space-y-6 pb-10">
      {/* Page heading */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <div className="mb-2 flex items-center gap-2 text-sm text-blue-400">
            <Settings2 size={16} />
            Game management
          </div>

          <h1 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">
            Game Settings
          </h1>

          <p className="mt-2 max-w-2xl text-sm leading-6 text-gray-400">
            Manage card pricing, sales limits, drawing
            rules and prize pool settings for future rounds.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadSettings()}
          disabled={saving}
          className="inline-flex items-center justify-center gap-2 rounded-xl border border-white/10 bg-[#182235] px-4 py-2.5 text-sm font-medium text-gray-300 transition hover:bg-white/5 disabled:opacity-50"
        >
          <RefreshCw size={16} />
          Refresh
        </button>
      </div>

      {/* Active configuration */}
      <div className="rounded-2xl border border-blue-500/20 bg-blue-500/5 p-5">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div className="flex items-start gap-3">
            <div className="rounded-xl bg-blue-500/10 p-3 text-blue-400">
              <CheckCircle2 size={22} />
            </div>

            <div>
              <h2 className="font-semibold text-white">
                Active game configuration
              </h2>

              <p className="mt-1 text-sm text-gray-400">
                {activeConfig
                  ? `Version ${activeConfig.version} is currently active.`
                  : "No game configuration has been created yet."}
              </p>
            </div>
          </div>

          {activeConfig ? (
            <div className="flex flex-wrap items-center gap-3">
              <span className="rounded-full border border-green-500/20 bg-green-500/10 px-3 py-1.5 text-xs font-semibold text-green-400">
                ACTIVE
              </span>

              <span className="text-xs text-gray-500">
                Updated {formatDate(activeConfig.createdAt)}
              </span>
            </div>
          ) : (
            <span className="rounded-full border border-amber-500/20 bg-amber-500/10 px-3 py-1.5 text-xs font-semibold text-amber-400">
              CONFIGURATION REQUIRED
            </span>
          )}
        </div>
      </div>

      {/* Messages */}
      {error && (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-xl border border-red-500/20 bg-red-500/10 p-4 text-sm text-red-300"
        >
          <AlertCircle
            size={18}
            className="mt-0.5 shrink-0"
          />
          <p>{error}</p>
        </div>
      )}

      {success && (
        <div
          role="status"
          className="flex items-start gap-3 rounded-xl border border-green-500/20 bg-green-500/10 p-4 text-sm text-green-300"
        >
          <CheckCircle2
            size={18}
            className="mt-0.5 shrink-0"
          />
          <p>{success}</p>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-6">
        {/* Pricing */}
        <Section
          icon={Coins}
          title="Pricing and prize pool"
          description="Configure the card purchase price and the percentage of gross sales allocated to the prize pool."
        >
          <div className="grid gap-5 sm:grid-cols-2">
            <Field
              label="Card price"
              description="The amount a player pays for one bingo card."
              value={settings.cardPrice}
              onChange={(value) =>
                updateSetting("cardPrice", value)
              }
              min={0.01}
              max={1000000}
              step={0.01}
              suffix="ETB"
            />

            <Field
              label="Prize pool percentage"
              description="Percentage of gross card sales allocated to prizes. The remaining percentage is platform revenue."
              value={settings.prizePoolPercent}
              onChange={(value) =>
                updateSetting("prizePoolPercent", value)
              }
              min={0.01}
              max={100}
              step={0.01}
              suffix="%"
            />
          </div>

          <div className="mt-5 rounded-xl border border-white/5 bg-[#111827] p-4">
            <div className="flex items-start gap-3">
              <Info
                size={18}
                className="mt-0.5 shrink-0 text-blue-400"
              />
              <div className="text-xs leading-5 text-gray-400">
                <p>
                  Example: With an 80% prize pool,
                  80 ETB of every 100 ETB in gross card
                  sales is allocated to prizes and 20 ETB
                  remains as platform revenue.
                </p>
              </div>
            </div>
          </div>
        </Section>

        {/* Card limits */}
        <Section
          icon={Ticket}
          title="Card limits"
          description="Control how many cards players can purchase and the maximum number of cards available in one round."
        >
          <div className="grid gap-5 sm:grid-cols-2">
            <Field
              label="Maximum cards per player"
              description="Maximum number of cards one player can purchase in a single round."
              value={settings.maxCardsPerPlayer}
              onChange={(value) =>
                updateSetting(
                  "maxCardsPerPlayer",
                  Number(value),
                )
              }
              min={1}
              max={100000}
              step={1}
            />

            <Field
              label="Maximum cards per round"
              description="Total number of cards that can be sold in one round. Sales must close immediately when this limit is reached."
              value={settings.maxCardsPerRound}
              onChange={(value) =>
                updateSetting(
                  "maxCardsPerRound",
                  Number(value),
                )
              }
              min={1}
              max={100000}
              step={1}
            />
          </div>
        </Section>

        {/* Sales */}
        <Section
          icon={Timer}
          title="Sales schedule"
          description="Configure how long ticket sales remain open and the break before the next round."
        >
          <div className="grid gap-5 sm:grid-cols-2">
            <Field
              label="Sales duration"
              description="How long card sales remain open after a round starts."
              value={settings.salesDurationSeconds}
              onChange={(value) =>
                updateSetting(
                  "salesDurationSeconds",
                  Number(value),
                )
              }
              min={1}
              max={86400}
              step={1}
              suffix="seconds"
            />

            <Field
              label="Break between rounds"
              description="Waiting period before the automatic next round starts."
              value={settings.breakDurationSeconds}
              onChange={(value) =>
                updateSetting(
                  "breakDurationSeconds",
                  Number(value),
                )
              }
              min={0}
              max={86400}
              step={1}
              suffix="seconds"
            />
          </div>

          <div className="mt-5 rounded-xl border border-white/5 bg-[#111827] p-4">
            <div className="flex items-start gap-3">
              <CalendarClock
                size={18}
                className="mt-0.5 shrink-0 text-blue-400"
              />

              <p className="text-xs leading-5 text-gray-400">
                The break duration controls the scheduled
                interval between rounds. Automatic round
                creation and opening also require the
                round scheduler/worker to be running.
              </p>
            </div>
          </div>
        </Section>

        {/* Drawing */}
        <Section
          icon={Gauge}
          title="Drawing rules"
          description="Configure the speed of number drawing and the maximum number of numbers that can be drawn in a round."
        >
          <div className="grid gap-5 sm:grid-cols-2">
            <Field
              label="Draw interval"
              description="Time between consecutive number draws."
              value={settings.drawIntervalMs}
              onChange={(value) =>
                updateSetting(
                  "drawIntervalMs",
                  Number(value),
                )
              }
              min={100}
              max={60000}
              step={100}
              suffix="ms"
            />

            <Field
              label="Maximum draw count"
              description="Maximum number of numbers drawn before the round enters settlement."
              value={settings.maxDrawCount}
              onChange={(value) =>
                updateSetting(
                  "maxDrawCount",
                  Number(value),
                )
              }
              min={1}
              max={75}
              step={1}
              suffix="/ 75"
            />
          </div>
        </Section>

        {/* Important warning */}
        <div className="flex items-start gap-3 rounded-xl border border-amber-500/20 bg-amber-500/5 p-4">
          <AlertCircle
            size={19}
            className="mt-0.5 shrink-0 text-amber-400"
          />

          <div>
            <h3 className="text-sm font-semibold text-amber-300">
              Configuration versioning
            </h3>

            <p className="mt-1 text-xs leading-5 text-gray-400">
              Saving creates and activates a new configuration
              version. Existing rounds retain their original
              configuration. Only newly created rounds use
              the new settings.
            </p>
          </div>
        </div>

        {/* Actions */}
        <div className="flex flex-col-reverse justify-end gap-3 border-t border-white/10 pt-5 sm:flex-row">
          <button
            type="button"
            onClick={resetForm}
            disabled={saving}
            className="rounded-xl border border-white/10 px-5 py-3 text-sm font-medium text-gray-300 transition hover:bg-white/5 disabled:opacity-50"
          >
            Reset changes
          </button>

          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-6 py-3 text-sm font-semibold text-white transition hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {saving ? (
              <>
                <RefreshCw
                  size={17}
                  className="animate-spin"
                />
                Saving configuration...
              </>
            ) : (
              <>
                <Save size={17} />
                {activeConfig
                  ? "Save new version"
                  : "Create first configuration"}
              </>
            )}
          </button>
        </div>
      </form>

      {/* Version history */}
      <section className="overflow-hidden rounded-2xl border border-white/10 bg-[#182235]">
        <div className="flex items-center gap-3 border-b border-white/10 p-5 sm:p-6">
          <div className="rounded-xl bg-purple-500/10 p-3 text-purple-400">
            <History size={20} />
          </div>

          <div>
            <h2 className="font-semibold text-white">
              Configuration history
            </h2>
            <p className="mt-1 text-sm text-gray-400">
              Recent configuration versions and their activation status.
            </p>
          </div>
        </div>

        {versions.length === 0 ? (
          <div className="p-10 text-center">
            <History
              size={30}
              className="mx-auto text-gray-600"
            />
            <p className="mt-3 text-sm text-gray-400">
              No configuration versions created yet.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-sm">
              <thead className="bg-[#111827] text-xs uppercase tracking-wider text-gray-500">
                <tr>
                  <th className="px-5 py-4 font-medium">
                    Version
                  </th>
                  <th className="px-5 py-4 font-medium">
                    Card price
                  </th>
                  <th className="px-5 py-4 font-medium">
                    Card limit
                  </th>
                  <th className="px-5 py-4 font-medium">
                    Prize pool
                  </th>
                  <th className="px-5 py-4 font-medium">
                    Sales duration
                  </th>
                  <th className="px-5 py-4 font-medium">
                    Created
                  </th>
                  <th className="px-5 py-4 font-medium">
                    Status
                  </th>
                </tr>
              </thead>

              <tbody className="divide-y divide-white/5">
                {versions.map((version) => (
                  <tr
                    key={version.id}
                    className="transition hover:bg-white/[0.02]"
                  >
                    <td className="px-5 py-4 font-semibold text-white">
                      v{version.version}
                    </td>

                    <td className="px-5 py-4 text-gray-300">
                      {formatETB(version.cardPrice)} ETB
                    </td>

                    <td className="px-5 py-4 text-gray-300">
                      {version.maxCardsPerRound.toLocaleString()}
                    </td>

                    <td className="px-5 py-4 text-gray-300">
                      {version.prizePoolPercent}%
                    </td>

                    <td className="px-5 py-4 text-gray-300">
                      {version.salesDurationSeconds}s
                    </td>

                    <td className="px-5 py-4 text-gray-400">
                      {formatDate(version.createdAt)}
                    </td>

                    <td className="px-5 py-4">
                      {version.isActive ? (
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-green-500/10 px-2.5 py-1 text-xs font-medium text-green-400">
                          <CheckCircle2 size={13} />
                          Active
                        </span>
                      ) : (
                        <span className="rounded-full bg-gray-500/10 px-2.5 py-1 text-xs font-medium text-gray-400">
                          Historical
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {versions.length > 0 && (
          <div className="border-t border-white/10 px-5 py-3 text-xs text-gray-500">
            Showing the latest {versions.length} configuration versions.
          </div>
        )}
      </section>
    </div>
  );
}
