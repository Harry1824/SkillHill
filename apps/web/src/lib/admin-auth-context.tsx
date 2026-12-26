"use client";

import React, { createContext, useContext, useEffect, useState, useCallback } from "react";
import type { UserProfileDto, LoginRequest } from "@skillhill/contracts";
import { apiClient } from "./api-client";

interface AdminAuthContextType {
  admin: UserProfileDto | null;
  isLoading: boolean;
  login: (credentials: LoginRequest) => Promise<void>;
  logout: () => Promise<void>;
  refreshAdmin: () => Promise<void>;
}

const AdminAuthContext = createContext<AdminAuthContextType | undefined>(undefined);

export function AdminAuthProvider({ children }: { children: React.ReactNode }) {
  const [admin, setAdmin] = useState<UserProfileDto | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const refreshAdmin = useCallback(async () => {
    try {
      const res = await apiClient<{ user: UserProfileDto }>("/api/admin/auth/me");
      const user = res.data?.user || (res as any).user;
      if (user && user.role === "admin") {
        setAdmin(user);
      } else {
        setAdmin(null);
      }
    } catch {
      setAdmin(null);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshAdmin();
  }, [refreshAdmin]);

  const login = async (credentials: LoginRequest) => {
    setIsLoading(true);
    try {
      const res = await apiClient<{ user: UserProfileDto }>("/api/admin/auth/login", {
        method: "POST",
        body: JSON.stringify(credentials),
      });
      const user = res.data?.user || (res as any).user;
      if (!user || user.role !== "admin") {
        throw new Error("Access denied: Account does not have staff administrator privileges.");
      }
      setAdmin(user);
    } finally {
      setIsLoading(false);
    }
  };

  const logout = async () => {
    try {
      await apiClient("/api/admin/auth/logout", { method: "POST" });
    } catch {
      // ignore
    } finally {
      setAdmin(null);
    }
  };

  return (
    <AdminAuthContext.Provider value={{ admin, isLoading, login, logout, refreshAdmin }}>
      {children}
    </AdminAuthContext.Provider>
  );
}

export function useAdminAuth() {
  const context = useContext(AdminAuthContext);
  if (!context) {
    throw new Error("useAdminAuth must be used within an AdminAuthProvider");
  }
  return context;
}
