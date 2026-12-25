
"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export default function AdminEnrollPage() {
  const router = useRouter();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [secret, setSecret] = useState("");
  const [otpauthUrl, setOtpauthUrl] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);

  async function startEnrollment() {
    setLoading(true);
    setError("");
    setMessage("");

    try {
      const response = await fetch("/api/auth/admin/totp/enroll", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Enrollment could not start.");
      }

      setSecret(data.secret);
      setOtpauthUrl(data.otpauthUrl);
      setMessage("Authenticator setup information is ready.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setLoading(false);
    }
  }

  async function verifyEnrollment() {
    setLoading(true);
    setError("");
    setMessage("");

    try {
      const response = await fetch("/api/auth/admin/totp/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password, code }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Verification failed.");
      }

      setMessage(data.message);
      setSecret("");
      setOtpauthUrl("");
      setCode("");

      setTimeout(() => {
        router.replace("/admin/login");
      }, 1500);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="min-h-screen bg-slate-950 px-4 py-12 text-white">
      <div className="mx-auto max-w-lg rounded-2xl border border-slate-800 bg-slate-900 p-6 shadow-xl">
        <h1 className="text-2xl font-bold">Owner authenticator setup</h1>

        <p className="mt-2 text-sm text-slate-400">
          Secure your TENKIR BINGO Owner account before signing in.
        </p>

        <div className="mt-6 space-y-4">
          <div>
            <label className="mb-2 block text-sm">Owner email</label>
            <input
              type="email"
              autoComplete="username"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-4 py-3"
            />
          </div>

          <div>
            <label className="mb-2 block text-sm">Owner password</label>
            <input
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-4 py-3"
            />
          </div>

          {!secret ? (
            <button
              type="button"
              disabled={loading || !email || !password}
              onClick={startEnrollment}
              className="w-full rounded-lg bg-indigo-600 px-4 py-3 font-semibold disabled:opacity-50"
            >
              {loading ? "Preparing..." : "Start authenticator setup"}
            </button>
          ) : (
            <div className="space-y-4 rounded-xl border border-slate-700 p-4">
              <h2 className="font-semibold">1. Add your authenticator</h2>

              <p className="text-sm text-slate-400">
                In your authenticator app, choose to add an account using a
                setup key. Enter this secret manually.
              </p>

              <div className="break-all rounded-lg bg-slate-950 p-3 font-mono text-sm">
                {secret}
              </div>

              <button
                type="button"
                onClick={() => navigator.clipboard.writeText(secret)}
                className="text-sm text-indigo-300 underline"
              >
                Copy setup key
              </button>

              <details className="text-sm">
                <summary className="cursor-pointer text-indigo-300">
                  Show authenticator provisioning URI
                </summary>
                <p className="mt-2 break-all text-slate-400">{otpauthUrl}</p>
              </details>

              <h2 className="pt-2 font-semibold">2. Verify your authenticator</h2>

              <input
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                value={code}
                onChange={(e) =>
                  setCode(e.target.value.replace(/\D/g, "").slice(0, 6))
                }
                placeholder="Enter 6-digit code"
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-4 py-3 text-center text-xl tracking-[0.4em]"
              />

              <button
                type="button"
                disabled={loading || code.length !== 6}
                onClick={verifyEnrollment}
                className="w-full rounded-lg bg-emerald-600 px-4 py-3 font-semibold disabled:opacity-50"
              >
                {loading ? "Verifying..." : "Verify and enable 2FA"}
              </button>
            </div>
          )}

          {error && (
            <p role="alert" className="rounded-lg bg-red-950 p-3 text-sm text-red-300">
              {error}
            </p>
          )}

          {message && (
            <p role="status" className="rounded-lg bg-emerald-950 p-3 text-sm text-emerald-300">
              {message}
            </p>
          )}
        </div>
      </div>
    </main>
  );
}
