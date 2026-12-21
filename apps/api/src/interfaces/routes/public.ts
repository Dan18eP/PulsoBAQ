import { Hono } from "hono";
import { eq, sql } from "drizzle-orm";
import { db } from "../../infrastructure/db/index.js";
import { hogares } from "../../infrastructure/db/schema.js";
import {
  publicPortalService,
  type PublicPortalService,
} from "../../application/plan/public-service.js";
import type { AppVariables } from "../../infrastructure/auth/middleware.js";

export function createPublicRoutes(
  service: PublicPortalService = publicPortalService,
) {
  const router = new Hono<{ Variables: AppVariables }>();

  router.get("/api/public/alerts", async (c) => {
    c.header("Cache-Control", "no-store");
    const { rows } = await db.execute(sql`
      WITH latest AS (
        SELECT DISTINCT ON (id_estacion) id_estacion, fecha_hora, lluvia_mm
        FROM lluvia_horaria
        WHERE fecha_hora > to_char(now() AT TIME ZONE 'America/Bogota' - interval '1 hour', 'YYYY-MM-DD HH24:MI')
          AND fecha_hora <= to_char(now() AT TIME ZONE 'America/Bogota', 'YYYY-MM-DD HH24:MI')
        ORDER BY id_estacion, fecha_hora DESC, id DESC
      )
      SELECT concat(latest.id_estacion, ':', zona.id_zona, ':', latest.fecha_hora) AS id_alerta,
        zona.id_zona, zona.nombre_zona, estacion.nombre AS nombre_estacion,
        latest.fecha_hora, latest.lluvia_mm, zona.umbral_lluvia_mm_h,
        CASE WHEN latest.lluvia_mm - zona.umbral_lluvia_mm_h >= 10
          OR latest.lluvia_mm >= zona.umbral_lluvia_mm_h * 1.3
          THEN 'ALERTA_ROJA' ELSE 'ALERTA_NARANJA' END AS severidad
      FROM zonas_amenaza AS zona
      LEFT JOIN estaciones_lluvia AS estacion ON estacion.zonas_cubiertas_json ? zona.id_zona
      LEFT JOIN latest ON latest.id_estacion = estacion.id_estacion
      WHERE zona.umbral_lluvia_mm_h IS NOT NULL
      ORDER BY zona.id_zona, latest.fecha_hora DESC
    `);
    const covered = new Set(rows.filter((row) => row.fecha_hora !== null).map((row) => row.id_zona));
    if (!covered.size || rows.some((row) => !covered.has(row.id_zona))) {
      return c.json({ error: "Monitoreo de lluvia no disponible." }, 503);
    }
    return c.json({
      alertas_activas: rows
        .filter((row) => row.fecha_hora !== null && Number(row.lluvia_mm) > Number(row.umbral_lluvia_mm_h))
        .map((row) => ({
          ...row,
          recomendacion_publica: "Evita cruzar arroyos y sigue las indicaciones de las autoridades.",
        })),
    });
  });

  router.patch("/api/public/ficha/:codigo/preferences", async (c) => {
    c.header("Cache-Control", "no-store");
    if (!/^application\/json(?:\s*;|$)/i.test(c.req.header("Content-Type") ?? "")) {
      return c.json({ error: "Se requiere application/json." }, 415);
    }
    const body = await c.req.json().catch(() => null);
    if (typeof body?.acepta_notificaciones !== "boolean" ||
      !["WhatsApp", "SMS", "Llamada", "Visita presencial"].includes(body?.canal_contacto_preferido)) {
      return c.json({ error: "Preferencias inválidas." }, 400);
    }
    const [updated] = await db.update(hogares).set({
      aceptaNotificaciones: body.acepta_notificaciones,
      canalContactoPreferido: body.canal_contacto_preferido,
    }).where(eq(hogares.fichaCodigo, c.req.param("codigo"))).returning({
      acepta_notificaciones: hogares.aceptaNotificaciones,
      canal_contacto_preferido: hogares.canalContactoPreferido,
    });
    if (!updated) return c.json({ error: "Código de ficha no encontrado." }, 404);
    return c.json(updated);
  });

  router.get("/api/public/summary", async (c) => {
    const summary = await service.getPublicSummary();
    return c.json(summary);
  });

  router.get("/api/public/ficha/:codigo", async (c) => {
    c.header("Cache-Control", "no-store");
    const codigo = c.req.param("codigo");
    const ficha = await service.getPublicFichaByCodigo(codigo);

    if (!ficha) {
      return c.json(
        { error: "Código de ficha no encontrado." },
        404,
      );
    }

    return c.json(ficha);
  });

  return router;
}
