"use client";

import React, { useState, Suspense } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useAdminAuth } from "@/lib/admin-auth-context";
import { Card, CardHeader, CardDescription, CardContent, Button, Input, PasswordInput, BrandLogo, Badge } from "@skillhill/ui";
import { AlertCircle, ArrowRight, Lock, ArrowLeft } from "lucide-react";
import { ThemeToggle } from "@/components/site/theme-toggle";

function getSafeAdminRedirect(target: string | null): string {
  if (!target) return "/admin";
  // Prevent protocol-relative or external open redirects
  if (!target.startsWith("/") || target.startsWith("//") || target.startsWith("/\\")) {
    return "/admin";
  }
  // Target must be an internal admin route (excluding the login page itself to prevent redirect loops)
  if (!target.startsWith("/admin") || target === "/admin/login") {
    return "/admin";
  }
  return target;
}

function AdminLoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const rawFrom = searchParams.get("from") || searchParams.get("returnTo") || searchParams.get("redirect");
  const targetPath = getSafeAdminRedirect(rawFrom);
  const urlError = searchParams.get("error");

  const { admin, isLoading: isAuthLoading, login } = useAdminAuth();

  const [loginIdentifier, setLoginIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [errorMsg, setErrorMsg] = useState<string | null>(urlError);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // If already authenticated as an administrator, immediately route to the intended admin dashboard
  React.useEffect(() => {
    if (!isAuthLoading && admin && admin.role === "admin") {
      router.replace(targetPath);
    }
  }, [isAuthLoading, admin, router, targetPath]);

  React.useEffect(() => {
    if (urlError) {
      setErrorMsg(urlError);
    }
  }, [urlError]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setIsSubmitting(true);

    try {
      await login({
        login: loginIdentifier,
        password,
      });
      router.refresh();
      router.replace(targetPath);
    } catch (err: any) {
      setErrorMsg(
        err.message || "Failed to authenticate administrator. Please check your credentials."
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Card className="border-zinc-800 bg-zinc-900/90 shadow-2xl backdrop-blur-md">
      <CardHeader className="pb-3 border-b border-zinc-800/80">
        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-red-400">
          <Lock className="h-4 w-4 text-red-400" />
          <span>Restricted Security Boundary</span>
        </div>
        <CardDescription className="text-xs text-zinc-400 mt-1">
          All administrative access attempts and actions are cryptographically signed and audited.
        </CardDescription>
      </CardHeader>

      <CardContent className="pt-5">
        {errorMsg && (
          <div className="mb-4 flex items-center gap-2 rounded-md border border-red-500/40 bg-red-950/40 p-3 text-xs text-red-300">
            <AlertCircle className="h-4 w-4 shrink-0 text-red-400" />
            <span>{errorMsg}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-zinc-300 mb-1">
              Staff Email or Username
            </label>
            <Input
              type="text"
              required
              value={loginIdentifier}
              onChange={(e) => setLoginIdentifier(e.target.value)}
              placeholder="admin@skillhill.com or admin_master"
              className="bg-zinc-950 border-zinc-800 focus:border-red-500 text-white text-xs"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-zinc-300 mb-1">
              Master Password
            </label>
            <PasswordInput
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••••••"
              className="bg-zinc-950 border-zinc-800 focus:border-red-500 text-white text-xs"
            />
          </div>

          <Button
            type="submit"
            variant="primary"
            className="w-full font-semibold gap-1.5 mt-2 bg-red-600 hover:bg-red-500 text-white"
            disabled={isSubmitting}
          >
            {isSubmitting ? "Authenticating Staff..." : "Sign In to Staff Console"}
            {!isSubmitting && <ArrowRight className="h-4 w-4" />}
          </Button>
        </form>

        <div className="mt-6 border-t border-zinc-800/80 pt-4 flex items-center justify-between text-xs text-zinc-500">
          <span className="text-[11px]">Looking for the player portal?</span>
          <Link href="/login" className="flex items-center gap-1 font-semibold text-zinc-400 hover:text-white">
            <ArrowLeft className="h-3 w-3" />
            <span>Player Login</span>
          </Link>
        </div>
      </CardContent>
    </Card>
  );
}

export default function AdminLoginPage() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-zinc-950 px-4 py-12 text-zinc-100">
      <div className="w-full max-w-md">
        {/* Navigation & Theme Bar */}
        <div className="mb-4 flex items-center justify-between">
          <Link href="/" className="text-xs text-zinc-500 hover:text-zinc-300 flex items-center gap-1 transition-colors">
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to SkillHill</span>
          </Link>
          <ThemeToggle />
        </div>

        {/* Brand Header */}
        <div className="mb-6 flex flex-col items-center text-center">
          <div className="mb-3 flex items-center gap-2">
            <BrandLogo isAdmin size="lg" />
            <Badge variant="danger" className="text-[10px] uppercase font-bold tracking-wider">
              Staff Portal
            </Badge>
          </div>
          <h1 className="text-xl font-bold tracking-tight text-white">Administrator Access</h1>
          <p className="mt-1 text-xs text-zinc-400">
            Sign in with authorized staff credentials to manage contests, problems, and platform moderation.
          </p>
        </div>

        <Suspense
          fallback={
            <div className="flex justify-center p-8">
              <div className="h-6 w-6 animate-spin rounded-full border-2 border-red-500 border-t-transparent" />
            </div>
          }
        >
          <AdminLoginForm />
        </Suspense>
      </div>
    </div>
  );
}

