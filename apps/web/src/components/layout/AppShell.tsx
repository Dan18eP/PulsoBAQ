import { useState, type ReactNode } from "react";
import { extractUserRole } from "../../features/auth/authHelpers";
import { signOut, useSession, type AppRole } from "../../lib/auth-client";
import { PulsoBrand } from "../ui/PulsoBrand";
import { PulsoIcon, type PulsoIconName } from "../ui/PulsoIcon";
import { AmbientBackdrop } from "./AmbientBackdrop";
import { BottomNav } from "./BottomNav";
import { EtlAuditBadgeModal } from "./EtlAuditBadgeModal";
import { InstitutionalFooter } from "./InstitutionalFooter";
import type { AppRoutePath } from "./navigation";

interface AppShellProps {
  pathname: AppRoutePath;
  onNavigate: (to: string) => void;
  activeAlertsCount?: number;
  alertsStatus?: "ok" | "unavailable";
  onClickAlertsBell?: () => void;
  children: ReactNode;
}

const ROLE_BADGE_LABELS: Record<AppRole, string> = {
  gestor_riesgo: "Gestor del Riesgo",
  funcionario_campo: "Funcionario de Campo",
  colaborador_vigia: "Colaborador vigía",
  familia: "Familia / Consulta",
};

const PUBLIC_NAV_ITEMS: Array<{
  path: AppRoutePath;
  match: AppRoutePath[];
  label: string;
  icon: PulsoIconName;
}> = [
  {
    path: "/consulta",
    match: ["/", "/consulta"],
    label: "Mapa",
    icon: "mapPin",
  },
  {
    path: "/zonas",
    match: ["/zonas"],
    label: "Zonas y Barrios",
    icon: "grid",
  },
  {
    path: "/guia",
    match: ["/guia"],
    label: "Qué Hacer",
    icon: "shield",
  },
  {
    path: "/prediccion",
    match: ["/prediccion"],
    label: "Proyección",
    icon: "activity",
  },
  {
    path: "/familia",
    match: ["/familia"],
    label: "Familia",
    icon: "idCard",
  },
];

