import { useEffect, useMemo, useState } from "react";
import { AppShell } from "./components/layout/AppShell";
import { useNavigation } from "./components/layout/navigation";
import { Map25D } from "./components/map";
import { LoginPage } from "./features/auth/LoginPage";
import { RoleGuard } from "./features/auth/RoleGuard";
import { ConsultaPage } from "./features/consulta/ConsultaPage";
import {
  fetchActivePublicAlerts,
  type PublicAlertsFetchResult,
} from "./features/consulta/consultaApi";
import { GestionPage } from "./features/gestion/GestionPage";

export default function App() {
  const { pathname, search, isPublicPortal, navigate } = useNavigation();
  const [focusedZonaId, setFocusedZonaId] = useState<string | null>(null);
  const [alertsResult, setAlertsResult] = useState<PublicAlertsFetchResult>({
    alerts: [],
    status: "ok",
  });

  useEffect(() => {
    let active = true;
    fetchActivePublicAlerts().then((res) => {
      if (active) setAlertsResult(res);
    });
    return () => {
      active = false;
    };
  }, []);

  const fichaFromQuery = useMemo(() => {
    if (!search) return "";
    const params = new URLSearchParams(search);
    return params.get("ficha") ?? "";
  }, [search]);

  const activePublicView = useMemo(() => {
    if (fichaFromQuery && (pathname === "/" || pathname === "/consulta")) {
      return "ficha" as const;
    }
    if (pathname === "/zonas") return "zonas" as const;
    if (pathname === "/guia") return "guia" as const;
    if (pathname === "/ficha") return "ficha" as const;
    return "mapa" as const;
  }, [pathname, fichaFromQuery]);

  const handleClickAlertsBell = () => {
    if (!isPublicPortal) {
      navigate("/consulta");
      return;
    }
    const el = document.getElementById("seccion-alertas");
    el?.scrollIntoView({ behavior: "smooth", block: "center" });
  };

  return (
    <AppShell
      pathname={pathname}
      onNavigate={navigate}
      activeAlertsCount={alertsResult.alerts.length}
      alertsStatus={alertsResult.status}
      onClickAlertsBell={handleClickAlertsBell}
    >
      {isPublicPortal && (
        <ConsultaPage
          view={activePublicView}
          initialFichaCode={fichaFromQuery}
          selectedZonaId={focusedZonaId}
          initialAlertsResult={alertsResult}
          onSelectZonaId={setFocusedZonaId}
          onNavigate={navigate}
        />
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
          <section className="animate-gentle-enter mx-auto max-w-5xl space-y-4 px-4 py-6">
            <div className="card-alcaldia">
              <span className="badge-clean bg-green-100 text-green-700">
                Sesión RBAC Verificada · Terreno (/campo)
              </span>
              <h1 className="mt-2 font-display text-xl font-bold text-navy-600">
                Referencia Territorial 2.5D de Campo (Obras 2026 sin Visita)
              </h1>
              <p className="mt-1 text-xs text-ink-soft">
                Acceso autenticado para inspección en terreno. El formulario de
                registro rápido de visitas y la Ficha Familiar imprimible se
                integran en el módulo <code>features/campo</code> (HU-11).
              </p>
            </div>
            <div className="h-[440px]">
              <Map25D mode="campo" height="100%" />
            </div>
          </section>
        </RoleGuard>
      )}
    </AppShell>
  );
}
