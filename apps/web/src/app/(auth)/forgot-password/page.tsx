"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
  Button,
  Input,
} from "@skillhill/ui";
import { AlertCircle, CheckCircle2, ArrowRight, ArrowLeft, Mail } from "lucide-react";
import { apiClient, ApiClientError } from "@/lib/api-client";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isSubmitted, setIsSubmitted] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setIsSubmitting(true);

    try {
      await apiClient("/api/auth/forgot-password", {
        method: "POST",
        body: JSON.stringify({ email: email.trim() }),
      });
      setIsSubmitted(true);
    } catch (err: unknown) {
      if (err instanceof ApiClientError) {
        setErrorMsg(err.message);
      } else if (err instanceof Error) {
        setErrorMsg(err.message);
      } else {
        setErrorMsg("Failed to request password reset. Please try again.");
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Card className="w-full max-w-md border-zinc-800 bg-zinc-900/60 backdrop-blur-xl shadow-2xl">
      <CardHeader className="space-y-1 text-center">
        <div className="mx-auto mb-2 flex h-12 w-12 items-center justify-center rounded-full bg-orange-500/10 text-orange-500 border border-orange-500/20">
          <Mail className="h-6 w-6" />
        </div>
        <CardTitle className="text-2xl font-bold tracking-tight text-white">
          Reset your password
        </CardTitle>
        <CardDescription className="text-xs text-zinc-400">
          Enter your account email address and we'll send you instructions to reset your password.
        </CardDescription>
      </CardHeader>

      <CardContent>
        {errorMsg && (
          <div className="mb-4 flex items-center gap-2 rounded-md border border-red-500/40 bg-red-950/40 p-3 text-xs text-red-300">
            <AlertCircle className="h-4 w-4 shrink-0 text-red-400" />
            <span>{errorMsg}</span>
          </div>
        )}

        {isSubmitted ? (
          <div className="space-y-4 text-center">
            <div className="flex items-center gap-2 rounded-md border border-emerald-500/30 bg-emerald-950/40 p-4 text-xs text-emerald-300 text-left">
              <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-400" />
              <span>
                If an account with that email exists, we have sent instructions to reset your password.
                Please check your inbox and spam folder.
              </span>
            </div>
            <p className="text-xs text-zinc-400">
              The reset link will remain valid for <strong>15 minutes</strong>.
            </p>
            <div className="pt-2">
              <Link href="/login">
                <Button variant="outline" className="w-full gap-2 border-zinc-800 hover:bg-zinc-800 text-zinc-200">
                  <ArrowLeft className="h-4 w-4" />
                  Return to Sign In
                </Button>
              </Link>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1">
                Email Address
              </label>
              <Input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="player@skillhill.com"
                className="bg-zinc-950 border-zinc-800 focus:border-orange-500 text-white"
              />
            </div>

            <Button
              type="submit"
              variant="primary"
              className="w-full font-semibold gap-1.5 mt-2"
              disabled={isSubmitting}
            >
              {isSubmitting ? "Sending Reset Link..." : "Send Reset Instructions"}
              {!isSubmitting && <ArrowRight className="h-4 w-4" />}
            </Button>

            <div className="pt-2 text-center">
              <Link
                href="/login"
                className="inline-flex items-center gap-1.5 text-xs text-zinc-400 hover:text-orange-400 transition-colors"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Back to Sign In
              </Link>
            </div>
          </form>
        )}
      </CardContent>
    </Card>
  );
}
