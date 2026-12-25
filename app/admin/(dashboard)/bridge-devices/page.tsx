"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import {
  AlertCircle,
  CheckCircle2,
  LoaderCircle,
  Power,
  PowerOff,
  RefreshCw,
  Trash2,
} from "lucide-react";

type BridgeDeviceItem = {
  id: string;
  name: string;
  status: string;
  registeredAt: string;
  lastSeenAt: string | null;
  isOnline: boolean;
  createdByAdminId: string;
};

type ApiResponse = {
  success: boolean;
  onlineCount: number;
  totalCount: number;
  devices: BridgeDeviceItem[];
};

function formatDateTime(value: string | null): string {
  if (!value) return "—";
  return new Date(value).toLocaleString();
}

function relativeTime(value: string | null): string {
  if (!value) return "Never";
  const diff = Date.now() - new Date(value).getTime();
  const s = Math.max(0, Math.floor(diff / 1000));
  if (s < 60) return `${s}s ago`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  return `${Math.floor(h / 24)}d ago`;
}

export default function BridgeDevicesPage() {
  const [data, setData] = useState<ApiResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<{
    type: "error" | "success";
    message: string;
  } | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const confirmTimerRef = useRef<number | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/bridge/devices", {
        cache: "no-store",
      });
      const contentType = res.headers.get("content-type") ?? "";
      if (!contentType.includes("application/json")) {
        throw new Error(
          `API returned ${res.status} (not JSON). The route may not be mounted.`,
        );
      }
      const json = (await res.json()) as ApiResponse;
      if (!res.ok) {
        throw new Error(
          (json as unknown as { error?: string }).error ??
            "Failed to load devices.",
        );
      }
      setData(json);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unexpected error.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
    const timer = setInterval(load, 15_000);
    return () => clearInterval(timer);
  }, [load]);

  useEffect(() => {
    if (!confirmDeleteId) return;
    confirmTimerRef.current = window.setTimeout(() => {
      setConfirmDeleteId(null);
    }, 5000);
    return () => {
      if (confirmTimerRef.current) {
        window.clearTimeout(confirmTimerRef.current);
      }
    };
  }, [confirmDeleteId]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 3000);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const runAction = useCallback(
    async (
      id: string,
      name: string,
      action: "disconnect" | "reconnect",
    ) => {
      setBusyId(id);
      try {
        const res = await fetch(`/api/admin/bridge/devices/${id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action }),
        });
        const json = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(
            (json as { error?: string }).error ??
              `Failed to ${action} device.`,
          );
        }
        setToast({
          type: "success",
          message: `${name} ${action === "disconnect" ? "disconnected" : "reconnected"}.`,
        });
        await load();
      } catch (err) {
        setToast({
          type: "error",
          message:
            err instanceof Error ? err.message : `Failed to ${action}.`,
        });
      } finally {
        setBusyId(null);
      }
    },
    [load],
  );

  const handleDelete = useCallback(
    async (id: string, name: string) => {
      setBusyId(id);
      setConfirmDeleteId(null);
      try {
        const res = await fetch(`/api/admin/bridge/devices/${id}`, {
          method: "DELETE",
        });
        const json = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(
            (json as { error?: string }).error ?? "Failed to delete device.",
          );
        }
        setToast({ type: "success", message: `${name} deleted.` });
        await load();
      } catch (err) {
        setToast({
          type: "error",
          message: err instanceof Error ? err.message : "Failed to delete.",
        });
      } finally {
        setBusyId(null);
      }
    },
    [load],
  );

  return (
    <div className="min-h-screen bg-[#080d13] p-4 text-white sm:p-6">
      <div className="mx-auto max-w-6xl space-y-6">
        {/* HEADER */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-2xl font-black tracking-wide text-emerald-400">
              SMS Bridge Devices
            </h1>
            <p className="mt-1 text-[11px] font-bold tracking-[0.2em] text-slate-500">
              ANDROID DEVICES AUTHORIZED TO FORWARD PAYMENT SMS
            </p>
          </div>
          <button
            onClick={load}
            disabled={loading}
            className="flex items-center justify-center gap-2 rounded-xl border border-emerald-500/40 bg-[#0c131c] px-4 py-2.5 text-[11px] font-black text-emerald-300 transition hover:bg-emerald-400/10 disabled:opacity-50"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`}
            />
            {loading ? "REFRESHING" : "REFRESH"}
          </button>
        </div>

        {/* STATS */}
        {data && (
          <div className="grid grid-cols-2 gap-3 sm:max-w-md">
            <div className="flex h-[88px] flex-col items-center justify-center rounded-xl border border-emerald-500/30 bg-[#0c131c] shadow-[0_0_15px_rgba(16,185,129,0.05)]">
              <p className="text-[9px] font-black tracking-wider text-slate-400">
                CONNECTED NOW
              </p>
              <p className="mt-1 text-[28px] font-black tabular-nums text-emerald-400">
                {data.onlineCount}
              </p>
            </div>
            <div className="flex h-[88px] flex-col items-center justify-center rounded-xl border border-cyan-400/40 bg-[#0a1b2a] shadow-[0_0_15px_rgba(34,211,238,0.1)]">
              <p className="text-[9px] font-black tracking-wider text-slate-400">
                TOTAL DEVICES
              </p>
              <p className="mt-1 text-[28px] font-black tabular-nums text-cyan-300">
                {data.totalCount}
              </p>
            </div>
          </div>
        )}

        {/* ERROR */}
        {error && (
          <div className="flex items-start gap-3 rounded-xl border border-rose-500/30 bg-rose-500/5 p-4 text-[11px] font-bold text-rose-300">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* TABLE */}
        <div className="overflow-hidden rounded-xl border border-slate-800/50 bg-[#0c131c]">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-[#0f1620]">
                <tr>
                  <th className="px-4 py-3 text-[9px] font-black uppercase tracking-wider text-slate-400">
                    Device
                  </th>
                  <th className="px-4 py-3 text-[9px] font-black uppercase tracking-wider text-slate-400">
                    Status
                  </th>
                  <th className="px-4 py-3 text-[9px] font-black uppercase tracking-wider text-slate-400">
                    Connection
                  </th>
                  <th className="px-4 py-3 text-[9px] font-black uppercase tracking-wider text-slate-400">
                    Last seen
                  </th>
                  <th className="px-4 py-3 text-[9px] font-black uppercase tracking-wider text-slate-400">
                    Registered
                  </th>
                  <th className="px-4 py-3 text-right text-[9px] font-black uppercase tracking-wider text-slate-400">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody>
                {loading && !data && (
                  <tr>
                    <td colSpan={6} className="px-4 py-10 text-center">
                      <div className="flex items-center justify-center gap-2 text-[11px] font-bold text-slate-500">
                        <LoaderCircle className="h-4 w-4 animate-spin text-emerald-400" />
                        Loading devices…
                      </div>
                    </td>
                  </tr>
                )}

                {data && data.devices.length === 0 && (
                  <tr>
                    <td
                      colSpan={6}
                      className="px-4 py-10 text-center text-[11px] font-bold text-slate-500"
                    >
                      No bridge devices registered yet.
                    </td>
                  </tr>
                )}

                {data?.devices.map((device) => {
                  const isActive = device.status === "ACTIVE";
                  const isBusy = busyId === device.id;
                  const isConfirming = confirmDeleteId === device.id;

                  return (
                    <tr
                      key={device.id}
                      className="border-t border-slate-800/50"
                    >
                      <td className="px-4 py-3">
                        <div className="text-[12px] font-black text-white">
                          {device.name}
                        </div>
                        <div className="mt-0.5 font-mono text-[10px] text-slate-500">
                          {device.id}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-block rounded-full px-2 py-0.5 text-[9px] font-black ${
                            isActive
                              ? "bg-blue-500/15 text-blue-300"
                              : "bg-slate-700/50 text-slate-400"
                          }`}
                        >
                          {device.status}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[9px] font-black ${
                            device.isOnline
                              ? "bg-emerald-500/15 text-emerald-300"
                              : "bg-slate-700/50 text-slate-400"
                          }`}
                        >
                          <span
                            className={`h-1.5 w-1.5 rounded-full ${
                              device.isOnline
                                ? "bg-emerald-400"
                                : "bg-slate-500"
                            }`}
                          />
                          {device.isOnline ? "ONLINE" : "OFFLINE"}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <div className="text-[11px] font-bold text-slate-300">
                          {relativeTime(device.lastSeenAt)}
                        </div>
                        <div className="text-[10px] text-slate-500">
                          {formatDateTime(device.lastSeenAt)}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-[11px] font-bold text-slate-300">
                        {formatDateTime(device.registeredAt)}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-2">
                          {isActive ? (
                            <button
                              onClick={() =>
                                runAction(
                                  device.id,
                                  device.name,
                                  "disconnect",
                                )
                              }
                              disabled={isBusy}
                              className="flex items-center gap-1 rounded-lg border border-amber-500/40 bg-[#161008] px-2.5 py-1.5 text-[10px] font-black text-amber-300 transition hover:bg-amber-500/10 disabled:opacity-50"
                            >
                              <PowerOff className="h-3 w-3" />
                              DISCONNECT
                            </button>
                          ) : (
                            <button
                              onClick={() =>
                                runAction(
                                  device.id,
                                  device.name,
                                  "reconnect",
                                )
                              }
                              disabled={isBusy}
                              className="flex items-center gap-1 rounded-lg border border-emerald-500/40 bg-[#0c131c] px-2.5 py-1.5 text-[10px] font-black text-emerald-300 transition hover:bg-emerald-500/10 disabled:opacity-50"
                            >
                              <Power className="h-3 w-3" />
                              RECONNECT
                            </button>
                          )}
                          <button
                            onClick={() => {
                              if (isConfirming) {
                                handleDelete(device.id, device.name);
                              } else {
                                setConfirmDeleteId(device.id);
                              }
                            }}
                            disabled={isBusy}
                            className={`flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[10px] font-black transition disabled:opacity-50 ${
                              isConfirming
                                ? "border border-rose-500 bg-rose-500 text-white"
                                : "border border-rose-500/40 bg-[#161008] text-rose-300 hover:bg-rose-500/10"
                            }`}
                          >
                            <Trash2 className="h-3 w-3" />
                            {isConfirming ? "CONFIRM?" : "DELETE"}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* HINT */}
        <div className="rounded-xl border border-slate-800/50 bg-[#0c131c] p-4 text-[11px] leading-relaxed text-slate-400">
          <span className="font-black text-slate-300">Online</span> = sent an
          event in the last 15 minutes.{" "}
          <span className="font-black text-amber-300">Disconnect</span> revokes
          the device (events rejected with 403) but preserves history.{" "}
          <span className="font-black text-rose-300">Delete</span> permanently
          removes the device and its request nonces; historical payments stay in
          the database.
        </div>
      </div>

      {/* TOAST */}
      {toast && (
        <div
          className={`fixed bottom-6 left-1/2 z-50 flex -translate-x-1/2 items-center gap-2 rounded-xl px-4 py-2.5 text-[11px] font-black text-white shadow-2xl ${
            toast.type === "error" ? "bg-rose-500" : "bg-emerald-500"
          }`}
        >
          {toast.type === "error" ? (
            <AlertCircle className="h-4 w-4" />
          ) : (
            <CheckCircle2 className="h-4 w-4" />
          )}
          {toast.message}
        </div>
      )}
    </div>
  );
}