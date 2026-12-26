import * as React from "react";
import Link from "next/link";
import { BrandLogo } from "@skillhill/ui";
import { MessageSquare } from "lucide-react";

export function Footer() {
  const currentYear = new Date().getFullYear();

  return (
    <footer className="border-t border-border bg-zinc-950 text-zinc-400">
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:py-16">
        <div className="grid grid-cols-1 gap-8 md:grid-cols-2 lg:grid-cols-5">
          {/* Brand Statement */}
          <div className="lg:col-span-2 space-y-4">
            <Link href="/" className="inline-block" aria-label="SkillHill Home">
              <BrandLogo size="md" />
            </Link>
            <p className="max-w-sm text-sm text-zinc-400 leading-relaxed">
              Skill-based coding contests. Pay ₹20 to enter, solve against the clock, and win prize money credited straight to your wallet.
            </p>
            <div className="pt-2">
              <a
                href="https://wa.me/917479934748"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-1.5 text-xs font-medium text-emerald-400 hover:border-emerald-600/40 hover:bg-emerald-950/20 transition-colors"
              >
                <MessageSquare className="h-3.5 w-3.5" />
                <span>WhatsApp: +91 7479934748</span>
              </a>
            </div>
          </div>

          {/* Links: Compete */}
          <div className="space-y-3">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-zinc-200">
              Compete
            </h4>
            <ul className="space-y-2 text-sm">
              <li>
                <Link href="/contests" className="hover:text-zinc-100 transition-colors">
                  Contests
                </Link>
              </li>
              <li>
                <Link href="/problems" className="hover:text-zinc-100 transition-colors">
                  Practice library
                </Link>
              </li>
              <li>
                <Link href="/contests?status=upcoming" className="hover:text-zinc-100 transition-colors">
                  Upcoming
                </Link>
              </li>
            </ul>
          </div>

          {/* Links: Account */}
          <div className="space-y-3">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-zinc-200">
              Account
            </h4>
            <ul className="space-y-2 text-sm">
              <li>
                <Link href="/dashboard" className="hover:text-zinc-100 transition-colors">
                  Dashboard
                </Link>
              </li>
              <li>
                <Link href="/wallet" className="hover:text-zinc-100 transition-colors">
                  Wallet
                </Link>
              </li>
              <li>
                <Link href="/prizes" className="hover:text-zinc-100 transition-colors">
                  My prizes
                </Link>
              </li>
            </ul>
          </div>

          {/* Links: Get Started & Legal */}
          <div className="space-y-3">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-zinc-200">
              Get started
            </h4>
            <ul className="space-y-2 text-sm">
              <li>
                <Link href="/register" className="hover:text-zinc-100 transition-colors">
                  Create account
                </Link>
              </li>
              <li>
                <Link href="/login" className="hover:text-zinc-100 transition-colors">
                  Sign in
                </Link>
              </li>
              <li>
                <Link href="/privacy" className="hover:text-zinc-100 transition-colors">
                  Privacy Policy
                </Link>
              </li>
              <li>
                <Link href="/terms" className="hover:text-zinc-100 transition-colors">
                  Terms of Service
                </Link>
              </li>
              <li>
                <Link href="/admin/login" className="hover:text-zinc-100 transition-colors text-zinc-500 text-xs">
                  Staff Portal
                </Link>
              </li>
            </ul>
          </div>
        </div>

        {/* Sub-Footer */}
        <div className="mt-12 pt-8 border-t border-zinc-900 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-zinc-500">
          <p>© {currentYear} SkillHill. All rights reserved.</p>
          <p className="text-center sm:text-right">
            Prizes are credited automatically after each contest settles.
          </p>
        </div>
      </div>
    </footer>
  );
}
