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
        <div className="rounded-2xl border border-slate-800 bg-slate-900 p-6">
          <p className="text-sm font-semibold text-slate-200">
            Validando sesión institucional (`better-auth`)...
          </p>
          <p className="mt-1 text-xs text-slate-400">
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
        <div className="rounded-2xl border border-amber-500/30 bg-slate-900 p-6 shadow-xl">
          <span className="rounded-full bg-amber-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-amber-300">
            401 · Autenticación requerida (Ley 1581)
          </span>
          <h2 className="mt-3 text-lg font-bold text-white">
            Inicia sesión para acceder a {routeName}
          </h2>
          <p className="mt-1.5 text-xs leading-relaxed text-slate-300">
            Esta vista contiene información operativa restringida a funcionarios
            autorizados (`{allowedRoles.join(" | ")}`).
          </p>
          <div className="mt-5 flex flex-col gap-2 sm:flex-row">
            <button
              type="button"
              onClick={() => onNavigate("/login")}
              className="min-h-[46px] flex-1 rounded-xl bg-sky-500 px-4 py-2.5 text-xs font-bold text-slate-950 transition hover:bg-sky-400"
            >
              Ir a Iniciar Sesión
            </button>
            <button
              type="button"
              onClick={() => onNavigate("/consulta")}
              className="min-h-[46px] flex-1 rounded-xl border border-slate-700 bg-slate-950 px-4 py-2.5 text-xs font-semibold text-slate-200 transition hover:bg-slate-800"
            >
              Portal Ciudadano
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!canAccessRoute(userRole, allowedRoles)) {
    const authorizedRoute = getPostLoginRoute(userRole);
    return (
      <div className="mx-auto max-w-md px-4 py-10">
        <div className="rounded-2xl border border-rose-500/30 bg-slate-900 p-6 shadow-xl">
          <span className="rounded-full bg-rose-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-rose-300">
            403 · Rol sin permisos para {routeName}
          </span>
          <h2 className="mt-3 text-lg font-bold text-white">
            Acceso restringido por RBAC
          </h2>
          <p className="mt-1.5 text-xs leading-relaxed text-slate-300">
            Tu sesión actual tiene rol{" "}
            <code className="text-emerald-300">{userRole ?? "sin_rol"}</code>,
            pero {routeName} requiere{" "}
            <code className="text-sky-300">{allowedRoles.join(" o ")}</code>.
          </p>
          <div className="mt-5 flex flex-col gap-2 sm:flex-row">
            <button
              type="button"
              onClick={() => onNavigate(authorizedRoute)}
              className="min-h-[46px] flex-1 rounded-xl bg-emerald-500 px-4 py-2.5 text-xs font-bold text-slate-950 transition hover:bg-emerald-400"
            >
              Ir a mi panel ({authorizedRoute})
            </button>
            <button
              type="button"
              onClick={() => onNavigate("/consulta")}
              className="min-h-[46px] flex-1 rounded-xl border border-slate-700 bg-slate-950 px-4 py-2.5 text-xs font-semibold text-slate-200 transition hover:bg-slate-800"
            >
              Portal Ciudadano
            </button>
          </div>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}
