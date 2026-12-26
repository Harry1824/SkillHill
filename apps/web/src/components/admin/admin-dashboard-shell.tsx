"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useAdminAuth } from "@/lib/admin-auth-context";
import { BrandLogo, Badge, Button } from "@skillhill/ui";
import { ThemeToggle } from "@/components/site/theme-toggle";
import {
  LayoutDashboard,
  Code2,
  Trophy,
  Terminal,
  Users,
  ShieldCheck,
  History,
  Coins,
  LogOut,
  ExternalLink,
  Menu,
  X,
  Server,
  ShieldAlert,
  ChevronRight,
} from "lucide-react";

interface AdminDashboardShellProps {
  children: React.ReactNode;
}

const navItems = [
  { name: "Overview", href: "/admin", icon: LayoutDashboard },
  { name: "Problems", href: "/admin/problems", icon: Code2 },
  { name: "Contests", href: "/admin/contests", icon: Trophy },
  { name: "Submissions", href: "/admin/submissions", icon: Terminal },
  { name: "User Moderation", href: "/admin/users", icon: Users },
  { name: "KYC Review", href: "/admin/kyc", icon: ShieldCheck },
  { name: "Typing Rewards", href: "/admin/rewards", icon: Coins },
  { name: "Audit Trail", href: "/admin/audit", icon: History },
];

