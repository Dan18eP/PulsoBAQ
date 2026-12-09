import type { ReactNode } from "react";
import { extractUserRole } from "../../features/auth/authHelpers";
import { signOut, useSession, type AppRole } from "../../lib/auth-client";
import { PulsoBrand } from "../ui/PulsoBrand";
import { PulsoIcon, type PulsoIconName } from "../ui/PulsoIcon";
import { BottomNav } from "./BottomNav";
import { InstitutionalFooter } from "./InstitutionalFooter";
import type { AppRoutePath } from "./navigation";

interface AppShellProps {
  pathname: AppRoutePath;
  onNavigate: (to: string) => void;
  children: ReactNode;
}

const ROLE_BADGE_LABELS: Record<AppRole, string> = {
  gestor_riesgo: "Gestor del Riesgo",
  funcionario_campo: "Funcionario de Campo",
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
    label: "Mapa 2.5D",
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
    path: "/ficha",
    match: ["/ficha"],
    label: "Mi Ficha",
    icon: "idCard",
  },
];

export function AppShell({ pathname, onNavigate, children }: AppShellProps) {
  const { data: sessionData, isPending } = useSession();
  const user = sessionData?.user ?? null;
  const userRole = extractUserRole(user);

  const handleSignOut = async () => {
    try {
      await signOut();
    } finally {
      onNavigate("/consulta");
    }
  };

  return (
    <div className="relative isolate flex min-h-dvh flex-col text-navy-600">
      {/* Marco arquitectónico y marca de agua MIV Alcaldía */}
      <div className="miv-frame no-print" aria-hidden="true" />
      <img
        src="/brand/alcaldia-barranquilla.png"
        alt=""
        aria-hidden="true"
        className="miv-watermark no-print hidden lg:block"
      />
      <span
        aria-hidden="true"
        className="miv-vertical-caption no-print pointer-events-none fixed bottom-24 left-2 z-0 hidden text-[10px] font-bold tracking-[0.35em] text-navy-600/40 xl:block"
      >
        BARRANQUILLA.GOV.CO
      </span>
      {/* Cabecera Institucional Alcaldía de Barranquilla */}
      <header className="no-print sticky top-0 z-30">
        {/* Franja tricolor bandera de Barranquilla */}
        <div className="flex h-1 w-full" aria-hidden="true">
          <span className="flex-1 bg-red-500" />
          <span className="flex-1 bg-yellow-400" />
          <span className="flex-1 bg-green-500" />
        </div>

        <div className="border-b border-navy-100 bg-white/95 backdrop-blur-md">
          <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-2.5 sm:px-6">
            {/* Logo PulsoBQ en Header (sin punto pulsante) */}
            <button
              type="button"
              onClick={() => onNavigate("/consulta")}
              className="flex min-h-[44px] shrink-0 items-center rounded-xl px-1.5 text-left transition hover:bg-navy-50"
            >
              <PulsoBrand variant="full" />
            </button>

            {/* Vistas separadas seleccionables directamente desde el Header */}
            <nav
              aria-label="Vistas principales"
              className="hidden items-center gap-1 lg:flex"
            >
              {PUBLIC_NAV_ITEMS.map((item) => {
                const active = item.match.includes(pathname);
                return (
                  <button
                    key={item.path}
                    type="button"
                    onClick={() => onNavigate(item.path)}
                    className={`inline-flex min-h-[40px] shrink-0 items-center gap-2 whitespace-nowrap rounded-xl px-3.5 py-2 text-xs font-semibold transition-all duration-200 active:scale-95 ${
                      active
                        ? "bg-navy-600 text-white shadow-md shadow-navy-600/20"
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
                  className={`inline-flex min-h-[40px] shrink-0 items-center gap-2 whitespace-nowrap rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
                    pathname === "/gestion"
                      ? "bg-green-600 text-white shadow-sm"
                      : "text-green-700 hover:bg-green-50"
                  }`}
                >
                  <PulsoIcon name="layers" className="h-4 w-4" />
                  <span>Gestión</span>
                </button>
              )}

              {(userRole === "funcionario_campo" || userRole === "gestor_riesgo") && (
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

            {/* Control de sesión limpio (cero recorte/desborde en botones) */}
            <div className="flex shrink-0 items-center gap-2">
              {isPending ? (
                <span className="rounded-full bg-navy-50 px-3 py-1.5 text-xs font-medium text-ink-soft">
                  Verificando...
                </span>
              ) : user ? (
                <div className="flex items-center gap-2.5">
                  <div className="hidden text-right sm:block">
                    <p className="max-w-[150px] truncate text-xs font-semibold text-navy-600">
                      {user.name || user.email}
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
              ) : (
                <button
                  type="button"
                  onClick={() => onNavigate("/login")}
                  className={`btn-pulso ${
                    pathname === "/login"
                      ? "btn-pulso-primary"
                      : "btn-pulso-tonal"
                  }`}
                >
                  <PulsoIcon name="users" className="h-4 w-4" />
                  <span>Funcionarios</span>
                </button>
              )}
            </div>
          </div>
        </div>
      </header>

      <main className="pb-safe-nav flex-1 lg:pb-8">{children}</main>

      <InstitutionalFooter />

      <BottomNav
        pathname={pathname}
        userRole={userRole}
        onNavigate={onNavigate}
      />
    </div>
  );
}
