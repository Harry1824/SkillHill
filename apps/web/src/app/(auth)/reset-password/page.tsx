import React, { Suspense } from "react";
import { ResetPasswordForm } from "./reset-password-form";

export interface ResetPasswordPageProps {
  searchParams?: Promise<{ [key: string]: string | string[] | undefined }>;
}

export default async function ResetPasswordPage({ searchParams }: ResetPasswordPageProps) {
  const resolvedParams = searchParams ? await searchParams : {};
  const token = typeof resolvedParams.token === "string" ? resolvedParams.token : undefined;

  return (
    <Suspense
      fallback={
        <div className="flex min-h-[300px] items-center justify-center">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-orange-500 border-t-transparent" />
        </div>
      }
    >
      <ResetPasswordForm initialToken={token} />
    </Suspense>
  );
}
