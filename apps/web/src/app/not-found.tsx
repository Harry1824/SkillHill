import Link from "next/link";
import { Button, EmptyState } from "@skillhill/ui";
import { FileQuestion, Home } from "lucide-react";

export default function NotFound() {
  return (
    <main className="flex min-h-[70vh] items-center justify-center px-4">
      <EmptyState
        icon={<FileQuestion className="h-6 w-6 text-zinc-400" />}
        title="Page not found"
        description="The arena page or resource you requested does not exist or has been moved."
        action={
          <Link href="/">
            <Button variant="outline" size="sm" className="gap-2">
              <Home className="h-4 w-4" />
              <span>Return Home</span>
            </Button>
          </Link>
        }
      />
    </main>
  );
}
