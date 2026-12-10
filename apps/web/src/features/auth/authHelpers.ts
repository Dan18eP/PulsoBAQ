import type { AppRole } from "../../lib/auth-client";

export function isAppRole(value: unknown): value is AppRole {
  return (
    value === "gestor_riesgo" ||
    value === "funcionario_campo" ||
    value === "colaborador_vigia" ||
    value === "familia"
  );
}

export function extractUserRole(user: unknown): AppRole | null {
  if (!user || typeof user !== "object") return null;
  const candidate = (user as { role?: unknown }).role;
  return isAppRole(candidate) ? candidate : null;
}

export function getPostLoginRoute(role: AppRole | null): "/gestion" | "/campo" | "/vigia" | "/familia" | "/consulta" {
  if (role === "gestor_riesgo") return "/gestion";
  if (role === "familia") return "/familia";
  if (role === "funcionario_campo") return "/campo";
  if (role === "colaborador_vigia") return "/vigia";
  return "/consulta";
}

export function canAccessRoute(
  role: AppRole | null,
  allowedRoles: readonly AppRole[],
): boolean {
  if (!role) return false;
  return allowedRoles.includes(role);
}
