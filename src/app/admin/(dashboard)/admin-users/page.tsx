
"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import {
  Users,
  Search,
  RefreshCw,
  Plus,
  ShieldCheck,
  Shield,
  UserX,
  UserCheck,
  LockKeyhole,
  X,
  Save,
} from "lucide-react";

type AdminRole =
  | "OWNER"
  | "FINANCE_ADMIN"
  | "GAME_MANAGER"
  | "SUPPORT_AGENT";

type AdminUser = {
  id: string;
  email: string;
  role: AdminRole;
  isActive: boolean;
  twoFactorEnabled: boolean;
  createdAt: string;
  updatedAt: string;
};

type AdminDirectoryResponse = {
  admins: AdminUser[];
  stats: {
    total: number;
    active: number;
    inactive: number;
    owners: number;
  };
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
};

const ROLES: AdminRole[] = [
  "OWNER",
  "FINANCE_ADMIN",
  "GAME_MANAGER",
  "SUPPORT_AGENT",
];

const ROLE_LABELS: Record<AdminRole, string> = {
  OWNER: "Owner",
  FINANCE_ADMIN: "Finance Admin",
  GAME_MANAGER: "Game Manager",
  SUPPORT_AGENT: "Support Agent",
};

const ROLE_STYLES: Record<AdminRole, string> = {
  OWNER: "border-purple-500/20 bg-purple-500/10 text-purple-300",
  FINANCE_ADMIN: "border-emerald-500/20 bg-emerald-500/10 text-emerald-300",
  GAME_MANAGER: "border-blue-500/20 bg-blue-500/10 text-blue-300",
  SUPPORT_AGENT: "border-amber-500/20 bg-amber-500/10 text-amber-300",
};

