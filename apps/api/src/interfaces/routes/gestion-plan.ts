import { Hono } from "hono";
import {
  gestionPlanService,
  type GestionPlanService,
} from "../../application/plan/plan-service.js";
import type { SimulationMode } from "../../domain/plan/types.js";
import {
  requireRole,
  type AppVariables,
} from "../../infrastructure/auth/middleware.js";

const VALID_MODES = new Set<SimulationMode>([
  "plan_completo",
  "fase_48h",
  "fase_estructural",
  "zonas_seleccionadas",
]);

export function createGestionPlanRoutes(
  service: GestionPlanService = gestionPlanService,
) {
  const router = new Hono<{ Variables: AppVariables }>();

  router.use("/api/gestion/*", requireRole("gestor_riesgo"));

  router.get("/api/gestion/zones/plan", async (c) => {
    const result = await service.getZonesPlan();
    return c.json(result);
  });

  router.post("/api/gestion/plan/simulate", async (c) => {
    let body: {
      modo?: string;
      zonas_activas?: unknown;
      zonas_seleccionadas?: unknown;
    };

    try {
      body = await c.req.json();
    } catch {
      return c.json({ error: "Payload JSON inválido" }, 400);
    }

    const modo = body.modo as SimulationMode | undefined;
    if (!modo || !VALID_MODES.has(modo)) {
      return c.json(
        {
          error:
            "modo inválido. Usa: plan_completo, fase_48h, fase_estructural o zonas_seleccionadas.",
        },
        400,
      );
    }

    const rawZonas = Array.isArray(body.zonas_activas)
      ? body.zonas_activas
      : Array.isArray(body.zonas_seleccionadas)
        ? body.zonas_seleccionadas
        : [];
    const zonasActivas = rawZonas.filter(
      (z): z is string => typeof z === "string" && z.trim().length > 0,
    );

    const result = await service.simulatePlan(modo, zonasActivas);
    return c.json(result);
  });

  router.get("/api/gestion/audit-quality", async (c) => {
    const report = await service.getAuditQualityReport();
    if (!report) {
      return c.json(
        {
          error:
            "Reporte de auditoría ETL no encontrado en PostgreSQL. Ejecuta seed_postgres.py.",
        },
        404,
      );
    }
    return c.json(report);
  });

  return router;
}
