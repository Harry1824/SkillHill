import React, { Suspense } from "react";
import { RegisterForm } from "./register-form";

export interface RegisterPageProps {
  searchParams?: Promise<{ [key: string]: string | string[] | undefined }>;
}

export default async function RegisterPage({ searchParams }: RegisterPageProps) {
  const resolvedParams = searchParams ? await searchParams : {};
  const rawFrom =
    (typeof resolvedParams.from === "string" ? resolvedParams.from : undefined) ||
    (typeof resolvedParams.redirect === "string" ? resolvedParams.redirect : undefined) ||
    (typeof resolvedParams.returnTo === "string" ? resolvedParams.returnTo : undefined);
  const rawError =
    typeof resolvedParams.error === "string" ? resolvedParams.error : undefined;

  return (
    <Suspense
      fallback={
        <div className="flex min-h-[300px] items-center justify-center">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-orange-500 border-t-transparent" />
        </div>
      }
    >
      <RegisterForm initialFrom={rawFrom} initialError={rawError} />
    </Suspense>
  );
}
