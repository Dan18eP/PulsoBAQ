import type { AppRole } from "../../lib/auth-client";
import { PulsoIcon, type PulsoIconName } from "../ui/PulsoIcon";
import type { AppRoutePath } from "./navigation";

interface BottomNavProps {
  pathname: AppRoutePath;
  userRole: AppRole | null;
  onNavigate: (to: string) => void;
}

export function BottomNav({ pathname, userRole, onNavigate }: BottomNavProps) {
  const roleTarget =
    userRole === "gestor_riesgo"
      ? "/gestion"
      : userRole === "funcionario_campo"
        ? "/campo"
        : userRole === "familia"
          ? "/familia"
          : userRole === "colaborador_vigia" ? "/vigia" : "/login";

  const roleLabel =
    userRole === "gestor_riesgo"
      ? "Gestión"
      : userRole === "funcionario_campo"
        ? "Campo"
        : userRole === "familia"
          ? "Familia"
          : userRole === "colaborador_vigia" ? "Vigía" : "Acceso";

  const items: Array<{
    to: string;
    label: string;
    icon: PulsoIconName;
    active: boolean;
    dark?: boolean;
  }> = [
    { to: "/consulta", label: "Mapa", icon: "mapPin", active: pathname === "/" || pathname === "/consulta" },
    { to: "/zonas", label: "Zonas", icon: "grid", active: pathname === "/zonas" },
    { to: "/prediccion", label: "Proyección", icon: "activity", active: pathname === "/prediccion" },
    { to: "/guia", label: "Guía", icon: "shield", active: pathname === "/guia" },
    { to: "/familia", label: "Familia", icon: "idCard", active: pathname === "/familia" },
    {
      to: roleTarget,
      label: roleLabel,
      icon: "users",
      active: pathname === roleTarget,
      dark: true,
    },
  ];

  return (
    <nav
      aria-label="Navegación inferior móvil"
      className="no-print bottom-safe-area fixed inset-x-0 bottom-0 z-40 border-t border-navy-100 bg-white/95 shadow-[0_-4px_20px_-8px_rgba(20,35,52,0.12)] backdrop-blur-md lg:hidden"
    >
      <div className="mx-auto grid max-w-lg grid-cols-6 gap-0.5 px-1 py-1.5">
        {items.map((item) => (
          <button
            key={item.label}
            type="button"
            onClick={() => onNavigate(item.to)}
            aria-current={item.active ? "page" : undefined}
            className={`flex min-h-[52px] flex-col items-center justify-center gap-1 rounded-xl px-1 text-[10px] font-semibold transition active:scale-95 ${
              item.active ? "text-navy-600" : "text-ink-soft"
            }`}
          >
            {/* Indicador activo tonal estilo Material 3 */}
            <span
              className={`flex h-7 w-12 items-center justify-center rounded-full transition-all duration-300 ${
                item.active
                  ? item.dark
                    ? "bg-navy-600 text-yellow-400"
                    : "bg-green-100 text-green-700"
                  : "bg-transparent"
              }`}
            >
              <PulsoIcon name={item.icon} className="h-4 w-4" />
            </span>
            <span>{item.label}</span>
          </button>
        ))}
      </div>
    </nav>
  );
}
