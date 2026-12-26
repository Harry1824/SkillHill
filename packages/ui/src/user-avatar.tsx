"use client";

import React, { useState } from "react";
import { cn } from "./utils";

export interface UserAvatarProps extends React.HTMLAttributes<HTMLDivElement> {
  src?: string | null;
  alt?: string;
  name?: string;
  size?: "xs" | "sm" | "md" | "lg" | "xl";
}

const sizeClasses = {
  xs: "h-5 w-5 text-[10px]",
  sm: "h-7 w-7 text-xs",
  md: "h-9 w-9 text-xs",
  lg: "h-12 w-12 text-sm",
  xl: "h-20 w-20 text-xl font-bold",
};

export function getInitials(name?: string): string {
  if (!name) return "P";
  const trimmed = name.trim();
  if (!trimmed) return "P";
  const parts = trimmed.split(/[\s_]+/).filter(Boolean);
  if (parts.length >= 2) {
    return (parts[0][0] + parts[1][0]).toUpperCase();
  }
  return trimmed.slice(0, 2).toUpperCase();
}

export function UserAvatar({
  src,
  alt = "User avatar",
  name,
  size = "md",
  className,
  ...props
}: UserAvatarProps) {
  const [hasError, setHasError] = useState(false);
  const initials = getInitials(name);

  // Reset error state if src changes
  React.useEffect(() => {
    setHasError(false);
  }, [src]);

  const showImage = Boolean(src && src.trim() !== "" && !hasError);

  return (
    <div
      className={cn(
        "relative inline-flex shrink-0 select-none items-center justify-center overflow-hidden rounded-full font-bold",
        "border border-orange-500/30 bg-orange-500/10 text-orange-400 shadow-sm",
        sizeClasses[size],
        className
      )}
      {...props}
    >
      {showImage ? (
        <img
          src={src!}
          alt={alt}
          referrerPolicy="no-referrer"
          onError={() => setHasError(true)}
          className="h-full w-full object-cover object-center rounded-full"
        />
      ) : (
        <span aria-hidden="true" className="tracking-tight">
          {initials}
        </span>
      )}
    </div>
  );
}
