"use client";

import * as React from "react";
import { Eye, EyeOff } from "lucide-react";
import { cn } from "./utils";
import { InputProps } from "./input";

export interface PasswordInputProps extends Omit<InputProps, "type"> {
  wrapperClassName?: string;
}

export const PasswordInput = React.forwardRef<HTMLInputElement, PasswordInputProps>(
  ({ className, wrapperClassName, error, disabled, ...props }, ref) => {
    const [showPassword, setShowPassword] = React.useState(false);
    const inputRef = React.useRef<HTMLInputElement | null>(null);

    const toggleVisibility = (e: React.MouseEvent<HTMLButtonElement>) => {
      e.preventDefault();
      setShowPassword((prev) => !prev);
    };

    // Merge external ref and internal ref
    const handleRef = (node: HTMLInputElement | null) => {
      inputRef.current = node;
      if (typeof ref === "function") {
        ref(node);
      } else if (ref) {
        (ref as React.MutableRefObject<HTMLInputElement | null>).current = node;
      }
    };

    return (
      <div className={cn("relative flex w-full items-center", wrapperClassName)}>
        <input
          type={showPassword ? "text" : "password"}
          ref={handleRef}
          disabled={disabled}
          className={cn(
            "flex h-10 w-full rounded-lg border px-3 py-2 text-sm transition-colors",
            "bg-zinc-900 text-zinc-100 placeholder:text-zinc-500 border-zinc-800",
            "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500 focus-visible:border-orange-500 focus-visible:ring-offset-2 focus-visible:ring-offset-zinc-950",
            error
              ? "border-red-500 focus-visible:ring-red-500"
              : "focus-visible:ring-orange-500",
            "disabled:cursor-not-allowed disabled:opacity-50",
            "pr-10",
            className
          )}
          aria-invalid={error ? "true" : undefined}
          {...props}
        />
        <button
          type="button"
          onClick={toggleVisibility}
          disabled={disabled}
          tabIndex={0}
          aria-label={showPassword ? "Hide password" : "Show password"}
          title={showPassword ? "Hide password" : "Show password"}
          className={cn(
            "absolute right-2.5 top-1/2 -translate-y-1/2 flex items-center justify-center p-1 rounded-md transition-colors",
            "text-zinc-400 hover:text-zinc-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500",
            "disabled:cursor-not-allowed disabled:opacity-40"
          )}
        >
          {showPassword ? (
            <EyeOff className="h-4 w-4" aria-hidden="true" />
          ) : (
            <Eye className="h-4 w-4" aria-hidden="true" />
          )}
        </button>
      </div>
    );
  }
);

PasswordInput.displayName = "PasswordInput";
