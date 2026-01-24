import { useAuth } from "@/hooks/useAuth";
import type { ReactNode } from "react";

type ProtectedRouteProps = {
  children: ReactNode;
  fallback: ReactNode;
};

export function ProtectedRoute({ children, fallback }: ProtectedRouteProps) {
  const { user, loading } = useAuth();

  if (loading) return null; // Or a spinner
  if (!user) return <>{fallback}</>;

  return <>{children}</>;
}
