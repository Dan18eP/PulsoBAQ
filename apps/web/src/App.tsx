import { lazy, Suspense, useEffect, useMemo, useState } from "react";
import { AppShell } from "./components/layout/AppShell";
import { useNavigation } from "./components/layout/navigation";
import { LoginPage } from "./features/auth/LoginPage";
import { RoleGuard } from "./features/auth/RoleGuard";
import { extractUserRole, getPostLoginRoute } from "./features/auth/authHelpers";
import { useSession } from "./lib/auth-client";
import { HomePage } from "./features/home/HomePage";
import { ConsultaPage } from "./features/consulta/ConsultaPage";
import {
  fetchActivePublicAlerts,
  type PublicAlertsFetchResult,
} from "./features/consulta/consultaApi";
import { JoinVigia, EnrollVigia } from "./features/vigia/VigiaForms";
const GestionPage = lazy(() => import('./features/gestion/GestionPage').then(m => ({ default: m.GestionPage })));
const VigiaPage = lazy(() => import('./features/vigia/VigiaPage').then(m => ({ default: m.VigiaPage })));
const CampoPage = lazy(() => import('./features/campo/CampoPage').then(m => ({ default: m.CampoPage })));
const FamiliaPage = lazy(() => import('./features/familia/FamiliaPage').then(m => ({ default: m.FamiliaPage })));
const PrediccionPage = lazy(() => import('./features/prediccion/PrediccionPage').then(m => ({ default: m.PrediccionPage })));

export default function App() {
  const { pathname, search, isPublicPortal, navigate } = useNavigation();
  const { data: sessionData, isPending: isSessionPending } = useSession();
  const isAuthenticated = Boolean(sessionData?.user);
  const [focusedZonaId, setFocusedZonaId] = useState<string | null>(null);
  const [alertsResult, setAlertsResult] = useState<PublicAlertsFetchResult>({
    alerts: [],
    status: "ok",
  });

  useEffect(() => {
    if (isSessionPending) return;
    if (!isAuthenticated && ["/gestion", "/campo", "/vigia"].includes(pathname)) {
      navigate("/login", { replace: true });
      return;
    }
    if (isAuthenticated && pathname === "/login") {
      const role = extractUserRole(sessionData?.user);
      navigate(getPostLoginRoute(role), { replace: true });
    }
  }, [isSessionPending, isAuthenticated, pathname, sessionData, navigate]);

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

  if (pathname === "/") {
    return <HomePage onNavigate={navigate} />;
  }

  if (pathname === "/login") {
    return <LoginPage onNavigate={navigate} />;
  }

  return (
    <AppShell
      pathname={pathname}
      onNavigate={navigate}
      activeAlertsCount={alertsResult.alerts.length}
      alertsStatus={alertsResult.status}
      onClickAlertsBell={handleClickAlertsBell}
    >
      <Suspense fallback={<p role="status" className="p-6">Cargando vista autorizada…</p>}>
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

      {pathname === "/familia" && <FamiliaPage initialCodigo={fichaFromQuery} onNavigate={navigate} />}
      {pathname === "/prediccion" && <PrediccionPage onNavigate={navigate} />}

      {pathname === "/vigia/unete" && <JoinVigia onNavigate={navigate} />}
      {pathname === "/vigia/alta" && <EnrollVigia onNavigate={navigate} />}
      {pathname === "/vigia" && (
        <RoleGuard allowedRoles={["colaborador_vigia"]} routeName="Mis vigías" onNavigate={navigate}>
          <VigiaPage />
        </RoleGuard>
      )}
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
          allowedRoles={["funcionario_campo"]}
          routeName="/campo (Operación en Terreno)"
          onNavigate={navigate}
        >
          <CampoPage />
        </RoleGuard>
      )}
      </Suspense>
    </AppShell>
  );
}
