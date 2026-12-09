import type { AppRole } from "../../lib/auth-client";
import { PulsoIcon } from "../ui/PulsoIcon";
import type { AppRoutePath } from "./navigation";

interface BottomNavProps {
  pathname: AppRoutePath;
  userRole: AppRole | null;
  onNavigate: (to: string) => void;
}

export function BottomNav({ pathname, userRole, onNavigate }: BottomNavProps) {
  const isMap = pathname === "/" || pathname === "/consulta";
  const isZonas = pathname === "/zonas";
  const isGuia = pathname === "/guia";
  const isFicha = pathname === "/ficha";

  const roleTarget =
    userRole === "gestor_riesgo"
      ? "/gestion"
      : userRole === "funcionario_campo"
        ? "/campo"
        : "/login";

  const roleLabel =
    userRole === "gestor_riesgo"
      ? "Gestión"
      : userRole === "funcionario_campo"
        ? "Campo"
        : "Acceso";

  const isAuthArea =
    pathname === "/login" || pathname === "/gestion" || pathname === "/campo";

  return (
    <nav
      aria-label="Navegación inferior móvil"
      className="no-print bottom-safe-area fixed inset-x-0 bottom-0 z-40 border-t border-navy-100 bg-white/95 shadow-[0_-4px_20px_-8px_rgba(20,35,52,0.12)] backdrop-blur-md lg:hidden"
    >
      <div className="mx-auto grid max-w-lg grid-cols-5 gap-1 px-1.5 py-1.5">
        <button
          type="button"
          onClick={() => onNavigate("/consulta")}
          className={`flex min-h-[48px] flex-col items-center justify-center gap-0.5 rounded-xl px-1 text-[10px] font-semibold transition ${
            isMap
              ? "bg-green-50 text-green-700"
              : "text-ink-soft hover:bg-navy-50"
          }`}
        >
          <PulsoIcon name="mapPin" className="h-4 w-4" />
          <span>Mapa</span>
        </button>

        <button
          type="button"
          onClick={() => onNavigate("/zonas")}
          className={`flex min-h-[48px] flex-col items-center justify-center gap-0.5 rounded-xl px-1 text-[10px] font-semibold transition ${
            isZonas
              ? "bg-green-50 text-green-700"
              : "text-ink-soft hover:bg-navy-50"
          }`}
        >
          <PulsoIcon name="grid" className="h-4 w-4" />
          <span>Zonas</span>
        </button>

        <button
          type="button"
          onClick={() => onNavigate("/guia")}
          className={`flex min-h-[48px] flex-col items-center justify-center gap-0.5 rounded-xl px-1 text-[10px] font-semibold transition ${
            isGuia
              ? "bg-green-50 text-green-700"
              : "text-ink-soft hover:bg-navy-50"
          }`}
        >
          <PulsoIcon name="shield" className="h-4 w-4" />
          <span>Qué hacer</span>
        </button>

        <button
          type="button"
          onClick={() => onNavigate("/ficha")}
          className={`flex min-h-[48px] flex-col items-center justify-center gap-0.5 rounded-xl px-1 text-[10px] font-semibold transition ${
            isFicha
              ? "bg-green-50 text-green-700"
              : "text-ink-soft hover:bg-navy-50"
          }`}
        >
          <PulsoIcon name="idCard" className="h-4 w-4" />
          <span>Mi Ficha</span>
        </button>

        <button
          type="button"
          onClick={() => onNavigate(roleTarget)}
          className={`flex min-h-[48px] flex-col items-center justify-center gap-0.5 rounded-xl px-1 text-[10px] font-semibold transition ${
            isAuthArea
              ? "bg-navy-600 text-white"
              : "text-navy-600 hover:bg-navy-50"
          }`}
        >
          <PulsoIcon name="users" className="h-4 w-4" />
          <span>{roleLabel}</span>
        </button>
      </div>
    </nav>
  );
}
