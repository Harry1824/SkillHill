import React, { Suspense } from "react";
import { ProfileView } from "@/components/profile/profile-view";

export default function ProfilePage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-5xl px-4 py-16 text-center">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-orange-500 border-t-transparent mx-auto" />
          <p className="mt-3 text-xs font-mono text-zinc-500">Loading profile...</p>
        </div>
      }
    >
      <ProfileView />
    </Suspense>
  );
}
