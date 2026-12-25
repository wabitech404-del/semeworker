"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";

export default function AdminLoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [otpCode, setOtpCode] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);
  const [sendingCode, setSendingCode] = useState(false);

  // Function to request the Email OTP
  async function sendOtpCode() {
    if (!email) {
      setError("Please enter your email first.");
      return;
    }
    
    setSendingCode(true);
    setError("");
    setMessage("");

    try {
      const response = await fetch("/api/auth/admin/email-otp/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const result = await response.json();

      if (!response.ok) {
        setError(result.error ?? "Failed to send code.");
        return;
      }

      setMessage("Verification code sent to your email.");
    } catch {
      setError("Network error. Could not send code.");
    } finally {
      setSendingCode(false);
    }
  }

  // Function to submit login with the OTP
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setError("");
    setMessage("");

    try {
      // We send the OTP to your login API. 
      // You will need to update your login API to check the AdminEmailOtp table.
      const response = await fetch("/api/auth/admin/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password, totpCode: otpCode }), // Note: we send otpCode as totpCode to match your existing backend, or change it to `code`
      });
      const result = await response.json();

      if (!response.ok) {
        setError(result.error ?? "Sign in failed.");
        return;
      }

      router.replace("/admin");
      router.refresh();
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-950 px-4 text-white">
      <section className="w-full max-w-md rounded-2xl border border-white/10 bg-slate-900 p-7">
        <p className="text-sm font-bold tracking-widest text-cyan-400">TENKIR BINGO</p>
        <h1 className="mb-2 mt-3 text-2xl font-bold">Admin sign in</h1>
        <p className="mb-6 text-sm text-slate-400">Authorized administrators only.</p>

        <form onSubmit={submit} className="space-y-4">
          <label className="block text-sm">
            Email
            <input type="email" required autoComplete="username" value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="mt-2 w-full rounded-xl border border-white/10 bg-slate-950 p-3" />
          </label>
          
          <label className="block text-sm">
            Password
            <input type="password" required autoComplete="current-password" value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="mt-2 w-full rounded-xl border border-white/10 bg-slate-950 p-3" />
          </label>

          <div className="block text-sm">
            <div className="flex items-center justify-between mb-2">
              <label>Verification Code (Owner only)</label>
              <button
                type="button"
                onClick={sendOtpCode}
                disabled={sendingCode || !email}
                className="text-xs text-cyan-400 hover:text-cyan-300 disabled:opacity-50"
              >
                {sendingCode ? "Sending..." : "Send Code to Email"}
              </button>
            </div>
            <input 
              inputMode="numeric" 
              autoComplete="one-time-code" 
              maxLength={6}
              value={otpCode} 
              onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
              placeholder="Enter 6-digit code"
              className="w-full rounded-xl border border-white/10 bg-slate-950 p-3 tracking-widest" 
            />
          </div>

          {error && <p role="alert" className="rounded-lg bg-red-500/10 p-3 text-sm text-red-300">{error}</p>}
          {message && <p role="status" className="rounded-lg bg-emerald-500/10 p-3 text-sm text-emerald-300">{message}</p>}

          <button disabled={loading} className="w-full rounded-xl bg-cyan-400 p-3 font-bold text-slate-950 disabled:opacity-60">
            {loading ? "Signing in..." : "Sign in"}
          </button>
        </form>
      </section>
    </main>
  );
}