function formatDate(value: string) {
  return new Date(value).toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

export default function AdminUsersPage() {
  const [data, setData] = useState<AdminDirectoryResponse | null>(null);
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [showCreate, setShowCreate] = useState(false);
  const [creating, setCreating] = useState(false);
  const [newEmail, setNewEmail] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [newRole, setNewRole] = useState<AdminRole>("SUPPORT_AGENT");

  const [roleDrafts, setRoleDrafts] = useState<Record<string, AdminRole>>({});
  const [updatingId, setUpdatingId] = useState("");

  const loadAdmins = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const params = new URLSearchParams({
        page: String(page),
        limit: "20",
        search,
        role: roleFilter,
        status: statusFilter,
      });

      const response = await fetch(
        `/api/admin/admin-users?${params.toString()}`,
        { cache: "no-store" },
      );

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error ?? "Unable to load admin users.");
      }

      setData(result as AdminDirectoryResponse);
      setRoleDrafts(
        Object.fromEntries(
          (result.admins as AdminUser[]).map((admin) => [
            admin.id,
            admin.role,
          ]),
        ),
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to load admin users.",
      );
    } finally {
      setLoading(false);
    }
  }, [page, search, roleFilter, statusFilter]);

  useEffect(() => {
    void loadAdmins();
  }, [loadAdmins]);

  function submitSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPage(1);
    setSearch(searchInput.trim());
  }

  async function createAdmin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setCreating(true);
    setError("");
    setSuccess("");

    try {
      const response = await fetch("/api/admin/admin-users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: newEmail,
          password: newPassword,
          role: newRole,
        }),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error ?? "Unable to create admin account.");
      }

      setNewEmail("");
      setNewPassword("");
      setNewRole("SUPPORT_AGENT");
      setShowCreate(false);
      setPage(1);
      setSearch("");
      setSearchInput("");
      setRoleFilter("ALL");
      setStatusFilter("ALL");
      setSuccess("Admin account created successfully.");
      await loadAdmins();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to create admin account.",
      );
    } finally {
      setCreating(false);
    }
  }

  async function updateRole(admin: AdminUser) {
    const nextRole = roleDrafts[admin.id];

    if (!nextRole || nextRole === admin.role) return;

    const confirmed = window.confirm(
      `Change ${admin.email} from ${ROLE_LABELS[admin.role]} to ${ROLE_LABELS[nextRole]}?\n\nTheir existing sessions will be revoked and they must sign in again.`,
    );

    if (!confirmed) {
      setRoleDrafts((current) => ({
        ...current,
        [admin.id]: admin.role,
      }));
      return;
    }

    setUpdatingId(admin.id);
    setError("");
    setSuccess("");

    try {
      const response = await fetch("/api/admin/admin-users", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "UPDATE_ROLE",
          adminId: admin.id,
          role: nextRole,
        }),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error ?? "Unable to update admin role.");
      }

      setSuccess("Admin role updated. Their existing sessions were revoked.");
      await loadAdmins();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to update admin role.",
      );
      setRoleDrafts((current) => ({
        ...current,
        [admin.id]: admin.role,
      }));
    } finally {
      setUpdatingId("");
    }
  }

  async function deactivateAdmin(admin: AdminUser) {
    const confirmed = window.confirm(
      `Deactivate ${admin.email}?\n\nThey will immediately lose access and all active sessions will be revoked.`,
    );

    if (!confirmed) return;

    setUpdatingId(admin.id);
    setError("");
    setSuccess("");

    try {
      const response = await fetch("/api/admin/admin-users", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "DEACTIVATE",
          adminId: admin.id,
        }),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error ?? "Unable to deactivate admin.");
      }

      setSuccess("Admin account deactivated and active sessions revoked.");
      await loadAdmins();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to deactivate admin.",
      );
    } finally {
      setUpdatingId("");
    }
  }

  const admins = data?.admins ?? [];
  const pagination = data?.pagination;
  const stats = data?.stats;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2 text-sm text-slate-400">
            <ShieldCheck size={16} />
            <span>Administration</span>
          </div>

          <h1 className="mt-2 text-2xl font-bold text-white">
            Admin Users
          </h1>

          <p className="mt-1 text-sm text-slate-400">
            Manage administrator accounts, roles, and access permissions.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => void loadAdmins()}
            disabled={loading}
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-700 bg-slate-900 px-4 py-2.5 text-sm font-medium text-slate-200 transition hover:bg-slate-800 disabled:opacity-50"
          >
            <RefreshCw
              size={16}
              className={loading ? "animate-spin" : ""}
            />
            Refresh
          </button>

          <button
            type="button"
            onClick={() => setShowCreate((value) => !value)}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-500"
          >
            {showCreate ? <X size={16} /> : <Plus size={16} />}
            {showCreate ? "Close" : "Add admin"}
          </button>
        </div>
      </div>

      {/* Notifications */}
      {error && (
        <div className="rounded-xl border border-red-500/20 bg-red-500/10 p-4 text-sm text-red-300">
          {error}
        </div>
      )}

      {success && (
        <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/10 p-4 text-sm text-emerald-300">
          {success}
        </div>
      )}

      {/* Create admin */}
      {showCreate && (
        <div className="rounded-2xl border border-indigo-500/30 bg-slate-900 p-5">
          <div className="mb-5">
            <h2 className="font-semibold text-white">Create admin account</h2>
            <p className="mt-1 text-sm text-slate-400">
              New accounts must use a password of at least 12 characters.
              Owner accounts require email verification when signing in.
            </p>
          </div>

          <form onSubmit={createAdmin} className="grid gap-4 md:grid-cols-2">
            <div>
              <label className="mb-2 block text-sm font-medium text-slate-300">
                Email address
              </label>
              <input
                type="email"
                required
                maxLength={255}
                value={newEmail}
                onChange={(event) => setNewEmail(event.target.value)}
                placeholder="admin@example.com"
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-white outline-none placeholder:text-slate-500 focus:border-indigo-500"
              />
            </div>

            <div>
              <label className="mb-2 block text-sm font-medium text-slate-300">
                Initial password
              </label>
              <input
                type="password"
                required
                minLength={12}
                maxLength={128}
                value={newPassword}
                onChange={(event) => setNewPassword(event.target.value)}
                placeholder="At least 12 characters"
                autoComplete="new-password"
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-white outline-none placeholder:text-slate-500 focus:border-indigo-500"
              />
            </div>

            <div>
              <label className="mb-2 block text-sm font-medium text-slate-300">
                Admin role
              </label>
              <select
                value={newRole}
                onChange={(event) =>
                  setNewRole(event.target.value as AdminRole)
                }
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-white outline-none focus:border-indigo-500"
              >
                {ROLES.map((role) => (
                  <option key={role} value={role}>
                    {ROLE_LABELS[role]}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-end">
              <button
                type="submit"
                disabled={creating}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Plus size={16} />
                {creating ? "Creating..." : "Create admin account"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Summary */}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-2xl border border-slate-800 bg-slate-900 p-4">
          <div className="flex items-center justify-between">
            <p className="text-sm text-slate-400">Total admins</p>
            <Users size={18} className="text-slate-500" />
          </div>
          <p className="mt-2 text-2xl font-bold text-white tabular-nums">
            {stats?.total ?? "—"}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-800 bg-slate-900 p-4">
          <div className="flex items-center justify-between">
            <p className="text-sm text-slate-400">Active accounts</p>
            <UserCheck size={18} className="text-emerald-400" />
          </div>
          <p className="mt-2 text-2xl font-bold text-emerald-400 tabular-nums">
            {stats?.active ?? "—"}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-800 bg-slate-900 p-4">
          <div className="flex items-center justify-between">
            <p className="text-sm text-slate-400">Inactive accounts</p>
            <UserX size={18} className="text-red-400" />
          </div>
          <p className="mt-2 text-2xl font-bold text-red-400 tabular-nums">
            {stats?.inactive ?? "—"}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-800 bg-slate-900 p-4">
          <div className="flex items-center justify-between">
            <p className="text-sm text-slate-400">Active Owners</p>
            <ShieldCheck size={18} className="text-purple-400" />
          </div>
          <p className="mt-2 text-2xl font-bold text-purple-400 tabular-nums">
            {stats?.owners ?? "—"}
          </p>
        </div>
      </div>

      {/* Filters */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900 p-4">
        <div className="flex flex-col gap-3 lg:flex-row">
          <form
            onSubmit={submitSearch}
            className="flex flex-1 gap-2"
          >
            <div className="relative flex-1">
              <Search
                size={17}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500"
              />
              <input
                value={searchInput}
                onChange={(event) => setSearchInput(event.target.value)}
                placeholder="Search admin email..."
                className="w-full rounded-xl border border-slate-700 bg-slate-950 py-2.5 pl-10 pr-3 text-sm text-white outline-none placeholder:text-slate-500 focus:border-indigo-500"
              />
            </div>
            <button
              type="submit"
              className="rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-500"
            >
              Search
            </button>
          </form>

          <select
            value={roleFilter}
            onChange={(event) => {
              setRoleFilter(event.target.value);
              setPage(1);
            }}
            className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-white outline-none focus:border-indigo-500"
          >
            <option value="ALL">All roles</option>
            {ROLES.map((role) => (
              <option key={role} value={role}>
                {ROLE_LABELS[role]}
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(event) => {
              setStatusFilter(event.target.value);
              setPage(1);
            }}
            className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-white outline-none focus:border-indigo-500"
          >
            <option value="ALL">All statuses</option>
            <option value="ACTIVE">Active</option>
            <option value="INACTIVE">Inactive</option>
          </select>
        </div>
      </div>

      {/* Directory */}
      <div className="overflow-hidden rounded-2xl border border-slate-800 bg-slate-900">
        <div className="flex items-center justify-between border-b border-slate-800 px-4 py-4">
          <h2 className="font-semibold text-white">Admin directory</h2>
          <span className="text-xs text-slate-500">
            {pagination
              ? `${pagination.total} total records`
              : "Loading records"}
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[950px] text-left text-sm">
            <thead className="bg-slate-950/70 text-xs uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-4 py-3 font-medium">Administrator</th>
                <th className="px-4 py-3 font-medium">Role</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium">Owner OTP</th>
                <th className="px-4 py-3 font-medium">Created</th>
                <th className="px-4 py-3 text-right font-medium">Actions</th>
              </tr>
            </thead>

            <tbody className="divide-y divide-slate-800">
              {loading ? (
                <tr>
                  <td
                    colSpan={6}
                    className="px-4 py-12 text-center text-slate-400"
                  >
                    Loading admin accounts...
                  </td>
                </tr>
              ) : admins.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="px-4 py-12 text-center text-slate-400"
                  >
                    No admin accounts found.
                  </td>
                </tr>
              ) : (
                admins.map((admin) => (
                  <tr
                    key={admin.id}
                    className="transition hover:bg-slate-800/40"
                  >
                    <td className="px-4 py-4">
                      <p className="font-medium text-white">
                        {admin.email}
                      </p>
                      <p className="mt-1 text-xs text-slate-500">
                        ID: {admin.id}
                      </p>
                    </td>

                    <td className="px-4 py-4">
                      <span
                        className={`inline-flex rounded-full border px-2.5 py-1 text-xs font-medium ${ROLE_STYLES[admin.role]}`}
                      >
                        {ROLE_LABELS[admin.role]}
                      </span>
                    </td>

                    <td className="px-4 py-4">
                      <span
                        className={`inline-flex rounded-full border px-2.5 py-1 text-xs font-medium ${
                          admin.isActive
                            ? "border-emerald-500/20 bg-emerald-500/10 text-emerald-400"
                            : "border-red-500/20 bg-red-500/10 text-red-400"
                        }`}
                      >
                        {admin.isActive ? "Active" : "Inactive"}
                      </span>
                    </td>

                    <td className="px-4 py-4">
                      {admin.role === "OWNER" ? (
                        <span className="inline-flex items-center gap-1.5 text-xs text-emerald-400">
                          <LockKeyhole size={14} />
                          Required
                        </span>
                      ) : (
                        <span className="text-xs text-slate-500">
                          Not required
                        </span>
                      )}
                    </td>

                    <td className="px-4 py-4 text-slate-400">
                      {formatDate(admin.createdAt)}
                    </td>

                    <td className="px-4 py-4">
                      <div className="flex items-center justify-end gap-2">
                        {admin.isActive && (
                          <>
                            <select
                              value={roleDrafts[admin.id] ?? admin.role}
                              disabled={updatingId === admin.id}
                              onChange={(event) =>
                                setRoleDrafts((current) => ({
                                  ...current,
                                  [admin.id]: event.target.value as AdminRole,
                                }))
                              }
                              className="max-w-[155px] rounded-lg border border-slate-700 bg-slate-950 px-2 py-2 text-xs text-white outline-none focus:border-indigo-500 disabled:opacity-50"
                            >
                              {ROLES.map((role) => (
                                <option key={role} value={role}>
                                  {ROLE_LABELS[role]}
                                </option>
                              ))}
                            </select>

                            <button
                              type="button"
                              title="Save role"
                              disabled={
                                updatingId === admin.id ||
                                (roleDrafts[admin.id] ?? admin.role) ===
                                  admin.role
                              }
                              onClick={() => void updateRole(admin)}
                              className="rounded-lg border border-indigo-500/30 p-2 text-indigo-300 transition hover:bg-indigo-500/10 disabled:cursor-not-allowed disabled:opacity-30"
                            >
                              <Save size={15} />
                            </button>

                            <button
                              type="button"
                              title="Deactivate admin"
                              disabled={updatingId === admin.id}
                              onClick={() => void deactivateAdmin(admin)}
                              className="rounded-lg border border-red-500/20 p-2 text-red-400 transition hover:bg-red-500/10 disabled:opacity-40"
                            >
                              <UserX size={15} />
                            </button>
                          </>
                        )}

                        {!admin.isActive && (
                          <span className="text-xs text-slate-500">
                            No actions available
                          </span>
                        )}
                      </div>

                      {updatingId === admin.id && (
                        <p className="mt-2 text-right text-xs text-slate-500">
                          Updating...
                        </p>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div className="flex flex-col gap-3 border-t border-slate-800 px-4 py-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-xs text-slate-500">
            {pagination
              ? `Page ${pagination.page} of ${Math.max(
                  pagination.totalPages,
                  1,
                )}`
              : ""}
          </p>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={loading || page <= 1}
              onClick={() => setPage((current) => current - 1)}
              className="rounded-lg border border-slate-700 px-3 py-2 text-xs text-slate-300 transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-40"
            >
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
              className="rounded-lg border border-slate-700 px-3 py-2 text-xs text-slate-300 transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-40"
            >
              Next
            </button>
          </div>
        </div>
      </div>

      {/* Access information */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900 p-4">
        <div className="flex items-start gap-3">
          <Shield size={19} className="mt-0.5 shrink-0 text-indigo-400" />
          <div>
            <h3 className="text-sm font-semibold text-white">
              Administrator access policy
            </h3>
            <p className="mt-1 text-xs leading-5 text-slate-400">
              Only Owners can manage administrator accounts. Owner accounts
              require email verification during sign-in. Role changes and
              deactivation revoke existing sessions. The last active Owner
              cannot be removed or demoted.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