export function AdminDashboardShell({ children }: AdminDashboardShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const { admin, isLoading, logout } = useAdminAuth();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  // Handle escape key to close mobile menu
  React.useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && mobileMenuOpen) {
        setMobileMenuOpen(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [mobileMenuOpen]);

  // If loading session, show clean skeleton
  if (isLoading) {
    return (
      <div className="flex min-h-screen bg-zinc-950 text-zinc-100">
        <aside className="hidden w-64 flex-col border-r border-zinc-800/80 bg-zinc-900/60 p-4 md:flex">
          <div className="h-8 w-32 animate-pulse rounded bg-zinc-800 mb-8" />
          <div className="space-y-3">
            {[1, 2, 3, 4, 5, 6].map((i) => (
              <div key={i} className="h-9 w-full animate-pulse rounded-lg bg-zinc-800/60" />
            ))}
          </div>
        </aside>
        <main className="flex-1 p-6 md:p-8">
          <div className="h-8 w-48 animate-pulse rounded bg-zinc-800 mb-6" />
          <div className="grid grid-cols-1 gap-4 md:grid-cols-4 mb-8">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-28 animate-pulse rounded-xl bg-zinc-900/60 border border-zinc-800/50" />
            ))}
          </div>
        </main>
      </div>
    );
  }

  // If not authenticated admin, redirect to login
  React.useEffect(() => {
    if (!isLoading && !admin) {
      router.replace(`/admin/login?from=${encodeURIComponent(pathname)}`);
    }
  }, [isLoading, admin, router, pathname]);

  if (!admin) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-zinc-950 text-zinc-100">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-red-500 border-t-transparent" />
      </div>
    );
  }

  const handleLogout = async () => {
    setIsLoggingOut(true);
    try {
      await logout();
      router.push("/admin/login");
    } finally {
      setIsLoggingOut(false);
    }
  };

  const currentNav = navItems.find(
    (item) => item.href === pathname || (item.href !== "/admin" && pathname.startsWith(item.href))
  ) || { name: "Dashboard" };

  return (
    <div className="flex min-h-screen bg-zinc-950 text-zinc-100 font-sans selection:bg-orange-500/30 selection:text-orange-200">
      {/* Mobile Drawer Backdrop */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/80 backdrop-blur-sm md:hidden animate-fade-in"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      {/* Sidebar (Desktop + Mobile) */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 flex w-64 flex-col border-r border-zinc-800/80 bg-zinc-900/95 backdrop-blur-md transition-transform duration-200 ease-in-out md:static md:translate-x-0 ${
          mobileMenuOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        {/* Brand & Staff Badge */}
        <div className="flex h-16 items-center justify-between border-b border-zinc-800/80 px-4">
          <div className="flex items-center gap-2">
            <BrandLogo isAdmin size="md" />
            <span className="rounded bg-red-500/10 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-red-400 border border-red-500/20">
              Staff
            </span>
          </div>
          <button
            onClick={() => setMobileMenuOpen(false)}
            aria-label="Close admin menu"
            className="rounded-lg p-1.5 text-zinc-400 hover:text-white hover:bg-zinc-800 md:hidden"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Navigation Links */}
        <div className="flex-1 overflow-y-auto px-3 py-4">
          <div className="mb-2 px-3 text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
            Platform Management
          </div>
          <nav className="space-y-1.5">
            {navItems.map((item) => {
              const isActive =
                item.href === "/admin"
                  ? pathname === "/admin"
                  : pathname.startsWith(item.href);
              const Icon = item.icon;

              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileMenuOpen(false)}
                  className={`flex min-h-[40px] items-center gap-3 rounded-lg px-3 py-2 text-xs font-medium border transition-all motion-press ${
                    isActive
                      ? "bg-red-500/10 text-red-400 font-semibold border-red-500/30 shadow-sm"
                      : "border-zinc-800/80 bg-zinc-950/40 text-zinc-400 hover:border-zinc-700 hover:bg-zinc-800/60 hover:text-zinc-200"
                  }`}
                >
                  <Icon
                    className={`h-4 w-4 shrink-0 ${
                      isActive ? "text-red-400" : "text-zinc-400"
                    }`}
                  />
                  <span>{item.name}</span>
                  {isActive && (
                    <ChevronRight className="ml-auto h-3.5 w-3.5 text-red-400" />
                  )}
                </Link>
              );
            })}
          </nav>

          {/* Platform Status Section */}
          <div className="mt-8 px-3">
            <div className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
              Operational Status
            </div>
            <div className="space-y-2 rounded-lg border border-zinc-800/60 bg-zinc-950/60 p-2.5 text-[11px]">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-zinc-400">
                  <Server className="h-3.5 w-3.5 text-emerald-400" />
                  Judge Sandbox
                </span>
                <span className="flex items-center gap-1 text-[10px] font-medium text-emerald-400">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
                  Online
                </span>
              </div>
              <div className="flex items-center justify-between border-t border-zinc-800/40 pt-1.5">
                <span className="flex items-center gap-1.5 text-zinc-400">
                  <ShieldAlert className="h-3.5 w-3.5 text-amber-400" />
                  Payment Engine
                </span>
                <span className="rounded bg-amber-500/10 px-1 py-0.2 text-[9px] font-bold text-amber-400 border border-amber-500/20">
                  Disabled
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Admin User Footer */}
        <div className="border-t border-zinc-800/80 bg-zinc-950/60 p-3">
          <div className="mb-2 flex items-center justify-between">
            <div className="truncate">
              <div className="text-xs font-semibold text-zinc-200 truncate">
                {admin.username || admin.email}
              </div>
              <div className="text-[10px] text-zinc-500 truncate">{admin.email}</div>
            </div>
            <Badge variant="danger" className="text-[9px] uppercase px-1.5 py-0.5">
              Admin
            </Badge>
          </div>

          <div className="grid grid-cols-2 gap-1.5 pt-1">
            <Link
              href="/problems"
              target="_blank"
              className="flex items-center justify-center gap-1 rounded bg-zinc-800/60 px-2 py-1.5 text-[10px] font-medium text-zinc-400 hover:bg-zinc-800 hover:text-white transition"
              title="Open public player view in new tab"
            >
              <ExternalLink className="h-3 w-3" />
              <span>Player View</span>
            </Link>
            <button
              onClick={handleLogout}
              disabled={isLoggingOut}
              className="flex items-center justify-center gap-1 rounded bg-red-950/30 border border-red-900/30 px-2 py-1.5 text-[10px] font-medium text-red-400 hover:bg-red-900/50 hover:text-red-200 transition"
              title="Sign out of staff console"
            >
              <LogOut className="h-3 w-3" />
              <span>{isLoggingOut ? "..." : "Sign Out"}</span>
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex flex-1 flex-col overflow-hidden">
        {/* Top Header */}
        <header className="flex h-16 items-center justify-between border-b border-zinc-800/80 bg-zinc-900/50 px-4 md:px-6 backdrop-blur-md">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setMobileMenuOpen(true)}
              className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-white md:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="flex items-center gap-2">
              <span className="text-xs text-zinc-500 font-medium">Administration</span>
              <ChevronRight className="h-3.5 w-3.5 text-zinc-600" />
              <h1 className="text-sm font-semibold text-white tracking-tight">
                {currentNav.name}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <ThemeToggle size="sm" />
            <div className="hidden sm:flex items-center gap-2 rounded-full border border-zinc-800 bg-zinc-900 px-3 py-1 text-xs text-zinc-400">
              <span className="h-2 w-2 rounded-full bg-emerald-500" />
              <span>Server: <strong className="text-zinc-200">Express API</strong></span>
            </div>
            <div className="hidden sm:flex items-center gap-2 rounded-full border border-zinc-800 bg-zinc-900 px-3 py-1 text-xs text-zinc-400">
              <span className="h-2 w-2 rounded-full bg-emerald-500" />
              <span>DB: <strong className="text-zinc-200">MongoDB</strong></span>
            </div>
          </div>
        </header>

        {/* Page Body */}
        <main className="flex-1 overflow-y-auto p-4 md:p-6 lg:p-8">
          {children}
        </main>
      </div>
    </div>
  );
}
