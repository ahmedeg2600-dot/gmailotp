import { authClient } from "@/lib/auth-client";
import { useCallback, useEffect, useState } from "react";

type UseAuthOptions = {
  redirectOnUnauthenticated?: boolean;
  redirectPath?: string;
};

type LocalUser = {
  id: string;
  role: string;
  name: string;
  email: string;
};

type BetterAuthUser = {
  id: string;
  role?: string;
  name: string;
  email: string;
};

export function useAuth(options?: UseAuthOptions) {
  const { redirectOnUnauthenticated = false, redirectPath } = options ?? {};
  const sessionQuery = authClient.useSession();
  const [signingOut, setSigningOut] = useState(false);
  const sessionUser = sessionQuery.data?.user as BetterAuthUser | undefined;
  const user: LocalUser | null = sessionUser ? {
    id: sessionUser.id,
    role: sessionUser.role ?? "user",
    name: sessionUser.name,
    email: sessionUser.email,
  } : null;

  const logout = useCallback(async () => {
    setSigningOut(true);
    try {
      const result = await authClient.signOut();
      if (result.error) throw new Error(result.error.message || "Sign-out failed");
      await sessionQuery.refetch();
    } finally {
      setSigningOut(false);
    }
  }, [sessionQuery]);

  useEffect(() => {
    if (!redirectOnUnauthenticated || sessionQuery.isPending || signingOut || user) return;
    if (typeof window === "undefined") return;
    const target = redirectPath ?? "/account";
    if (window.location.pathname !== target) window.location.assign(target);
  }, [redirectOnUnauthenticated, redirectPath, sessionQuery.isPending, signingOut, user]);

  return {
    user,
    loading: sessionQuery.isPending || signingOut,
    error: sessionQuery.error ?? null,
    isAuthenticated: Boolean(user),
    refresh: sessionQuery.refetch,
    logout,
  };
}