export function AppShell({
  pathname,
  onNavigate,
  activeAlertsCount = 0,
  alertsStatus = "ok",
  onClickAlertsBell,
  children,
}: AppShellProps) {
  const { data: sessionData, isPending } = useSession();
  const user = sessionData?.user ?? null;
  const userRole = extractUserRole(user);
  const [etlModalOpen, setEtlModalOpen] = useState(false);
  const [alertsPopoverOpen, setAlertsPopoverOpen] = useState(false);

  const handleSignOut = async () => {
    try {
      await signOut();
    } finally {
      onNavigate("/consulta");
    }
  };

  return (
    <div className="relative isolate flex min-h-dvh flex-col text-navy-600">
      <AmbientBackdrop />
      {/* Cabecera Institucional Alcaldía de Barranquilla */}
      <header className="no-print sticky top-0 z-40">
        {/* Franja tricolor bandera de Barranquilla */}
        <div className="flex h-1 w-full" aria-hidden="true">
          <span className="flex-1 bg-red-500" />
          <span className="flex-1 bg-yellow-400" />
          <span className="flex-1 bg-green-500" />
        </div>

        <div className="border-b border-navy-100 bg-white/95 backdrop-blur-md">
          <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-2.5 sm:px-6">
            {/* Logo PulsoBQ + Subtítulo Institucional */}
            <button
              type="button"
              onClick={() => onNavigate("/consulta")}
              className="flex min-h-[44px] shrink-0 items-center gap-2.5 rounded-xl px-1.5 text-left transition hover:bg-navy-50"
            >
              <PulsoBrand variant="full" />
              <span className="hidden border-l border-navy-100 pl-2.5 text-[10px] font-semibold leading-tight text-ink-soft xl:block">
                Alcaldía de Barranquilla
                <span className="block text-green-700">Gestión del Riesgo</span>
              </span>
            </button>

            {/* Vistas separadas seleccionables directamente desde el Header (ocultas en /login) */}
            {pathname !== "/login" && (
              <nav
                aria-label="Vistas principales"
                className="hidden items-center gap-1 xl:flex"
              >
              {PUBLIC_NAV_ITEMS.filter((item) =>
                userRole === "gestor_riesgo"
                  ? item.path === "/consulta" || item.path === "/zonas"
                  : true,
              ).map((item) => {
                const active = item.match.includes(pathname);
                return (
                  <button
                    key={item.path}
                    type="button"
                    onClick={() => onNavigate(item.path)}
                    className={`inline-flex min-h-[40px] shrink-0 items-center gap-2 whitespace-nowrap rounded-xl px-3.5 py-2 text-xs font-semibold transition-all duration-200 active:scale-95 ${
                      active
                        ? "bg-slate-900 text-white shadow-sm"
                        : "text-ink-soft hover:-translate-y-px hover:bg-navy-50 hover:text-navy-600"
                    }`}
                  >
                    <PulsoIcon
                      name={item.icon}
                      className={`h-4 w-4 ${active ? "text-yellow-400" : "text-navy-400"}`}
                    />
                    <span>{item.label}</span>
                  </button>
                );
              })}

              {userRole === "gestor_riesgo" && (
                <button
                  type="button"
                  onClick={() => onNavigate("/gestion")}
                  aria-current={pathname === "/gestion" ? "page" : undefined}
                  className={`inline-flex min-h-[40px] shrink-0 items-center gap-2 whitespace-nowrap rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
                    pathname === "/gestion"
                      ? "bg-slate-900 text-white shadow-sm"
                      : "text-ink-soft hover:bg-navy-50 hover:text-navy-600"
                  }`}
                >
                  <PulsoIcon name="layers" className="h-4 w-4" />
                  <span>Gestión y Simulador</span>
                </button>
              )}

              {userRole !== "gestor_riesgo" && (
                <button
                  type="button"
                  onClick={() => onNavigate(userRole === "colaborador_vigia" ? "/vigia" : "/vigia/unete")}
                  className="btn-pulso btn-pulso-tonal"
                  aria-current={pathname.startsWith("/vigia") ? "page" : undefined}
                >
                  {userRole === "colaborador_vigia" ? "Vigía" : "Únete como vigía"}
                </button>
              )}

              {userRole === "funcionario_campo" && (
                <button
                  type="button"
                  onClick={() => onNavigate("/campo")}
                  className={`inline-flex min-h-[40px] shrink-0 items-center gap-2 whitespace-nowrap rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
                    pathname === "/campo"
                      ? "bg-green-600 text-white shadow-sm"
                      : "text-green-700 hover:bg-green-50"
                  }`}
                >
                  <PulsoIcon name="building" className="h-4 w-4" />
                  <span>Campo</span>
                </button>
              )}
            </nav>
            )}

            {/* Auditoría ETL 5/5 + Campana + Control de sesión */}
            <div className="flex shrink-0 items-center gap-2">
              {pathname !== "/login" && (
                <>
                  <button
                    type="button"
                    onClick={() => setEtlModalOpen(true)}
                    title="Ver 5 verificaciones de integridad ETL y Ley 1581"
                className="hidden min-h-[36px] items-center gap-1.5 rounded-full border border-emerald-200/80 bg-emerald-50 px-3 py-1.5 text-[11px] font-bold text-emerald-700 transition hover:bg-emerald-100 active:scale-95 sm:inline-flex"
              >
                <PulsoIcon name="checkCircle" className="h-3.5 w-3.5 text-emerald-600" />
                <span>Auditoría</span>
              </button>

              <div className="relative">
                <button
                  type="button"
                  onClick={() => setAlertsPopoverOpen((prev) => !prev)}
                  aria-label="Ver alertas vigentes"
                  aria-expanded={alertsPopoverOpen}
                  className="relative inline-flex h-10 w-10 items-center justify-center rounded-xl border border-navy-100 bg-white text-navy-600 transition hover:bg-navy-50"
                >
                  <PulsoIcon name="bell" className="h-4 w-4" />
                  {activeAlertsCount > 0 ? (
                    <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-bold text-white">
                      {activeAlertsCount}
                    </span>
                  ) : (
                    <span
                      className={`absolute right-2 top-2 h-2 w-2 rounded-full ${
                        alertsStatus === "unavailable" ? "bg-amber-400" : "bg-emerald-500"
                      }`}
                    />
                  )}
                </button>

                {alertsPopoverOpen && (
                  <div className="absolute right-0 top-12 z-50 w-72 rounded-2xl border border-slate-200 bg-white p-4 shadow-xl">
                    <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
                      <span className="text-xs font-bold text-slate-900">
                        Alertas vigentes
                      </span>
                      <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
                        {activeAlertsCount > 0 ? `${activeAlertsCount} activas` : "Monitoreo activo"}
                      </span>
                    </div>
                    <p className="mt-3 text-xs leading-relaxed text-slate-600">
                      {activeAlertsCount > 0
                        ? `Hay ${activeAlertsCount} alertas vigentes en monitoreo territorial.`
                        : "Sin alertas críticas nuevas · Monitoreo activo."}
                    </p>
                    <div className="mt-3 flex items-center justify-between gap-2 border-t border-slate-100 pt-2.5">
                      {userRole === "gestor_riesgo" ? (
                        <button
                          type="button"
                          onClick={() => {
                            setAlertsPopoverOpen(false);
                            onNavigate("/gestion");
                          }}
                          className="text-xs font-semibold text-emerald-700 hover:underline"
                        >
                          Ir a Gestión y Simulador →
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setAlertsPopoverOpen(false);
                            if (onClickAlertsBell) onClickAlertsBell();
                          }}
                          className="text-xs font-semibold text-navy-600 hover:underline"
                        >
                          Ver detalles →
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setAlertsPopoverOpen(false)}
                        className="text-[11px] font-medium text-slate-400 hover:text-slate-600"
                      >
                        Cerrar
                      </button>
                    </div>
                  </div>
                )}
              </div>
                </>
              )}

              {isPending ? (
                <span className="rounded-full bg-navy-50 px-3 py-1.5 text-xs font-medium text-ink-soft">
                  Verificando...
                </span>
              ) : user ? (
                <div className="flex items-center gap-2.5">
                  <div className="hidden text-right sm:block">
                    <p className="text-xs font-semibold whitespace-nowrap text-navy-600">
                      {userRole === "gestor_riesgo"
                        ? "Coordinación GRD"
                        : user.name || user.email}
                    </p>
                    <p className="text-[11px] font-medium text-green-600">
                      {userRole ? ROLE_BADGE_LABELS[userRole] : "Autenticado"}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleSignOut}
                    className="btn-pulso btn-pulso-outline"
                  >
                    <PulsoIcon name="logout" className="h-4 w-4 text-red-500" />
                    <span>Salir</span>
                  </button>
                </div>
              ) : pathname === "/login" ? (
                <button
                  type="button"
                  onClick={() => onNavigate("/")}
                  className="btn-pulso btn-pulso-outline"
                >
                  <PulsoIcon name="layers" className="h-4 w-4" />
                  <span>Volver al Portal</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => onNavigate("/login")}
                  className="btn-pulso btn-pulso-tonal"
                >
                  <PulsoIcon name="users" className="h-4 w-4" />
                  <span>Iniciar Sesión</span>
                </button>
              )}
            </div>
          </div>
        </div>
      </header>

      {userRole !== "colaborador_vigia" && ["/", "/consulta"].includes(pathname) && (
        <div className="mx-auto w-full max-w-7xl px-4 pt-3 xl:hidden">
          <button type="button" className="btn-pulso btn-pulso-tonal" onClick={() => onNavigate("/vigia/unete")}>
            Únete como vigía
          </button>
        </div>
      )}
      <main className="pb-safe-nav flex-1 lg:pb-8">{children}</main>

      <InstitutionalFooter />

      <BottomNav
        pathname={pathname}
        userRole={userRole}
        onNavigate={onNavigate}
      />

      <EtlAuditBadgeModal
        open={etlModalOpen}
        onClose={() => setEtlModalOpen(false)}
      />
    </div>
  );
}
