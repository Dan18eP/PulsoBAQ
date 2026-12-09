import type { ReactNode } from "react";
import { signOut, useSession, type AppRole } from "../../lib/auth-client";
import { extractUserRole } from "../../features/auth/authHelpers";
import { BottomNav, type ConsultaSectionId } from "./BottomNav";
import type { AppRoutePath } from "./navigation";

interface AppShellProps {
  pathname: AppRoutePath;
  activeSection?: ConsultaSectionId;
  onNavigate: (to: string) => void;
  onSelectSection?: (section: ConsultaSectionId) => void;
  children: ReactNode;
}

const ROLE_BADGE_LABELS: Record<AppRole, string> = {
  gestor_riesgo: "Gestor del Riesgo",
  funcionario_campo: "Funcionario de Campo",
};

export function AppShell({
  pathname,
  activeSection,
  onNavigate,
  onSelectSection,
  children,
}: AppShellProps) {
  const { data: sessionData, isPending } = useSession();
  const user = sessionData?.user ?? null;
  const userRole = extractUserRole(user);
  const isPublic = pathname === "/" || pathname === "/consulta";

  const handleSignOut = async () => {
    try {
      await signOut();
    } finally {
      onNavigate("/consulta");
    }
  };

  return (
    <div className="flex min-h-dvh flex-col bg-slate-950 text-slate-100">
      <header className="no-print sticky top-0 z-30 border-b border-slate-800/90 bg-slate-950/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-3 py-2.5 sm:px-6">
          <button
            type="button"
            onClick={() => onNavigate("/consulta")}
            className="flex min-h-[44px] items-center gap-2.5 rounded-xl px-1.5 text-left transition hover:bg-slate-900"
          >
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-emerald-500/40 bg-emerald-500/15 text-sm font-black tracking-tight text-emerald-300">
              PBQ
            </span>
            <div className="leading-tight">
              <div className="flex items-center gap-2">
                <span className="text-sm font-bold tracking-tight text-white sm:text-base">
                  Pulso Barranquilla Previene
                </span>
                <span className="hidden rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-emerald-300 sm:inline-block">
                  Ley 1581 · Ley 1523
                </span>
              </div>
              <p className="text-[11px] text-slate-400">
                {isPublic
                  ? "Portal Ciudadano Público · Datos agregados sin PII"
                  : pathname === "/gestion"
                    ? "Centro de Gestión del Riesgo · Rol institucional"
                    : pathname === "/campo"
                      ? "Operación en Terreno · Visitas técnicas"
                      : "Acceso institucional RBAC"}
              </p>
            </div>
          </button>

          {/* Navegación principal escritorio */}
          <nav
            aria-label="Navegación principal"
            className="hidden items-center gap-1.5 md:flex"
          >
            <button
              type="button"
              onClick={() => onNavigate("/consulta")}
              className={`min-h-[40px] rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
                isPublic
                  ? "bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/40"
                  : "text-slate-300 hover:bg-slate-900 hover:text-white"
              }`}
            >
              Portal Ciudadano
            </button>

            {userRole === "gestor_riesgo" && (
              <button
                type="button"
                onClick={() => onNavigate("/gestion")}
                className={`min-h-[40px] rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
                  pathname === "/gestion"
                    ? "bg-sky-500/15 text-sky-300 ring-1 ring-sky-500/40"
                    : "text-slate-300 hover:bg-slate-900 hover:text-white"
                }`}
              >
                Centro /gestion
              </button>
            )}

            {(userRole === "funcionario_campo" || userRole === "gestor_riesgo") && (
              <button
                type="button"
                onClick={() => onNavigate("/campo")}
                className={`min-h-[40px] rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
                  pathname === "/campo"
                    ? "bg-amber-500/15 text-amber-300 ring-1 ring-amber-500/40"
                    : "text-slate-300 hover:bg-slate-900 hover:text-white"
                }`}
              >
                Terreno /campo
              </button>
            )}
          </nav>

          {/* Estado de sesión better-auth */}
          <div className="flex items-center gap-2">
            {isPending ? (
              <span className="rounded-lg border border-slate-800 bg-slate-900 px-2.5 py-1.5 text-[11px] text-slate-400">
                Sesión...
              </span>
            ) : user ? (
              <div className="flex items-center gap-2">
                <div className="hidden text-right sm:block">
                  <p className="max-w-[160px] truncate text-xs font-semibold text-slate-100">
                    {user.name || user.email}
                  </p>
                  <p className="text-[10px] font-medium text-emerald-300">
                    {userRole ? ROLE_BADGE_LABELS[userRole] : "Autenticado"}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="min-h-[44px] rounded-xl border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-semibold text-slate-200 transition hover:border-rose-500/50 hover:bg-rose-500/10 hover:text-rose-200 sm:min-h-[38px]"
                >
                  Salir
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => onNavigate("/login")}
                className={`min-h-[44px] rounded-xl px-3.5 py-2 text-xs font-semibold transition sm:min-h-[38px] ${
                  pathname === "/login"
                    ? "bg-sky-500 text-slate-950"
                    : "border border-slate-700 bg-slate-900 text-slate-100 hover:border-sky-500/50 hover:bg-slate-800"
                }`}
              >
                Acceso Funcionarios
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="pb-safe-nav flex-1 md:pb-6">{children}</main>

      <BottomNav
        pathname={pathname}
        activeSection={activeSection}
        userRole={userRole}
        onNavigate={onNavigate}
        onSelectSection={onSelectSection}
      />
    </div>
  );
}
