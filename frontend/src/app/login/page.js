"use client";

import { useState } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import BrandLogo from "../../components/BrandLogo";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000/api";

export default function LoginPage() {
  const router = useRouter();
  const [username, setUsername] = useState("admin");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event) {
    event.preventDefault();
    setError("");
    setBusy(true);

    try {
      const response = await fetch(`${API_URL}/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || "Login failed.");
      localStorage.setItem("smart_aqua_token", data.token);
      router.push("/overview");
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="relative min-h-[100dvh] overflow-hidden bg-[#062f35]">
      <Image
        src="/images/smart-aqua-pond-login-background.jpg"
        alt=""
        fill
        priority
        sizes="100vw"
        className="object-cover object-center"
      />
      <div
        className="absolute inset-0"
        style={{ background: "radial-gradient(circle at 50% 42%, rgba(45, 212, 191, 0.18), transparent 45%), linear-gradient(135deg, rgba(3, 35, 43, 0.78), rgba(4, 74, 77, 0.58) 48%, rgba(3, 25, 35, 0.84))" }}
      />
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_center,transparent_20%,rgba(2,20,28,0.2)_100%)]" />

      <section className="relative z-10 flex min-h-[100dvh] items-center justify-center px-4 py-6 sm:px-6 sm:py-10">
        <div className="w-full max-w-md">
          <div className="rounded-3xl border border-white/40 bg-white/85 p-4 shadow-2xl shadow-black/25 backdrop-blur-xl sm:p-8">
            <div className="flex flex-col items-center text-center">
              <BrandLogo size={88} priority className="ring-4 ring-white/90" />
              <p className="mt-4 text-xl font-extrabold tracking-[0.12em] text-[#083f3b]">SMART AQUA</p>
              <p className="mt-1 text-xs font-bold tracking-[0.32em] text-teal-700">POND</p>
            </div>

            <div className="mt-7 text-center">
              <span className="inline-flex items-center gap-2 rounded-full border border-teal-200 bg-teal-50/80 px-3 py-1 text-[11px] font-bold uppercase tracking-[0.14em] text-teal-800">
                <span className="h-1.5 w-1.5 rounded-full bg-teal-500" />
                Intelligent pond care
              </span>
              <h1 className="mt-4 break-words text-2xl font-bold tracking-tight text-slate-950 min-[380px]:text-3xl">Operator sign in</h1>
              <p className="mx-auto mt-2 max-w-sm text-sm leading-relaxed text-slate-600">
                Sign in to monitor your pond and keep your fish healthy.
              </p>
            </div>

            <form onSubmit={submit} className="mt-7">
              {error && (
                <p role="alert" className="mb-5 break-words rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700 [overflow-wrap:anywhere]">
                  {error}
                </p>
              )}

              <label htmlFor="username" className="block text-sm font-semibold text-slate-700">Username</label>
              <div className="relative mt-2">
                <svg className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
                  <circle cx="12" cy="8" r="4" />
                  <path d="M4.5 20a7.5 7.5 0 0 1 15 0" />
                </svg>
                <input
                  id="username"
                  name="username"
                  autoComplete="username"
                  value={username}
                  onChange={(event) => setUsername(event.target.value)}
                  required
                  className="w-full rounded-xl border border-slate-300 bg-white/80 py-3 pl-11 pr-4 text-base text-slate-900 outline-none transition focus:border-teal-600 focus:bg-white focus:ring-4 focus:ring-teal-100 sm:text-sm"
                />
              </div>

              <label htmlFor="password" className="mt-5 block text-sm font-semibold text-slate-700">Password</label>
              <div className="relative mt-2">
                <svg className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
                  <rect x="4" y="10" width="16" height="11" rx="2" />
                  <path d="M8 10V7a4 4 0 0 1 8 0v3" />
                </svg>
                <input
                  id="password"
                  name="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  required
                  className="w-full rounded-xl border border-slate-300 bg-white/80 py-3 pl-11 pr-20 text-base text-slate-900 outline-none transition focus:border-teal-600 focus:bg-white focus:ring-4 focus:ring-teal-100 sm:text-sm"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((value) => !value)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  className="absolute right-1.5 top-1/2 flex h-11 min-w-11 -translate-y-1/2 items-center justify-center rounded-lg px-2 text-xs font-semibold text-teal-700 transition hover:bg-teal-50"
                >
                  {showPassword ? "Hide" : "Show"}
                </button>
              </div>

              <button
                type="submit"
                disabled={busy}
                className="mt-7 flex w-full items-center justify-center gap-2 rounded-xl bg-[#0b4f4a] px-4 py-3.5 text-sm font-bold text-white shadow-lg shadow-teal-950/20 transition hover:bg-[#083f3b] focus:outline-none focus:ring-4 focus:ring-teal-200 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {busy ? (
                  <>
                    <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />
                    Signing in...
                  </>
                ) : (
                  <>
                    Sign in to dashboard
                    <span aria-hidden="true">→</span>
                  </>
                )}
              </button>
            </form>

            <div className="mt-6 flex items-center justify-center gap-2 border-t border-slate-200/80 pt-5 text-xs text-slate-500">
              <svg className="h-4 w-4 text-teal-600" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
                <path d="M12 3 4.5 6v5.5c0 4.6 3.2 7.8 7.5 9.5 4.3-1.7 7.5-4.9 7.5-9.5V6L12 3Z" />
                <path d="m8.5 12 2.2 2.2 4.8-4.8" />
              </svg>
              Secure operator access
            </div>
          </div>

          <p className="mt-5 text-center text-xs font-medium tracking-wide text-white/75 drop-shadow-sm">
            Healthy Pond. Thriving Marine Life.
          </p>
        </div>
      </section>
    </main>
  );
}
