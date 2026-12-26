"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useAuth } from "@/lib/auth-context";
import { apiClient, getApiBaseUrl } from "@/lib/api-client";
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
  Button,
  Input,
  PasswordInput,
} from "@skillhill/ui";
import { AlertCircle, ArrowRight } from "lucide-react";
import { getSafePlayerRedirect } from "@/lib/redirect-utils";
import { warmupApi, waitForApiReady } from "@/lib/api-readiness";

export interface RegisterFormProps {
  initialFrom?: string | null;
  initialError?: string | null;
}

export function RegisterForm({ initialFrom, initialError }: RegisterFormProps) {
  const router = useRouter();
  const searchParams = useSearchParams();

  // Prefer server-provided initialFrom for deterministic hydration, with searchParams as dynamic client fallback
  const clientRawFrom =
    searchParams?.get("from") ||
    searchParams?.get("redirect") ||
    searchParams?.get("returnTo");
  const rawFrom = initialFrom !== undefined ? initialFrom : clientRawFrom;
  const safeFrom = getSafePlayerRedirect(rawFrom);
  const fromParam = safeFrom || "/dashboard";

  const { login } = useAuth();
  const [formData, setFormData] = useState({
    firstName: "",
    lastName: "",
    username: "",
    email: "",
    password: "",
  });
  const urlError =
    (initialError !== undefined ? initialError : searchParams?.get("error")) || null;
  const [errorMsg, setErrorMsg] = useState<string | null>(urlError);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [wakingProvider, setWakingProvider] = useState<"google" | "github" | null>(null);
  const [readinessMessage, setReadinessMessage] = useState<string | null>(null);

  // Background non-blocking warm-up: triggers Render spin-up on page load
  useEffect(() => {
    warmupApi();
  }, []);

  useEffect(() => {
    if (urlError) {
      setErrorMsg(urlError);
    }
  }, [urlError]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setFormData((prev) => ({ ...prev, [e.target.name]: e.target.value }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (wakingProvider || isSubmitting) return;

    setErrorMsg(null);
    setIsSubmitting(true);

    try {
      await apiClient("/api/auth/register", {
        method: "POST",
        body: JSON.stringify(formData),
      });

      // Automatically log user in
      await login({
        login: formData.email,
        password: formData.password,
      });

      router.push(fromParam);
    } catch (err: any) {
      if (err.code === "NETWORK_ERROR" || err.message?.includes("Unable to connect")) {
        setErrorMsg("Unable to reach the server. The server may still be waking up — please wait a moment and try again.");
      } else {
        setErrorMsg(err.message || "Registration failed. An account with this email may already exist.");
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const apiBase = getApiBaseUrl();
  const oauthQuery = safeFrom ? `?from=${encodeURIComponent(safeFrom)}` : "";

  const handleOAuthClick = async (e: React.MouseEvent, provider: "google" | "github") => {
    e.preventDefault();
    if (wakingProvider || isSubmitting) {
      return; // Prevent duplicate clicks and race conditions
    }

    setErrorMsg(null);
    setWakingProvider(provider);
    setReadinessMessage("Waking up Skill Hill's server… This can take up to a minute on the free hosting plan.");

    try {
      const isReady = await waitForApiReady({
        onStatusUpdate: (update) => {
          if (update.phase === "ready") {
            setReadinessMessage(`Server is ready! Redirecting to ${provider === "google" ? "Google" : "GitHub"}…`);
          } else {
            setReadinessMessage(update.message);
          }
        },
      });

      if (isReady) {
        const targetUrl = `${apiBase}/api/auth/oauth/${provider}${oauthQuery}`;
        window.location.assign(targetUrl);
      } else {
        setWakingProvider(null);
        setReadinessMessage(null);
        setErrorMsg("Skill Hill's server took too long to wake up. Please click again to retry.");
      }
    } catch {
      setWakingProvider(null);
      setReadinessMessage(null);
      setErrorMsg("Unable to connect to Skill Hill's server. Please check your network and try again.");
    }
  };

  return (
    <Card className="border-zinc-800 bg-zinc-900/80 shadow-2xl backdrop-blur-md">
      <CardHeader>
        <CardTitle className="text-xl font-bold tracking-tight text-white">Create SkillHill Account</CardTitle>
        <CardDescription className="text-zinc-400">
          Join the competitive programming arena and test your skills.
        </CardDescription>
      </CardHeader>

      <CardContent>
        {errorMsg && (
          <div className="mb-4 flex items-center gap-2 rounded-md border border-red-500/40 bg-red-950/40 p-3 text-xs text-red-300">
            <AlertCircle className="h-4 w-4 shrink-0 text-red-400" />
            <span>{errorMsg}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1">
                First Name
              </label>
              <Input
                type="text"
                name="firstName"
                required
                value={formData.firstName}
                onChange={handleChange}
                placeholder="Rohan"
                className="bg-zinc-950 border-zinc-800 focus:border-orange-500 text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1">
                Last Name
              </label>
              <Input
                type="text"
                name="lastName"
                value={formData.lastName}
                onChange={handleChange}
                placeholder="Sharma"
                className="bg-zinc-950 border-zinc-800 focus:border-orange-500 text-white"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-zinc-300 mb-1">
              Username
            </label>
            <Input
              type="text"
              name="username"
              required
              value={formData.username}
              onChange={handleChange}
              placeholder="rohan_codes"
              className="bg-zinc-950 border-zinc-800 focus:border-orange-500 text-white"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-zinc-300 mb-1">
              Email Address
            </label>
            <Input
              type="email"
              name="email"
              required
              value={formData.email}
              onChange={handleChange}
              placeholder="rohan@example.com"
              className="bg-zinc-950 border-zinc-800 focus:border-orange-500 text-white"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-zinc-300 mb-1">
              Password (min. 8 characters)
            </label>
            <PasswordInput
              name="password"
              required
              minLength={8}
              value={formData.password}
              onChange={handleChange}
              placeholder="••••••••••••"
              className="bg-zinc-950 border-zinc-800 focus:border-orange-500 text-white"
            />
          </div>

          <Button
            type="submit"
            variant="primary"
            className="w-full font-semibold gap-1.5 mt-2"
            disabled={isSubmitting}
          >
            {isSubmitting ? "Creating Account..." : "Create Account"}
            {!isSubmitting && <ArrowRight className="h-4 w-4" />}
          </Button>
        </form>

        <div className="my-5 flex items-center gap-3">
          <div className="h-px flex-1 bg-zinc-800" />
          <span className="text-[10px] uppercase font-mono text-zinc-500">Or continue with</span>
          <div className="h-px flex-1 bg-zinc-800" />
        </div>

        {readinessMessage && (
          <div className="mb-4 flex items-center gap-2.5 rounded-md border border-amber-500/40 bg-amber-950/30 p-3 text-xs text-amber-200 animate-pulse">
            <div className="h-4 w-4 shrink-0 animate-spin rounded-full border-2 border-amber-400 border-t-transparent" />
            <span>{readinessMessage}</span>
          </div>
        )}

        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={(e) => handleOAuthClick(e, "google")}
            disabled={wakingProvider !== null || isSubmitting}
            className="flex items-center justify-center gap-2 rounded-lg border border-zinc-800 bg-zinc-950/60 p-2.5 text-xs font-medium text-zinc-300 hover:border-zinc-700 hover:bg-zinc-900 transition-colors disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
          >
            {wakingProvider === "google" && (
              <div className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-orange-500 border-t-transparent" />
            )}
            Google
          </button>
          <button
            type="button"
            onClick={(e) => handleOAuthClick(e, "github")}
            disabled={wakingProvider !== null || isSubmitting}
            className="flex items-center justify-center gap-2 rounded-lg border border-zinc-800 bg-zinc-950/60 p-2.5 text-xs font-medium text-zinc-300 hover:border-zinc-700 hover:bg-zinc-900 transition-colors disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
          >
            {wakingProvider === "github" && (
              <div className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-orange-500 border-t-transparent" />
            )}
            GitHub
          </button>
        </div>

        <div className="mt-6 flex items-center justify-between text-xs text-zinc-400">
          <span>Already registered?</span>
          <Link href="/login" className="font-semibold text-orange-400 hover:text-orange-300 underline underline-offset-4">
            Sign in
          </Link>
        </div>
      </CardContent>
    </Card>
  );
}
