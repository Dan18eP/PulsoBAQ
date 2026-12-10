import { useMemo, useState } from "react";
import { AppShell } from "./components/layout/AppShell";
import type { ConsultaSectionId } from "./components/layout/BottomNav";
import { useNavigation } from "./components/layout/navigation";
import { LoginPage } from "./features/auth/LoginPage";
import { RoleGuard } from "./features/auth/RoleGuard";
import { ConsultaPage } from "./features/consulta/ConsultaPage";
import { GestionPage } from "./features/gestion/GestionPage";
import { CampoPage } from "./features/campo/CampoPage";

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
          allowedRoles={["funcionario_campo"]}
          routeName="/campo (Operación en Terreno)"
          onNavigate={navigate}
        >
          <CampoPage />
        </RoleGuard>
      )}
    </AppShell>
  );
}
