import type { AppRole } from "../../lib/auth-client";
import type { AppRoutePath } from "./navigation";

export type ConsultaSectionId = "mapa" | "zonas" | "guia" | "ficha";

interface BottomNavProps {
  pathname: AppRoutePath;
  activeSection?: ConsultaSectionId;
  userRole: AppRole | null;
  onNavigate: (to: string) => void;
  onSelectSection?: (section: ConsultaSectionId) => void;
}

export function BottomNav({
  pathname,
  activeSection = "mapa",
  userRole,
  onNavigate,
  onSelectSection,
}: BottomNavProps) {
  const isPublic = pathname === "/" || pathname === "/consulta";

  const handlePublicSection = (section: ConsultaSectionId) => {
    if (!isPublic) {
      onNavigate("/consulta");
    }
    onSelectSection?.(section);
    if (typeof document !== "undefined") {
      const el = document.getElementById(`seccion-${section}`);
      el?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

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

  return (
    <nav
      aria-label="Navegación inferior móvil"
      className="no-print bottom-safe-area fixed inset-x-0 bottom-0 z-40 border-t border-slate-800/90 bg-slate-950/95 backdrop-blur-md md:hidden"
    >
      <div className="mx-auto grid max-w-lg grid-cols-5 gap-0.5 px-1.5 py-1">
        <button
          type="button"
          onClick={() => handlePublicSection("mapa")}
          className={`flex min-h-[48px] flex-col items-center justify-center rounded-xl px-1 text-[11px] font-medium transition ${
            isPublic && activeSection === "mapa"
              ? "bg-emerald-500/15 text-emerald-300"
              : "text-slate-400 hover:bg-slate-900 hover:text-slate-200"
          }`}
        >
          <svg className="mb-0.5 h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
            <polygon points="3 6 9 3 15 6 21 3 21 18 15 21 9 18 3 21" />
            <line x1="9" y1="3" x2="9" y2="18" />
            <line x1="15" y1="6" x2="15" y2="21" />
          </svg>
          <span>Mapa</span>
        </button>

        <button
          type="button"
          onClick={() => handlePublicSection("zonas")}
          className={`flex min-h-[48px] flex-col items-center justify-center rounded-xl px-1 text-[11px] font-medium transition ${
            isPublic && activeSection === "zonas"
              ? "bg-emerald-500/15 text-emerald-300"
              : "text-slate-400 hover:bg-slate-900 hover:text-slate-200"
          }`}
        >
          <svg className="mb-0.5 h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
            <rect x="3" y="3" width="7" height="7" rx="1" />
            <rect x="14" y="3" width="7" height="7" rx="1" />
            <rect x="3" y="14" width="7" height="7" rx="1" />
            <rect x="14" y="14" width="7" height="7" rx="1" />
          </svg>
          <span>Zonas</span>
        </button>

        <button
          type="button"
          onClick={() => handlePublicSection("guia")}
          className={`flex min-h-[48px] flex-col items-center justify-center rounded-xl px-1 text-[11px] font-medium transition ${
            isPublic && activeSection === "guia"
              ? "bg-emerald-500/15 text-emerald-300"
              : "text-slate-400 hover:bg-slate-900 hover:text-slate-200"
          }`}
        >
          <svg className="mb-0.5 h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
            <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
          </svg>
          <span>Qué hacer</span>
        </button>

        <button
          type="button"
          onClick={() => handlePublicSection("ficha")}
          className={`flex min-h-[48px] flex-col items-center justify-center rounded-xl px-1 text-[11px] font-medium transition ${
            isPublic && activeSection === "ficha"
              ? "bg-emerald-500/15 text-emerald-300"
              : "text-slate-400 hover:bg-slate-900 hover:text-slate-200"
          }`}
        >
          <svg className="mb-0.5 h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
            <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
            <polyline points="14 2 14 8 20 8" />
            <line x1="8" y1="13" x2="16" y2="13" />
            <line x1="8" y1="17" x2="13" y2="17" />
          </svg>
          <span>Mi Ficha</span>
        </button>

        <button
          type="button"
          onClick={() => onNavigate(roleTarget)}
          className={`flex min-h-[48px] flex-col items-center justify-center rounded-xl px-1 text-[11px] font-semibold transition ${
            pathname === "/login" || pathname === "/gestion" || pathname === "/campo"
              ? "bg-sky-500/20 text-sky-300 ring-1 ring-sky-500/40"
              : "text-slate-300 hover:bg-slate-900 hover:text-white"
          }`}
        >
          <svg className="mb-0.5 h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
            <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
            <circle cx="12" cy="7" r="4" />
          </svg>
          <span>{roleLabel}</span>
        </button>
      </div>
    </nav>
  );
}
