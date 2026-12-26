import Link from "next/link";
import { BrandLogo } from "@skillhill/ui";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-zinc-950 px-4 py-12 text-zinc-100">
      <div className="mb-8 flex flex-col items-center">
        <Link href="/" className="focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500 rounded-lg p-1">
          <BrandLogo size="lg" />
        </Link>
        <p className="mt-2 text-xs font-mono text-zinc-500 tracking-wider uppercase">
          Skill-Based Competitive Arena
        </p>
      </div>
      <div className="w-full max-w-md">{children}</div>
    </div>
  );
}
