
"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import {
  Activity,
  AlertTriangle,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Eye,
  FileSearch,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  X,
} from "lucide-react";

type AuditSeverity = "INFO" | "WARNING" | "CRITICAL";

interface AuditAdmin {
  id: string;
  email: string;
  role: string;
}

interface AuditLog {
  id: string;
  adminId: string | null;
  action: string;
  entityType: string;
  entityId: string | null;
  severity: AuditSeverity;
  details: unknown;
  ipAddress: string | null;
  createdAt: string;
  admin: AuditAdmin | null;
}

interface AuditResponse {
  logs: AuditLog[];
  summary: {
    total: number;
    info: number;
    warning: number;
    critical: number;
  };
  filters: {
    admins: { id: string; email: string }[];
    entityTypes: string[];
  };
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

const SEVERITY_OPTIONS = ["ALL", "INFO", "WARNING", "CRITICAL"] as const;

function severityStyle(severity: AuditSeverity) {
  switch (severity) {
    case "INFO":
      return "border-sky-500/20 bg-sky-500/10 text-sky-400";
    case "WARNING":
      return "border-amber-500/20 bg-amber-500/10 text-amber-400";
    case "CRITICAL":
      return "border-red-500/20 bg-red-500/10 text-red-400";
  }
}

function formatDate(value: string) {
  return new Date(value).toLocaleString();
}

function displayJson(value: unknown) {
  if (value === null || value === undefined) return "No additional details.";

  try {
    return JSON.stringify(value, null, 2);
  } catch {
    return String(value);
  }
}

export default function AdminAuditPage() {
  const [data, setData] = useState<AuditResponse | null>(null);
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [severity, setSeverity] =
    useState<(typeof SEVERITY_OPTIONS)[number]>("ALL");
  const [entityType, setEntityType] = useState("ALL");
  const [adminId, setAdminId] = useState("ALL");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selectedLog, setSelectedLog] = useState<AuditLog | null>(null);

  const loadAuditLogs = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const params = new URLSearchParams({
        page: String(page),
        limit: "20",
        severity,
      });

      if (search) params.set("search", search);
      if (entityType !== "ALL") params.set("entityType", entityType);
      if (adminId !== "ALL") params.set("adminId", adminId);
      if (from) params.set("from", from);
      if (to) params.set("to", to);

      const response = await fetch(
        `/api/admin/audit?${params.toString()}`,
        { cache: "no-store" },
      );

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error ?? "Unable to load audit logs.");
      }

      setData(result as AuditResponse);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to load audit logs.",
      );
    } finally {
      setLoading(false);
    }
  }, [page, search, severity, entityType, adminId, from, to]);

