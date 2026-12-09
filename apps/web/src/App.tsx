import { useMemo, useState } from "react";
import { AppShell } from "./components/layout/AppShell";
import type { ConsultaSectionId } from "./components/layout/BottomNav";
import { useNavigation } from "./components/layout/navigation";
import { Map25D } from "./components/map";
import { LoginPage } from "./features/auth/LoginPage";
import { RoleGuard } from "./features/auth/RoleGuard";
import { ConsultaPage } from "./features/consulta/ConsultaPage";
import { GestionPage } from "./features/gestion/GestionPage";

export default function App() {
  const { pathname, search, navigate } = useNavigation();
  const [activeSection, setActiveSection] = useState<ConsultaSectionId>("mapa");

  const fichaFromQuery = useMemo(() => {
    if (!search) return "";
    const params = new URLSearchParams(search);
    return params.get("ficha") ?? "";
  }, [search]);

  return (
    <AppShell
      pathname={pathname}
      activeSection={activeSection}
      onNavigate={navigate}
      onSelectSection={setActiveSection}
    >
      {(pathname === "/" || pathname === "/consulta") && (
        <ConsultaPage initialFichaCode={fichaFromQuery} />
      )}

      {pathname === "/login" && <LoginPage onNavigate={navigate} />}

      {pathname === "/gestion" && (
        <RoleGuard
          allowedRoles={["gestor_riesgo"]}
          routeName="/gestion (Centro de Gestión del Riesgo)"
          onNavigate={navigate}
        >
          <GestionPage />
        </RoleGuard>
      )}

      {pathname === "/campo" && (
        <RoleGuard
          allowedRoles={["funcionario_campo", "gestor_riesgo"]}
          routeName="/campo (Operación en Terreno)"
          onNavigate={navigate}
        >
          <section className="mx-auto max-w-5xl space-y-4 px-4 py-6">
            <div className="rounded-2xl border border-amber-500/30 bg-slate-900/90 p-5">
              <span className="rounded-full bg-amber-500/15 px-2.5 py-0.5 text-[11px] font-bold text-amber-300">
                Sesión RBAC Verificada · Terreno (/campo)
              </span>
              <h1 className="mt-2 text-lg font-bold text-white sm:text-xl">
                Referencia Territorial 2.5D de Campo (Obras 2026 sin Visita)
              </h1>
              <p className="mt-1 text-xs text-slate-300">
                Acceso autenticado para inspección en terreno. El formulario de
                registro rápido de visitas y la Ficha Familiar imprimible se
                integran en el módulo <code>features/campo</code> (HU-11).
              </p>
            </div>
            <div className="h-[420px]">
              <Map25D mode="campo" height="100%" />
            </div>
          </section>
        </RoleGuard>
      )}
    </AppShell>
  );
}
