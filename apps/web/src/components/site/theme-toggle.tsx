"use client";

import React from "react";
import { Moon, Sun } from "lucide-react";
import { useTheme } from "@/lib/theme-context";
import { cn } from "@skillhill/ui";

interface ThemeToggleProps {
  className?: string;
  size?: "sm" | "md" | "lg";
  showLabel?: boolean;
}

export function ThemeToggle({ className, size = "md", showLabel = false }: ThemeToggleProps) {
  const { theme, toggleTheme } = useTheme();
  const isDark = theme === "dark";

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={isDark ? "Switch to light theme" : "Switch to dark theme"}
      title={isDark ? "Switch to light theme" : "Switch to dark theme"}
      className={cn(
        "inline-flex items-center justify-center rounded-lg border transition-all duration-150 motion-press focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500 select-none",
        isDark
          ? "border-zinc-800 bg-zinc-900/80 text-zinc-300 hover:border-zinc-700 hover:bg-zinc-800 hover:text-white"
          : "border-slate-300 bg-white text-slate-700 hover:border-slate-400 hover:bg-slate-100 hover:text-slate-900 shadow-xs",
        size === "sm" ? "h-8 w-8 text-xs p-1.5" : size === "lg" ? "h-11 w-11 text-base p-2.5" : "h-9 w-9 text-sm p-2",
        showLabel && "w-auto px-3 gap-2",
        className
      )}
    >
      {isDark ? (
        <Sun className="h-4 w-4 shrink-0 text-amber-400 transition-transform duration-200 rotate-0" aria-hidden="true" />
      ) : (
        <Moon className="h-4 w-4 shrink-0 text-indigo-600 transition-transform duration-200 rotate-0" aria-hidden="true" />
      )}
      {showLabel && (
        <span className="text-xs font-medium">
          {isDark ? "Light Mode" : "Dark Mode"}
        </span>
      )}
    </button>
  );
}
