import * as React from "react";
import { Trophy } from "lucide-react";
import { cn } from "./utils";

export interface BrandLogoProps extends React.HTMLAttributes<HTMLDivElement> {
  size?: "sm" | "md" | "lg";
  isAdmin?: boolean;
}

export const BrandLogo = React.forwardRef<HTMLDivElement, BrandLogoProps>(
  ({ className, size = "md", isAdmin = false, ...props }, ref) => {
    const isSm = size === "sm";
    const isLg = size === "lg";

    return (
      <div
        ref={ref}
        className={cn("inline-flex items-center gap-2 select-none", className)}
        {...props}
      >
        <div
          className={cn(
            "flex items-center justify-center rounded-lg transition-transform",
            isAdmin ? "text-indigo-400" : "text-orange-500",
            isSm ? "h-7 w-7" : isLg ? "h-10 w-10" : "h-8 w-8"
          )}
        >
          <Trophy
            className={cn(
              "fill-current",
              isSm ? "h-5 w-5" : isLg ? "h-7 w-7" : "h-6 w-6"
            )}
            aria-hidden="true"
          />
        </div>
        <span
          className={cn(
            "font-extrabold tracking-tight text-zinc-100",
            isSm ? "text-base" : isLg ? "text-2xl" : "text-lg"
          )}
        >
          SkillHill
          {isAdmin && (
            <span className="ml-1 text-xs font-semibold text-indigo-400">
              Admin
            </span>
          )}
        </span>
      </div>
    );
  }
);
BrandLogo.displayName = "BrandLogo";
