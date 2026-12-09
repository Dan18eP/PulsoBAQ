import type { AppRole } from "../../lib/auth-client";

export function isAppRole(value: unknown): value is AppRole {
  return value === "gestor_riesgo" || value === "funcionario_campo";
}

export function extractUserRole(user: unknown): AppRole | null {
  if (!user || typeof user !== "object") return null;
  const candidate = (user as { role?: unknown }).role;
  return isAppRole(candidate) ? candidate : null;
}

export function getPostLoginRoute(role: AppRole | null): "/gestion" | "/campo" {
  if (role === "gestor_riesgo") return "/gestion";
  return "/campo";
}

export function canAccessRoute(
  role: AppRole | null,
  allowedRoles: readonly AppRole[],
): boolean {
  if (!role) return false;
  return allowedRoles.includes(role);
}
