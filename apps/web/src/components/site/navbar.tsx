"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { BrandLogo, Button, UserAvatar } from "@skillhill/ui";
import {
  Menu,
  X,
  MessageSquare,
  Trophy,
  BarChart3,
  BookOpen,
  Code2,
  Keyboard,
  LayoutDashboard,
  Wallet,
  Gift,
  Shield,
  User,
  LogOut,
  ChevronRight,
} from "lucide-react";
import { cn } from "@skillhill/ui";
import { useAuth } from "@/lib/auth-context";
import { ThemeToggle } from "./theme-toggle";

interface NavLinkItem {
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
}

const NAV_LINKS: NavLinkItem[] = [
  { label: "Contests", href: "/contests", icon: Trophy },
  { label: "Leaderboard", href: "/leaderboard", icon: BarChart3 },
  { label: "Study Plans", href: "/study-plans", icon: BookOpen },
  { label: "Problems", href: "/problems", icon: Code2 },
  { label: "Typing Test", href: "/typing-test", icon: Keyboard },
  { label: "Dashboard", href: "/dashboard", icon: LayoutDashboard },
  { label: "Wallet", href: "/wallet", icon: Wallet },
  { label: "Prizes", href: "/prizes", icon: Gift },
];

export function Navbar() {
  const { user, logout } = useAuth();
  const [mobileMenuOpen, setMobileMenuOpen] = React.useState(false);
  const pathname = usePathname();

  // Close mobile drawer upon route change
  React.useEffect(() => {
    setMobileMenuOpen(false);
  }, [pathname]);

  // Handle escape key to close mobile drawer
  React.useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && mobileMenuOpen) {
        setMobileMenuOpen(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [mobileMenuOpen]);

  // Prevent background scroll when mobile menu is open
  React.useEffect(() => {
    if (mobileMenuOpen) {
      document.body.style.overflow = "hidden";
    } else {
      document.body.style.overflow = "";
    }
    return () => {
      document.body.style.overflow = "";
    };
  }, [mobileMenuOpen]);

  return (
    <>
      <header className="sticky top-0 z-50 border-b border-zinc-800/80 bg-zinc-950/90 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-2.5 sm:px-6 gap-2">
        {/* Brand Logo - Visually distinct container */}
        <Link
          href="/"
          className="flex items-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500 rounded-lg p-1 shrink-0 min-w-0"
          aria-label="SkillHill Home"
        >
          <BrandLogo size="md" />
        </Link>

        {/* Desktop Navigation Links — Individually Boxed Buttons */}
        <nav
          className="hidden lg:flex items-center gap-1.5 xl:gap-2 overflow-x-auto scrollbar-none py-1"
          aria-label="Primary Navigation"
        >
          {NAV_LINKS.map((link) => {
            const isActive = pathname === link.href || pathname.startsWith(`${link.href}/`);
            return (
              <Link
                key={link.href}
                href={link.href}
                className={cn(
                  "inline-flex items-center justify-center h-9 px-2.5 xl:px-3 text-xs xl:text-sm font-medium rounded-lg border transition-all duration-150 select-none motion-press",
                  isActive
                    ? "border-orange-500/60 bg-orange-950/40 text-orange-400 font-semibold shadow-sm shadow-orange-950/20"
                    : "border-zinc-800/90 bg-zinc-900/60 text-zinc-300 hover:text-white hover:border-zinc-700 hover:bg-zinc-800/80",
                  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500 focus-visible:ring-offset-1 focus-visible:ring-offset-zinc-950"
                )}
              >
                {link.label}
              </Link>
            );
          })}
        </nav>

        {/* Right CTA Actions — Individually Boxed Buttons (Desktop lg+) */}
        <div className="hidden lg:flex items-center gap-2 shrink-0">
          {/* Theme Toggle */}
          <ThemeToggle />

          {/* WhatsApp Support Box */}
          <a
            href="https://wa.me/917479934748"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 h-9 px-2.5 xl:px-3 rounded-lg border border-emerald-900/50 bg-emerald-950/30 text-xs font-medium text-emerald-400 hover:border-emerald-700/60 hover:bg-emerald-900/40 hover:text-emerald-300 transition-all duration-150 motion-press focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
            title="WhatsApp Support: +91 7479934748"
          >
            <MessageSquare className="h-3.5 w-3.5 text-emerald-400" />
            <span className="hidden xl:inline">Support</span>
          </a>

          {user ? (
            <div className="flex items-center gap-2">
              {/* Admin Portal Box */}
              {user.role === "admin" && (
                <Link href="/admin/login">
                  <Button
                    variant="secondary"
                    size="sm"
                    className="h-9 px-3 text-xs bg-red-950/60 text-red-300 border border-red-800/60 hover:bg-red-900/60 hover:border-red-700 rounded-lg shadow-sm"
                  >
                    Admin Portal
                  </Button>
                </Link>
              )}

              {/* User Profile Box */}
              <Link href="/profile">
                <Button
                  variant="outline"
                  size="sm"
                  className={cn(
                    "h-9 px-3 text-xs border rounded-lg flex items-center gap-1.5 shadow-sm transition-all duration-150",
                    pathname.startsWith("/profile")
                      ? "border-orange-500/60 bg-orange-950/40 text-orange-400 font-semibold"
                      : "border-zinc-800/90 bg-zinc-900/70 hover:border-orange-500/40 hover:bg-zinc-800 text-orange-400"
                  )}
                >
                  <UserAvatar
                    src={user.avatarUrl}
                    name={user.firstName || user.username}
                    size="xs"
                    className="h-5 w-5"
                  />
                  <span className="max-w-[100px] truncate">{user.username || user.firstName}</span>
                </Button>
              </Link>

              {/* Sign out Box */}
              <Button
                variant="outline"
                size="sm"
                onClick={() => logout()}
                className="h-9 px-3 text-xs border border-zinc-800/90 bg-zinc-900/40 hover:bg-zinc-800 hover:text-white text-zinc-400 rounded-lg shadow-sm"
              >
                Sign out
              </Button>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <Link href="/login">
                <Button
                  variant="outline"
                  size="sm"
                  className="h-9 px-3.5 text-xs border border-zinc-800/90 bg-zinc-900/60 hover:border-zinc-700 hover:bg-zinc-800 text-zinc-200 hover:text-white rounded-lg shadow-sm"
                >
                  Sign in
                </Button>
              </Link>
              <Link href="/register">
                <Button
                  variant="primary"
                  size="sm"
                  className="h-9 px-3.5 text-xs font-semibold bg-orange-600 hover:bg-orange-500 border border-orange-500/60 rounded-lg shadow-sm shadow-orange-950/30"
                >
                  Get started
                </Button>
              </Link>
            </div>
          )}
        </div>

        {/* Mobile Controls — Sized for Touch Ergonomics (~44px hit area) */}
        <div className="flex lg:hidden items-center gap-1.5 sm:gap-2 shrink-0">
          {/* Mobile Quick Theme Toggle */}
          <ThemeToggle size="sm" />

          {!user ? (
            <Link href="/register" className="hidden sm:inline-flex">
              <Button
                variant="primary"
                size="sm"
                className="h-9 px-2.5 text-xs font-semibold bg-orange-600 hover:bg-orange-500 border border-orange-500/60 rounded-lg"
              >
                Get started
              </Button>
            </Link>
          ) : (
            <Link href="/profile" className="hidden sm:inline-flex">
              <div className="h-9 px-2.5 rounded-lg border border-zinc-800 bg-zinc-900 flex items-center gap-1.5 text-xs text-orange-400 font-semibold">
                <UserAvatar
                  src={user.avatarUrl}
                  name={user.firstName || user.username}
                  size="xs"
                  className="h-4 w-4"
                />
                <span className="max-w-[70px] truncate">{user.username || user.firstName}</span>
              </div>
            </Link>
          )}

          {/* Ergonomic 44x44 CSS Pixels Touch Target Hamburger Toggle Button */}
          <button
            type="button"
            id="mobile-menu-toggle-button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            aria-expanded={mobileMenuOpen}
            aria-controls="mobile-navigation-menu"
            aria-label={mobileMenuOpen ? "Close navigation menu" : "Open navigation menu"}
            className="inline-flex h-11 w-11 min-h-[44px] min-w-[44px] items-center justify-center rounded-lg border border-zinc-800 bg-zinc-900/90 p-2.5 text-zinc-100 hover:bg-zinc-800 hover:text-white hover:border-zinc-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500 motion-press transition-colors shrink-0"
          >
            {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>
    </header>

    {/* Mobile Drawer Navigation with Individually Boxed Links (rendered outside header to avoid backdrop-filter containing block trap) */}
    {mobileMenuOpen && (
      <div className="lg:hidden">
        {/* Backdrop */}
        <div
          className="fixed inset-0 top-16 z-40 bg-black/80 backdrop-blur-sm animate-fade-in"
          onClick={() => setMobileMenuOpen(false)}
          aria-hidden="true"
        />

        {/* Drawer Panel */}
        <div
          id="mobile-navigation-menu"
          role="dialog"
          aria-modal="true"
          aria-label="Mobile Navigation"
          className="fixed inset-x-0 top-16 bottom-0 z-50 overflow-y-auto border-b border-zinc-800 bg-zinc-950 px-4 py-5 shadow-2xl animate-in slide-in-from-top-3 duration-200"
        >
            {/* Authenticated User Overview Card */}
            {user ? (
              <div className="mb-4 rounded-xl border border-zinc-800/90 bg-zinc-900/70 p-3.5 space-y-2.5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <UserAvatar
                      src={user.avatarUrl}
                      name={user.firstName || user.username}
                      size="md"
                      className="h-10 w-10 text-base"
                    />
                    <div>
                      <p className="text-sm font-bold text-white leading-tight">
                        {user.firstName ? `${user.firstName} ${user.lastName || ""}` : user.username}
                      </p>
                      <p className="text-xs font-mono text-zinc-400">@{user.username}</p>
                    </div>
                  </div>
                  {user.role === "admin" && (
                    <span className="rounded bg-red-500/10 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-red-400 border border-red-500/30">
                      Staff
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-2 pt-1 border-t border-zinc-800/60">
                  <Link
                    href="/profile"
                    onClick={() => setMobileMenuOpen(false)}
                    className="flex h-10 items-center justify-center gap-1.5 rounded-lg border border-orange-500/40 bg-orange-950/30 px-3 text-xs font-semibold text-orange-400 hover:bg-orange-900/40 transition"
                  >
                    <User className="h-3.5 w-3.5" />
                    <span>My Profile</span>
                  </Link>

                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      logout();
                    }}
                    className="flex h-10 items-center justify-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-900 px-3 text-xs font-medium text-zinc-400 hover:bg-zinc-800 hover:text-white transition"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    <span>Sign Out</span>
                  </button>
                </div>

                {user.role === "admin" && (
                  <Link
                    href="/admin/login"
                    onClick={() => setMobileMenuOpen(false)}
                    className="flex h-10 w-full items-center justify-center gap-1.5 rounded-lg border border-red-800/60 bg-red-950/40 text-xs font-semibold text-red-300 hover:bg-red-900/50 transition"
                  >
                    <Shield className="h-3.5 w-3.5" />
                    <span>Open Admin Portal</span>
                  </Link>
                )}
              </div>
            ) : (
              <div className="mb-4 grid grid-cols-2 gap-2">
                <Link
                  href="/login"
                  onClick={() => setMobileMenuOpen(false)}
                  className="flex h-11 items-center justify-center rounded-xl border border-zinc-800 bg-zinc-900/80 px-4 text-xs font-medium text-zinc-200 hover:bg-zinc-800 hover:text-white transition"
                >
                  Sign in
                </Link>
                <Link
                  href="/register"
                  onClick={() => setMobileMenuOpen(false)}
                  className="flex h-11 items-center justify-center rounded-xl border border-orange-500/60 bg-orange-600 px-4 text-xs font-semibold text-white hover:bg-orange-500 transition shadow-sm shadow-orange-950/40"
                >
                  Get started
                </Link>
              </div>
            )}

            {/* Navigation Section Title */}
            <div className="mb-2 px-1 text-[11px] font-semibold uppercase tracking-wider text-zinc-500 font-mono">
              Platform Modules
            </div>

            {/* Navigation Links — Individually Boxed Touch Targets (~44px) */}
            <nav className="flex flex-col space-y-1.5" aria-label="Mobile Navigation Links">
              {NAV_LINKS.map((link) => {
                const isActive = pathname === link.href || pathname.startsWith(`${link.href}/`);
                const Icon = link.icon;
                return (
                  <Link
                    key={link.href}
                    href={link.href}
                    onClick={() => setMobileMenuOpen(false)}
                    className={cn(
                      "flex min-h-[44px] items-center justify-between px-3.5 py-2.5 rounded-xl border text-sm font-medium transition-all duration-150 motion-press",
                      isActive
                        ? "border-orange-500/60 bg-orange-950/30 text-orange-400 font-semibold shadow-sm"
                        : "border-zinc-800/80 bg-zinc-900/50 text-zinc-300 hover:text-white hover:bg-zinc-850 hover:border-zinc-700"
                    )}
                  >
                    <div className="flex items-center gap-3">
                      <div
                        className={cn(
                          "p-1.5 rounded-lg border",
                          isActive
                            ? "border-orange-500/40 bg-orange-500/10 text-orange-400"
                            : "border-zinc-800 bg-zinc-950 text-zinc-400"
                        )}
                      >
                        <Icon className="h-4 w-4" />
                      </div>
                      <span>{link.label}</span>
                    </div>
                    <ChevronRight
                      className={cn(
                        "h-4 w-4 transition-transform",
                        isActive ? "text-orange-400" : "text-zinc-600"
                      )}
                    />
                  </Link>
                );
              })}
            </nav>

            {/* Theme Preference Boxed Row */}
            <div className="mt-4 flex items-center justify-between rounded-xl border border-zinc-800/80 bg-zinc-900/50 p-3">
              <span className="text-xs font-medium text-zinc-300">Theme Appearance</span>
              <ThemeToggle showLabel size="sm" />
            </div>

            {/* WhatsApp Support Boxed Card */}
            <div className="mt-3 pt-3 border-t border-zinc-800/80">
              <a
                href="https://wa.me/917479934748"
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => setMobileMenuOpen(false)}
                className="flex min-h-[44px] items-center justify-center gap-2.5 rounded-xl border border-emerald-900/50 bg-emerald-950/30 px-4 py-2.5 text-xs font-semibold text-emerald-400 hover:border-emerald-700/60 hover:bg-emerald-900/40 hover:text-emerald-300 transition-all shadow-sm"
              >
                <MessageSquare className="h-4 w-4 text-emerald-400" />
                <span>WhatsApp Support (+91 7479934748)</span>
              </a>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
