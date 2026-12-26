"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useAuth } from "@/lib/auth-context";
import { apiClient } from "@/lib/api-client";
import { Card, CardHeader, CardTitle, CardDescription, CardContent, Button, Badge } from "@skillhill/ui";
import { Wallet, ShieldAlert, AlertCircle, ArrowLeft } from "lucide-react";

export default function WalletPage() {
  const { user } = useAuth();
  const [balanceData, setBalanceData] = useState<{
    balancePaise: number;
    paymentsEnabled: boolean;
    statusNotice: string;
  } | null>(null);

  useEffect(() => {
    if (user) {
      apiClient<{ balancePaise: number; paymentsEnabled: boolean; statusNotice: string }>("/api/wallet/balance")
        .then((res) => setBalanceData(res.data))
        .catch(() => null);
    }
  }, [user]);

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6">
      <div className="mb-6 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-white">Player Wallet</h1>
          <p className="text-xs text-zinc-400 mt-1">
            Manage your contest balance, entry credits, and prize settlements.
          </p>
        </div>
        <Link href="/dashboard">
          <Button variant="ghost" size="sm" className="gap-1.5 text-xs text-zinc-400 hover:text-white">
            <ArrowLeft className="h-4 w-4" />
            <span>Dashboard</span>
          </Button>
        </Link>
      </div>

      {/* Financial Safety Alert (PAYMENT_ENABLED=false) */}
      <div className="mb-6 rounded-lg border border-amber-600/40 bg-amber-950/30 p-4 text-xs text-amber-200">
        <div className="flex items-center gap-2 font-semibold text-amber-300">
          <ShieldAlert className="h-4 w-4" />
          <span>Payment Gateway Notice (PAYMENT_ENABLED=false)</span>
        </div>
        <p className="mt-1 leading-relaxed text-amber-200/80">
          Real-money deposits, entry fees, and payouts are currently held on this deployment. All practice problems and competitive tournaments are 100% free to enter.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
        <Card className="border-zinc-800 bg-zinc-900/60">
          <CardHeader>
            <CardTitle className="text-sm font-medium text-zinc-400">Available Balance</CardTitle>
            <div className="mt-2 flex items-baseline gap-2">
              <span className="text-3xl font-extrabold text-white">₹0.00</span>
              <Badge variant="warning" className="text-[10px]">Held</Badge>
            </div>
          </CardHeader>
          <CardContent className="space-y-3">
            <Button variant="secondary" size="sm" className="w-full text-xs opacity-60 cursor-not-allowed" disabled>
              Add Cash (Disabled)
            </Button>
            <Button variant="outline" size="sm" className="w-full text-xs opacity-60 cursor-not-allowed" disabled>
              Withdraw to UPI (Disabled)
            </Button>
          </CardContent>
        </Card>

        <Card className="border-zinc-800 bg-zinc-900/60">
          <CardHeader>
            <CardTitle className="text-sm font-medium text-zinc-400">Transaction History</CardTitle>
            <CardDescription className="text-xs text-zinc-500">
              Double-entry ledger records for contests & rewards
            </CardDescription>
          </CardHeader>
          <CardContent>
            <p className="text-xs text-zinc-500 py-6 text-center">
              No transactions recorded. All current competitions are free to enter.
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
