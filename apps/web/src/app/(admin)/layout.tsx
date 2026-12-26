"use client";

import React from "react";
import { usePathname } from "next/navigation";
import { AdminAuthProvider } from "@/lib/admin-auth-context";
import { AdminDashboardShell } from "@/components/admin/admin-dashboard-shell";

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const isLoginPage = pathname === "/admin/login";

  return (
    <AdminAuthProvider>
      {isLoginPage ? children : <AdminDashboardShell>{children}</AdminDashboardShell>}
    </AdminAuthProvider>
  );
}

