import type { ReactNode } from "react";
import { useSession, type AppRole } from "../../lib/auth-client";
import {
  canAccessRoute,
  extractUserRole,
  getPostLoginRoute,
} from "./authHelpers";

interface RoleGuardProps {
  allowedRoles: readonly AppRole[];
  routeName: string;
  onNavigate: (to: string) => void;
  children: ReactNode;
}

export function RoleGuard({
  allowedRoles,
  routeName,
  onNavigate,
  children,
}: RoleGuardProps) {
  const { data: sessionData, isPending } = useSession();

  if (isPending) {
    return (
      <div className="mx-auto max-w-md px-4 py-12 text-center">
        <div className="card-alcaldia">
          <md-linear-progress indeterminate class="mb-4" />
          <p className="text-sm font-semibold text-navy-600">
            Validando sesión institucional (`better-auth`)...
          </p>
          <p className="mt-1 text-xs text-ink-soft">
            Verificando permisos RBAC para {routeName}.
          </p>
        </div>
      </div>
    );
  }

  const user = sessionData?.user ?? null;
  const userRole = extractUserRole(user);

  if (!user) {
    return (
      <div className="mx-auto max-w-md px-4 py-10">
        <div className="card-alcaldia border-yellow-400/60">
          <span className="badge-clean bg-yellow-100 text-yellow-700">
            401 · Autenticación requerida (Ley 1581)
          </span>
          <h2 className="mt-3 font-display text-lg font-bold text-navy-600">
            Inicia sesión para acceder a {routeName}
          </h2>
          <p className="mt-1.5 text-xs leading-relaxed text-ink-soft">
            Esta vista contiene información operativa restringida a funcionarios
            autorizados (<code>{allowedRoles.join(" | ")}</code>).
          </p>
          <div className="mt-5 flex flex-col gap-2 sm:flex-row">
            <md-filled-button
              onClick={() => onNavigate("/login")}
              class="flex-1"
            >
              Ir a Iniciar Sesión
            </md-filled-button>
            <md-outlined-button
              onClick={() => onNavigate("/consulta")}
              class="flex-1"
            >
              Portal Ciudadano
            </md-outlined-button>
          </div>
        </div>
      </div>
    );
  }

  if (!canAccessRoute(userRole, allowedRoles)) {
    const authorizedRoute = getPostLoginRoute(userRole);
    return (
      <div className="mx-auto max-w-md px-4 py-10">
        <div className="card-alcaldia border-red-200">
          <span className="badge-clean bg-red-100 text-red-700">
            403 · Rol sin permisos para {routeName}
          </span>
          <h2 className="mt-3 font-display text-lg font-bold text-navy-600">
            Acceso restringido por RBAC
          </h2>
          <p className="mt-1.5 text-xs leading-relaxed text-ink-soft">
            Tu sesión actual tiene rol{" "}
            <code className="font-semibold text-green-700">
              {userRole ?? "sin_rol"}
            </code>
            , pero {routeName} requiere{" "}
            <code className="font-semibold text-navy-600">
              {allowedRoles.join(" o ")}
            </code>
            .
          </p>
          <div className="mt-5 flex flex-col gap-2 sm:flex-row">
            <md-filled-button
              onClick={() => onNavigate(authorizedRoute)}
              class="flex-1"
            >
              Ir a mi panel ({authorizedRoute})
            </md-filled-button>
            <md-outlined-button
              onClick={() => onNavigate("/consulta")}
              class="flex-1"
            >
              Portal Ciudadano
            </md-outlined-button>
          </div>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}