useEffect(() => {
  let cancelled = false;

  async function fetchAuditLogs() {
    try {
      const params = new URLSearchParams({
        page: String(page),
        limit: "20",
        severity,
      });

      if (search) params.set("search", search);
      if (entityType !== "ALL") params.set("entityType", entityType);
      if (adminId !== "ALL") params.set("adminId", adminId);
      if (from) params.set("from", from);
      if (to) params.set("to", to);

      const response = await fetch(
        `/api/admin/audit?${params.toString()}`,
        { cache: "no-store" },
      );

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error ?? "Unable to load audit logs.");
      }

      if (!cancelled) {
        setData(result as AuditResponse);
        setError("");
      }
    } catch (err) {
      if (!cancelled) {
        setError(
          err instanceof Error
            ? err.message
            : "Unable to load audit logs.",
        );
      }
    } finally {
      if (!cancelled) {
        setLoading(false);
      }
    }
  }

  void fetchAuditLogs();

  return () => {
    cancelled = true;
  };
}, [page, search, severity, entityType, adminId, from, to]);

  function submitSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPage(1);
    setSearch(searchInput.trim());
  }

  function resetFilters() {
    setSearchInput("");
    setSearch("");
    setSeverity("ALL");
    setEntityType("ALL");
    setAdminId("ALL");
    setFrom("");
    setTo("");
    setPage(1);
  }

  const logs = data?.logs ?? [];
  const pagination = data?.pagination;
  const summary = data?.summary;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2 text-sm text-slate-400">
            <Activity size={16} />
            <span>Security and compliance</span>
          </div>

          <h1 className="mt-2 text-2xl font-bold text-white">
            Audit Logs
          </h1>

          <p className="mt-1 text-sm text-slate-400">
            Review administrative actions and important system events.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadAuditLogs()}
          disabled={loading}
          className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-700 bg-slate-900 px-4 py-2.5 text-sm font-medium text-slate-200 transition hover:bg-slate-800 disabled:opacity-50"
        >
          <RefreshCw
            size={16}
            className={loading ? "animate-spin" : ""}
          />
          Refresh
        </button>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-2xl border border-slate-800 bg-slate-900 p-4">
          <div className="flex items-center justify-between">
            <p className="text-sm text-slate-400">Total matching events</p>
            <FileSearch size={18} className="text-slate-500" />
          </div>
          <p className="mt-2 text-2xl font-bold text-white tabular-nums">
            {summary?.total.toLocaleString() ?? "—"}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-800 bg-slate-900 p-4">
          <div className="flex items-center justify-between">
            <p className="text-sm text-slate-400">Informational</p>
            <ShieldCheck size={18} className="text-sky-400" />
          </div>
          <p className="mt-2 text-2xl font-bold text-sky-400 tabular-nums">
            {summary?.info.toLocaleString() ?? "—"}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-800 bg-slate-900 p-4">
          <div className="flex items-center justify-between">
            <p className="text-sm text-slate-400">Warnings</p>
            <AlertTriangle size={18} className="text-amber-400" />
          </div>
          <p className="mt-2 text-2xl font-bold text-amber-400 tabular-nums">
            {summary?.warning.toLocaleString() ?? "—"}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-800 bg-slate-900 p-4">
          <div className="flex items-center justify-between">
            <p className="text-sm text-slate-400">Critical events</p>
            <ShieldAlert size={18} className="text-red-400" />
          </div>
          <p className="mt-2 text-2xl font-bold text-red-400 tabular-nums">
            {summary?.critical.toLocaleString() ?? "—"}
          </p>
        </div>
      </div>

      <div className="rounded-2xl border border-slate-800 bg-slate-900 p-4">
        <div className="mb-4 flex items-center gap-2 text-sm font-semibold text-white">
          <Search size={16} className="text-slate-400" />
          Search and filters
        </div>

        <form onSubmit={submitSearch} className="space-y-3">
          <div className="flex flex-col gap-2 lg:flex-row">
            <div className="relative flex-1">
              <Search
                size={17}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500"
              />
              <input
                value={searchInput}
                onChange={(event) => setSearchInput(event.target.value)}
                placeholder="Search action, entity, entity ID, or admin email..."
                className="w-full rounded-xl border border-slate-700 bg-slate-950 py-2.5 pl-10 pr-3 text-sm text-white outline-none placeholder:text-slate-500 focus:border-indigo-500"
              />
            </div>

            <button
              type="submit"
              className="rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-500"
            >
              Search
            </button>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
            <select
              value={severity}
              onChange={(event) => {
                setSeverity(
                  event.target.value as (typeof SEVERITY_OPTIONS)[number],
                );
                setPage(1);
              }}
              className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-white outline-none focus:border-indigo-500"
            >
              {SEVERITY_OPTIONS.map((option) => (
                <option key={option} value={option}>
                  {option === "ALL" ? "All severities" : option}
                </option>
              ))}
            </select>

            <select
              value={entityType}
              onChange={(event) => {
                setEntityType(event.target.value);
                setPage(1);
              }}
              className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-white outline-none focus:border-indigo-500"
            >
              <option value="ALL">All entity types</option>
              {(data?.filters.entityTypes ?? []).map((type) => (
                <option key={type} value={type}>
                  {type}
                </option>
              ))}
            </select>

            <select
              value={adminId}
              onChange={(event) => {
                setAdminId(event.target.value);
                setPage(1);
              }}
              className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-white outline-none focus:border-indigo-500"
            >
              <option value="ALL">All administrators</option>
              {(data?.filters.admins ?? []).map((admin) => (
                <option key={admin.id} value={admin.id}>
                  {admin.email}
                </option>
              ))}
            </select>

            <label className="flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-950 px-3">
              <CalendarDays size={15} className="shrink-0 text-slate-500" />
              <input
                type="date"
                value={from}
                onChange={(event) => {
                  setFrom(event.target.value);
                  setPage(1);
                }}
                aria-label="Start date"
                className="min-w-0 w-full bg-transparent py-2.5 text-sm text-white outline-none"
              />
            </label>

            <label className="flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-950 px-3">
              <CalendarDays size={15} className="shrink-0 text-slate-500" />
              <input
                type="date"
                value={to}
                onChange={(event) => {
                  setTo(event.target.value);
                  setPage(1);
                }}
                aria-label="End date"
                className="min-w-0 w-full bg-transparent py-2.5 text-sm text-white outline-none"
              />
            </label>
          </div>
        </form>

        <div className="mt-3 flex justify-end">
          <button
            type="button"
            onClick={resetFilters}
            className="text-xs font-medium text-slate-400 transition hover:text-white"
          >
            Clear all filters
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-red-500/20 bg-red-500/10 p-4 text-sm text-red-300">
          {error}
        </div>
      )}

      <div className="overflow-hidden rounded-2xl border border-slate-800 bg-slate-900">
        <div className="flex flex-col gap-2 border-b border-slate-800 px-4 py-4 sm:flex-row sm:items-center sm:justify-between">
          <h2 className="font-semibold text-white">Audit history</h2>
          <span className="text-xs text-slate-500">
            {pagination
              ? `${pagination.total.toLocaleString()} matching records`
              : "Loading records"}
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[1000px] text-left text-sm">
            <thead className="bg-slate-950/70 text-xs uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-4 py-3 font-medium">Date and time</th>
                <th className="px-4 py-3 font-medium">Severity</th>
                <th className="px-4 py-3 font-medium">Action</th>
                <th className="px-4 py-3 font-medium">Entity</th>
                <th className="px-4 py-3 font-medium">Administrator</th>
                <th className="px-4 py-3 text-right font-medium">Details</th>
              </tr>
            </thead>

            <tbody className="divide-y divide-slate-800">
              {loading ? (
                <tr>
                  <td
                    colSpan={6}
                    className="px-4 py-12 text-center text-slate-400"
                  >
                    Loading audit records...
                  </td>
                </tr>
              ) : logs.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="px-4 py-12 text-center text-slate-400"
                  >
                    No audit records found for these filters.
                  </td>
                </tr>
              ) : (
                logs.map((log) => (
                  <tr
                    key={log.id}
                    className="transition hover:bg-slate-800/40"
                  >
                    <td className="whitespace-nowrap px-4 py-4 text-slate-400">
                      {formatDate(log.createdAt)}
                    </td>

                    <td className="px-4 py-4">
                      <span
                        className={`inline-flex rounded-full border px-2.5 py-1 text-xs font-medium ${severityStyle(log.severity)}`}
                      >
                        {log.severity}
                      </span>
                    </td>

                    <td className="px-4 py-4">
                      <p className="font-medium text-white">{log.action}</p>
                      <p className="mt-1 text-xs text-slate-500">
                        {log.id}
                      </p>
                    </td>

                    <td className="px-4 py-4">
                      <p className="font-medium text-slate-200">
                        {log.entityType}
                      </p>
                      <p className="mt-1 text-xs text-slate-500">
                        {log.entityId ?? "No entity ID"}
                      </p>
                    </td>

                    <td className="px-4 py-4">
                      <p className="text-slate-300">
                        {log.admin?.email ?? "System / deleted admin"}
                      </p>
                      {log.admin?.role && (
                        <p className="mt-1 text-xs text-slate-500">
                          {log.admin.role}
                        </p>
                      )}
                    </td>

                    <td className="px-4 py-4 text-right">
                      <button
                        type="button"
                        onClick={() => setSelectedLog(log)}
                        className="inline-flex items-center gap-2 rounded-lg border border-slate-700 px-3 py-2 text-xs font-medium text-slate-200 transition hover:border-indigo-500 hover:bg-indigo-500/10"
                      >
                        <Eye size={14} />
                        View
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="flex flex-col gap-3 border-t border-slate-800 px-4 py-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-xs text-slate-500">
            {pagination
              ? `Page ${pagination.page} of ${Math.max(pagination.totalPages, 1)}`
              : ""}
          </p>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={loading || page <= 1}
              onClick={() => setPage((current) => Math.max(1, current - 1))}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-700 px-3 py-2 text-xs text-slate-300 hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <ChevronLeft size={14} />
              Previous
            </button>

            <button
              type="button"
              disabled={
                loading ||
                !pagination ||
                page >= pagination.totalPages
              }
              onClick={() => setPage((current) => current + 1)}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-700 px-3 py-2 text-xs text-slate-300 hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-40"
            >
              Next
              <ChevronRight size={14} />
            </button>
          </div>
        </div>
      </div>

      {selectedLog && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              setSelectedLog(null);
            }
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="audit-detail-title"
            className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-2xl border border-slate-700 bg-slate-900 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-slate-800 px-5 py-4">
              <div>
                <h2
                  id="audit-detail-title"
                  className="font-semibold text-white"
                >
                  Audit record details
                </h2>
                <p className="mt-1 text-xs text-slate-500">
                  Read-only record
                </p>
              </div>

              <button
                type="button"
                onClick={() => setSelectedLog(null)}
                aria-label="Close audit details"
                className="rounded-lg p-2 text-slate-400 transition hover:bg-slate-800 hover:text-white"
              >
                <X size={18} />
              </button>
            </div>

            <div className="space-y-5 p-5">
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <p className="text-xs text-slate-500">Action</p>
                  <p className="mt-1 font-medium text-white">
                    {selectedLog.action}
                  </p>
                </div>

                <div>
                  <p className="text-xs text-slate-500">Severity</p>
                  <span
                    className={`mt-1 inline-flex rounded-full border px-2.5 py-1 text-xs font-medium ${severityStyle(selectedLog.severity)}`}
                  >
                    {selectedLog.severity}
                  </span>
                </div>

                <div>
                  <p className="text-xs text-slate-500">Entity type</p>
                  <p className="mt-1 text-sm text-slate-200">
                    {selectedLog.entityType}
                  </p>
                </div>

                <div>
                  <p className="text-xs text-slate-500">Entity ID</p>
                  <p className="mt-1 break-all text-sm text-slate-200">
                    {selectedLog.entityId ?? "—"}
                  </p>
                </div>

                <div>
                  <p className="text-xs text-slate-500">Administrator</p>
                  <p className="mt-1 text-sm text-slate-200">
                    {selectedLog.admin?.email ?? "System / deleted admin"}
                  </p>
                  {selectedLog.admin?.role && (
                    <p className="mt-1 text-xs text-slate-500">
                      {selectedLog.admin.role}
                    </p>
                  )}
                </div>

                <div>
                  <p className="text-xs text-slate-500">IP address</p>
                  <p className="mt-1 text-sm text-slate-200">
                    {selectedLog.ipAddress ?? "Not recorded"}
                  </p>
                </div>

                <div>
                  <p className="text-xs text-slate-500">Created at</p>
                  <p className="mt-1 text-sm text-slate-200">
                    {formatDate(selectedLog.createdAt)}
                  </p>
                </div>

                <div>
                  <p className="text-xs text-slate-500">Audit record ID</p>
                  <p className="mt-1 break-all text-xs text-slate-400">
                    {selectedLog.id}
                  </p>
                </div>
              </div>

              <div>
                <p className="mb-2 text-sm font-semibold text-white">
                  Additional details
                </p>
                <pre className="max-h-80 overflow-auto rounded-xl border border-slate-800 bg-slate-950 p-4 text-xs leading-6 text-slate-300">
                  {displayJson(selectedLog.details)}
                </pre>
              </div>
            </div>

            <div className="flex justify-end border-t border-slate-800 px-5 py-4">
              <button
                type="button"
                onClick={() => setSelectedLog(null)}
                className="rounded-xl border border-slate-700 px-4 py-2 text-sm font-medium text-slate-200 transition hover:bg-slate-800"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
