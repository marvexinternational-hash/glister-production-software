"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  LayoutDashboard,
  Layers,
  Flame,
  Droplets,
  PackageCheck,
  Tag,
  FileBarChart2,
  Settings,
  Menu,
  X,
  LogOut,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { isSupabaseConfigured } from "@/lib/supabase/config";

const NAV_ITEMS = [
  { href: "/", label: "Dashboard", icon: LayoutDashboard },
  { href: "/lots", label: "Production Lots", icon: Layers },
  { href: "/roasting", label: "Roasting", icon: Flame },
  { href: "/butter", label: "Butter", icon: Droplets },
  { href: "/filling", label: "Filling", icon: PackageCheck },
  { href: "/labeling", label: "Labeling", icon: Tag },
  { href: "/reports", label: "Reports", icon: FileBarChart2 },
  { href: "/settings", label: "Settings", icon: Settings },
];

const MOBILE_TABS = [
  { href: "/", label: "Home", icon: LayoutDashboard },
  { href: "/lots", label: "Lots", icon: Layers },
  { href: "/roasting", label: "Roast", icon: Flame },
  { href: "/butter", label: "Butter", icon: Droplets },
  { href: "/filling", label: "Filling", icon: PackageCheck },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [userEmail, setUserEmail] = useState<string>("");
  const configured = isSupabaseConfigured();

  useEffect(() => {
    if (!configured) return;
    const supabase = createClient();
    supabase.auth.getUser().then(({ data }: { data: { user: { email?: string } | null } }) => {
      if (data.user?.email) setUserEmail(data.user.email);
    });
  }, [configured]);

  async function handleSignOut() {
    if (!configured) return;
    const supabase = createClient();
    await supabase.auth.signOut();
    router.push("/login");
    router.refresh();
  }

  function isActive(href: string) {
    if (href === "/") return pathname === "/";
    return pathname === href || pathname.startsWith(`${href}/`);
  }

  return (
    <div className="min-h-screen flex bg-[#f6f8f6]">
      {/* Mobile overlay */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-30 bg-black/40 lg:hidden"
          onClick={() => setMobileOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 w-64 bg-white border-r border-[#dce5de] flex flex-col transform transition-transform duration-150 lg:translate-x-0 lg:static lg:inset-auto ${
          mobileOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        {/* Brand */}
        <div className="h-18 px-4 flex items-center justify-between border-b border-[#dce5de] bg-white">
          <Link href="/" className="flex items-center gap-2.5" onClick={() => setMobileOpen(false)}>
            <img
              src="/glister-logo.png"
              alt="GLISTER FOOD"
              className="h-12 w-auto object-contain"
            />
          </Link>
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            className="lg:hidden p-1.5 rounded-md text-[#4b6170] hover:bg-gray-100"
            aria-label="Close menu"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Navigation */}
        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
          {NAV_ITEMS.map(({ href, label, icon: Icon }) => {
            const active = isActive(href);
            return (
              <Link
                key={href}
                href={href}
                onClick={() => setMobileOpen(false)}
                className={`flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-[15px] font-medium transition-colors ${
                  active
                    ? "bg-[#15803d] text-white"
                    : "text-[#25382b] hover:bg-[#ecfdf3] hover:text-[#15803d]"
                }`}
              >
                <Icon className="h-5 w-5 shrink-0" />
                <span>{label}</span>
              </Link>
            );
          })}
        </nav>

        {/* Footer / User */}
        <div className="p-3 border-t border-[#dce5de]">
          {userEmail && (
            <div className="px-3 py-1.5 mb-2">
              <div className="text-xs text-[#526358]">Signed in as</div>
              <div className="text-sm font-medium text-[#142218] truncate">{userEmail}</div>
            </div>
          )}
          {configured && (
            <button
              type="button"
              onClick={handleSignOut}
              className="w-full flex items-center gap-2.5 px-3.5 py-2.5 rounded-lg text-sm font-medium text-[#475569] hover:bg-red-50 hover:text-red-700 cursor-pointer"
            >
              <LogOut className="h-4 w-4" />
              Sign Out
            </button>
          )}
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top bar (mobile hamburger + quick lot button) */}
        <header className="h-16 bg-white border-b border-[#dce5de] px-4 lg:px-6 flex items-center justify-between sticky top-0 z-20">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-2 -ml-2 rounded-lg text-[#044568] hover:bg-[#f0f6f9]"
              aria-label="Open menu"
            >
              <Menu className="h-6 w-6" />
            </button>
            <Link href="/" className="lg:hidden flex items-center">
              <img
                src="/glister-logo.png"
                alt="GLISTER FOOD"
                className="h-9 w-auto object-contain"
              />
            </Link>
            <div className="hidden lg:block text-sm font-medium text-[#4b6170]">
              Glister Food — Centralized Production Management
            </div>
          </div>
          <div className="flex items-center gap-2">
            {!configured && (
              <span className="hidden sm:inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold bg-amber-50 text-amber-800 border border-amber-200">
                Test Mode (Local)
              </span>
            )}
            <Link
              href="/lots/new"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#15803d] text-white text-sm font-semibold hover:bg-[#166534]"
            >
              + New Lot
            </Link>
          </div>
        </header>

        <main className="flex-1 p-3.5 sm:p-4 md:p-6 pb-24 lg:pb-6 max-w-[1400px] w-full mx-auto">
          {children}
        </main>

        {/* Thumb-friendly Bottom Navigation Bar (Mobile only) */}
        <nav
          aria-label="Mobile navigation"
          className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white border-t border-[#dce5de] safe-bottom shadow-[0_-2px_10px_rgba(0,0,0,0.05)]"
        >
          <div className="grid grid-cols-5 h-16">
            {MOBILE_TABS.map(({ href, label, icon: Icon }) => {
              const active = isActive(href);
              return (
                <Link
                  key={href}
                  href={href}
                  className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold transition-colors ${
                    active ? "text-[#15803d]" : "text-[#64748b]"
                  }`}
                >
                  <div
                    className={`p-1 rounded-lg ${active ? "bg-[#ecfdf3]" : "bg-transparent"}`}
                  >
                    <Icon className="h-5 w-5" />
                  </div>
                  <span>{label}</span>
                </Link>
              );
            })}
          </div>
        </nav>
      </div>
    </div>
  );
}
