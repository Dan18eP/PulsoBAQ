import { Hono } from "hono";
import {
  inmueblesRiskService,
  type InmueblesRiskService,
} from "../../application/risk/inmuebles-service.js";
import {
  requireRole,
  type AppVariables,
} from "../../infrastructure/auth/middleware.js";

function parseBooleanFlag(value: string | undefined): boolean {
  if (!value) return false;
  const normalized = value.trim().toLowerCase();
  return normalized === "true" || normalized === "1" || normalized === "si";
}

function parsePositiveInt(
  value: string | undefined,
  fallback: number,
): number {
  if (!value) return fallback;
  const parsed = Number.parseInt(value, 10);
  if (Number.isNaN(parsed) || parsed < 1) return fallback;
  return parsed;
}

export function createGestionInmueblesRoutes(
  service: InmueblesRiskService = inmueblesRiskService,
) {
  const router = new Hono<{ Variables: AppVariables }>();

  router.use("/api/gestion/*", requireRole("gestor_riesgo"));

  router.get("/api/gestion/inmuebles", async (c) => {
    const localidad = c.req.query("localidad")?.trim() || undefined;
    const barrio = c.req.query("barrio")?.trim() || undefined;
    const idZona = c.req.query("id_zona")?.trim() || undefined;
    const tipoAmenaza = c.req.query("tipo_amenaza")?.trim() || undefined;
    const nivelRiesgo = c.req.query("nivel_riesgo")?.trim() || undefined;
    const solo2026SinVisita = parseBooleanFlag(
      c.req.query("solo_2026_sin_visita"),
    );
    const page = parsePositiveInt(c.req.query("page"), 1);
    const pageSize = parsePositiveInt(c.req.query("pageSize"), 50);

    const result = await service.listPrioritizedInmuebles({
      localidad,
      barrio,
      idZona,
      tipoAmenaza,
      nivelRiesgo,
      solo2026SinVisita,
      page,
      pageSize,
    });

    return c.json(result);
  });

  router.get("/api/gestion/inmuebles/:id", async (c) => {
    const idInmueble = c.req.param("id");
    const detail = await service.getInmuebleById(idInmueble);

    if (!detail) {
      return c.json({ error: "Inmueble no encontrado" }, 404);
    }

    return c.json(detail);
  });

  router.get("/api/gestion/export/prioritization.csv", async (c) => {
    const csv = await service.exportPrioritizationCsv();

    return new Response(csv, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": 'attachment; filename="prioritization.csv"',
      },
    });
  });

  return router;
}
