import * as React from "react";
import { cn } from "./utils";

export interface MarqueeProps extends React.HTMLAttributes<HTMLDivElement> {
  pauseOnHover?: boolean;
  reverse?: boolean;
  speedSeconds?: number;
}

export function Marquee({
  className,
  reverse = false,
  pauseOnHover = true,
  speedSeconds = 35,
  children,
  ...props
}: MarqueeProps) {
  return (
    <div
      className={cn(
        "group flex overflow-hidden p-2 select-none [mask-image:linear-gradient(to_right,transparent,white_10%,white_90%,transparent)]",
        className
      )}
      {...props}
    >
      <div
        className={cn(
          "flex shrink-0 gap-4 justify-around min-w-full animate-marquee",
          reverse && "direction-reverse",
          pauseOnHover && "group-hover:[animation-play-state:paused]"
        )}
        style={{ animationDuration: `${speedSeconds}s` }}
      >
        {children}
      </div>
      <div
        aria-hidden="true"
        className={cn(
          "flex shrink-0 gap-4 justify-around min-w-full animate-marquee",
          reverse && "direction-reverse",
          pauseOnHover && "group-hover:[animation-play-state:paused]"
        )}
        style={{ animationDuration: `${speedSeconds}s` }}
      >
        {children}
      </div>
    </div>
  );
}
