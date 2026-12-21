import type { Context, Next } from "hono";
import { auth, type AppRole } from "./auth.js";

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  role: AppRole;
}

export interface AppVariables {
  user: AuthUser;
}

/** Verifica si el rol del usuario autenticado pertenece a los roles permitidos. */
export function hasRequiredRole(
  userRole: string | undefined,
  allowedRoles: readonly AppRole[],
): boolean {
  if (!userRole) return false;
  return (allowedRoles as readonly string[]).includes(userRole);
}

/** Middleware RBAC que valida sesión real de better-auth y rol permitido. */
export function requireRole(...allowedRoles: AppRole[]) {
  return async (c: Context<{ Variables: AppVariables }>, next: Next) => {
    const sessionData = await auth.api.getSession({
      headers: c.req.raw.headers,
    });

    if (!sessionData?.user) {
      return c.json(
        { error: "No autenticado. Inicia sesión para continuar." },
        401,
      );
    }

    const role = (sessionData.user as { role?: string }).role;
    if (!hasRequiredRole(role, allowedRoles)) {
      return c.json(
        { error: "Acceso denegado: rol sin permisos para este recurso." },
        403,
      );
    }

    c.set("user", {
      id: sessionData.user.id,
      email: sessionData.user.email,
      name: sessionData.user.name,
      role: role as AppRole,
    });

    await next();
  };
}
