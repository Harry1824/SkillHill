import * as React from "react";
import { cn } from "./utils";

export interface BadgeProps extends React.HTMLAttributes<HTMLDivElement> {
  variant?:
    | "default"
    | "orange"
    | "indigo"
    | "secondary"
    | "outline"
    | "success"
    | "warning"
    | "danger"
    | "info";
}

const variantStyles: Record<NonNullable<BadgeProps["variant"]>, string> = {
  default: "bg-orange-950/70 text-orange-400 border border-orange-800/60",
  orange: "bg-orange-950/70 text-orange-400 border border-orange-800/60",
  indigo: "bg-indigo-950/70 text-indigo-400 border border-indigo-800/60",
  secondary: "bg-zinc-800 text-zinc-300 border border-zinc-700",
  outline: "border border-zinc-700 text-zinc-300 bg-transparent",
  success: "bg-emerald-950/60 text-emerald-400 border border-emerald-800/60",
  warning: "bg-amber-950/60 text-amber-400 border border-amber-800/60",
  danger: "bg-red-950/60 text-red-400 border border-red-800/60",
  info: "bg-sky-950/60 text-sky-400 border border-sky-800/60",
};

export const Badge = React.forwardRef<HTMLDivElement, BadgeProps>(
  ({ className, variant = "default", ...props }, ref) => {
    return (
      <div
        ref={ref}
        className={cn(
          "inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium transition-colors select-none",
          variantStyles[variant],
          className
        )}
        {...props}
      />
    );
  }
);
Badge.displayName = "Badge";
