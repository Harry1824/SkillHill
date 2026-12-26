import * as React from "react";
import { cn } from "./utils";

export interface ErrorBannerProps extends React.HTMLAttributes<HTMLDivElement> {
  title?: string;
  message: string;
  onRetry?: () => void;
  variant?: "danger" | "warning";
}

export const ErrorBanner = React.forwardRef<HTMLDivElement, ErrorBannerProps>(
  (
    {
      className,
      title = "An error occurred",
      message,
      onRetry,
      variant = "danger",
      ...props
    },
    ref
  ) => {
    const isDanger = variant === "danger";

    return (
      <div
        ref={ref}
        role="alert"
        className={cn(
          "flex items-start justify-between rounded-lg border p-4 text-sm transition-colors",
          isDanger
            ? "border-red-800/60 bg-red-950/40 text-red-300"
            : "border-amber-800/60 bg-amber-950/40 text-amber-300",
          className
        )}
        {...props}
      >
        <div className="flex flex-col gap-0.5">
          {title && <span className="font-semibold text-zinc-100">{title}</span>}
          <span className="text-xs leading-relaxed">{message}</span>
        </div>
        {onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className="ml-4 shrink-0 rounded px-2.5 py-1 text-xs font-medium underline underline-offset-2 hover:opacity-80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2"
          >
            Retry
          </button>
        )}
      </div>
    );
  }
);
ErrorBanner.displayName = "ErrorBanner";
