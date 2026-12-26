import * as React from "react";
import { cn } from "./utils";
import { Card, CardContent } from "./card";

export interface StatCardProps extends React.HTMLAttributes<HTMLDivElement> {
  label: string;
  value: React.ReactNode;
  hint?: React.ReactNode;
  icon?: React.ReactNode;
}

export const StatCard = React.forwardRef<HTMLDivElement, StatCardProps>(
  ({ className, label, value, hint, icon, ...props }, ref) => {
    return (
      <Card ref={ref} className={cn("overflow-hidden", className)} {...props}>
        <CardContent className="p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
              {label}
            </span>
            {icon && <div className="text-zinc-400">{icon}</div>}
          </div>
          <div className="mt-2 text-2xl font-bold tracking-tight text-zinc-100 tabular-nums">
            {value}
          </div>
          {hint && (
            <div className="mt-1 text-xs text-zinc-400">{hint}</div>
          )}
        </CardContent>
      </Card>
    );
  }
);
StatCard.displayName = "StatCard";
