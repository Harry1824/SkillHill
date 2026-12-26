import * as React from "react";

const WINNERS = [
  { initials: "RS", name: "Riya Sharma" },
  { initials: "AP", name: "Arjun Patel" },
  { initials: "MI", name: "Meera Iyer" },
  { initials: "DN", name: "Devika Nair" },
  { initials: "KS", name: "Kabir Singh" },
];

export function SocialProof() {
  return (
    <section className="py-12 border-t border-zinc-900 bg-zinc-950/60 text-center">
      <div className="mx-auto max-w-xl px-4">
        {/* Overlapping Initials Avatars */}
        <div className="flex justify-center -space-x-2 overflow-hidden mb-3">
          {WINNERS.map((winner) => (
            <div
              key={winner.initials}
              title={winner.name}
              className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-orange-600 text-[11px] font-bold text-white ring-2 ring-zinc-950 select-none shadow-sm"
            >
              {winner.initials}
            </div>
          ))}
        </div>

        {/* Copy Text */}
        <p className="text-xs font-medium text-zinc-300">
          <span className="font-bold text-orange-400">5+ recent winners</span>{" "}
          already paid out. Could be you next.
        </p>
      </div>
    </section>
  );
}
