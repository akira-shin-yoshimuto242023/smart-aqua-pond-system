"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import BrandLogo from "./BrandLogo";
import Icon from "./Icon";

const links = [
  ["/overview", "Dashboard", "dashboard"],
  ["/ai-analysis", "AI Analysis & Alerts", "camera"],
  ["/response-feeding", "Response & Feeding", "feed"],
  ["/fish-inventory", "Fish Inventory", "fish"],
  ["/records", "Record History", "records"],
  ["/sensors", "Sensor Calibration", "temperature"],
  ["/operator", "Operator", "user"],
];

function SidebarContent({ pathname, onNavigate, onLogout }) {
  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-3 border-b border-white/10 px-5 py-5">
        <BrandLogo size={52} priority />
        <div className="min-w-0">
          <p className="font-bold tracking-wide text-white">SMART AQUA</p>
          <p className="mt-0.5 text-xs text-teal-100/80">Pond monitoring console</p>
        </div>
      </div>

      <nav className="flex-1 space-y-1.5 overflow-y-auto px-3 py-5" aria-label="Main navigation">
        {links.map(([href, label, icon]) => {
          const active = pathname === href;
          return (
            <Link
              key={href}
              href={href}
              onClick={onNavigate}
              aria-current={active ? "page" : undefined}
              className={`flex min-h-11 items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition ${
                active
                  ? "bg-teal-600 text-white shadow-lg shadow-black/10"
                  : "text-teal-50/85 hover:bg-white/10 hover:text-white"
              }`}
            >
              <Icon name={icon} size={19} />
              <span>{label}</span>
            </Link>
          );
        })}
      </nav>

      <div className="mx-4 mb-4 rounded-xl border border-white/10 bg-white/5 p-3.5">
        <div className="flex items-start gap-2.5">
          <Icon name="note" size={18} className="mt-0.5 text-teal-300" />
          <p className="text-xs leading-relaxed text-teal-50/80">
            Review water readings and alerts regularly for timely pond care.
          </p>
        </div>
      </div>

      <button
        type="button"
        onClick={onLogout}
        className="m-4 mt-0 flex min-h-11 items-center justify-center gap-2 rounded-xl border border-white/15 px-3 py-2.5 text-sm font-semibold text-teal-50 transition hover:bg-white/10 hover:text-white"
      >
        <Icon name="logout" size={18} />
        Sign out
      </button>
    </div>
  );
}

export default function AppShell({ children }) {
  const pathname = usePathname();
  const router = useRouter();
  const [menuOpen, setMenuOpen] = useState(false);
  const currentPage = links.find(([href]) => href === pathname)?.[1] || "Pond Monitoring System";

  useEffect(() => {
    setMenuOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!menuOpen) return undefined;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const closeOnEscape = (event) => {
      if (event.key === "Escape") setMenuOpen(false);
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", closeOnEscape);
    };
  }, [menuOpen]);

  function logout() {
    localStorage.removeItem("smart_aqua_token");
    setMenuOpen(false);
    router.push("/login");
  }

  return (
    <div className="min-h-screen lg:flex">
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 bg-[#103b3b] lg:block">
        <SidebarContent pathname={pathname} onLogout={logout} />
      </aside>

      {menuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <button
            type="button"
            aria-label="Close navigation"
            onClick={() => setMenuOpen(false)}
            className="absolute inset-0 bg-slate-950/45 backdrop-blur-sm"
          />
          <div className="absolute inset-y-0 left-0 w-[min(20rem,88vw)] bg-[#103b3b] shadow-2xl">
            <button
              type="button"
              onClick={() => setMenuOpen(false)}
              aria-label="Close menu"
              className="absolute right-3 top-3 z-10 flex h-11 w-11 items-center justify-center rounded-full text-white hover:bg-white/10"
            >
              <Icon name="close" size={20} />
            </button>
            <SidebarContent
              pathname={pathname}
              onNavigate={() => setMenuOpen(false)}
              onLogout={logout}
            />
          </div>
        </div>
      )}

      <main className="min-w-0 flex-1">
        <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/90 backdrop-blur-xl">
          <div className="mx-auto flex h-16 max-w-[1600px] items-center justify-between gap-2 px-4 sm:gap-3 sm:px-6 lg:h-20 lg:px-8">
            <div className="flex min-w-0 items-center gap-2 sm:gap-3">
              <button
                type="button"
                onClick={() => setMenuOpen(true)}
                aria-label="Open navigation"
                aria-expanded={menuOpen}
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50 lg:hidden"
              >
                <Icon name="menu" size={21} />
              </button>
              <BrandLogo size={42} className="hidden sm:block lg:hidden" priority />
              <div className="min-w-0">
                <p className="hidden text-[10px] font-bold uppercase tracking-[0.18em] text-teal-700 sm:block">
                  Smart Aqua Pond
                </p>
                <h1 className="truncate text-sm font-bold text-slate-900 sm:text-lg">{currentPage}</h1>
              </div>
            </div>

            <Link
              href="/operator"
              className="flex min-h-11 min-w-11 shrink-0 items-center justify-center gap-2 rounded-xl px-0 text-sm font-semibold text-slate-600 transition hover:bg-slate-100 hover:text-teal-800 sm:min-w-0 sm:px-3"
            >
              <Icon name="user" size={18} />
              <span className="hidden sm:inline">Operator</span>
            </Link>
          </div>
        </header>

        <div className="mx-auto max-w-[1600px] p-4 sm:p-6 lg:p-8">{children}</div>
      </main>
    </div>
  );
}
