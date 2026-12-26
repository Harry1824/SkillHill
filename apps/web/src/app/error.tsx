"use client";

import * as React from "react";
import { Button, ErrorBanner } from "@skillhill/ui";
import { RotateCcw } from "lucide-react";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  React.useEffect(() => {
    // eslint-disable-next-line no-console
    console.error("Client Error Boundary caught error:", error);
  }, [error]);

  return (
    <div className="flex min-h-[70vh] flex-col items-center justify-center px-4">
      <div className="w-full max-w-md">
        <ErrorBanner
          title="Something went wrong"
          message={error.message || "An unexpected rendering error occurred in the arena."}
          onRetry={reset}
        />
        <div className="mt-4 flex justify-center">
          <Button onClick={reset} variant="outline" size="sm" className="gap-2">
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Try Again</span>
          </Button>
        </div>
      </div>
    </div>
  );
}
