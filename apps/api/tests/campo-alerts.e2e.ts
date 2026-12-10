import assert from "node:assert/strict";
import { resolve } from "node:path";
import test from "node:test";
import dotenv from "dotenv";
import { eq, sql } from "drizzle-orm";

dotenv.config({ path: resolve(process.cwd(), "../../.env") });

import { createApp } from "../src/app.js";
import { inmueblesRiskService } from "../src/application/risk/inmuebles-service.js";
import { db, pool } from "../src/infrastructure/db/index.js";
import { env } from "../src/infrastructure/config/env.js";
import {
  inmuebles,
  notificacionesLog,
  visitasCampo,
} from "../src/infrastructure/db/schema.js";

async function loginAs(
  app: ReturnType<typeof createApp>,
  email: string,
  password: string,
): Promise<string> {
  const res = await app.request("/api/auth/sign-in/email", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  assert.equal(res.status, 200, `Login fallido para ${email}`);
  const cookieHeader = res.headers.get("set-cookie");
  assert.ok(cookieHeader);
  return cookieHeader.split(";")[0];
}

test("E2E HU-07 contra PostgreSQL: visitas /campo con recalculo en vivo, lluvia vs umbral y campana Ley 1581", async () => {
  assert.equal(env.smsTestRecipient.trim(), "", "El E2E debe simular SMS, sin destinatario configurado");
  const app = createApp();

  const campoCookie = await loginAs(
    app,
    process.env.SEED_CAMPO_EMAIL ?? "campo@pulsobq.gov.co",
    process.env.SEED_CAMPO_PASSWORD ?? "PulsoCampo2026!",
  );
  const gestorCookie = await loginAs(
    app,
    process.env.SEED_GESTOR_EMAIL ?? "gestor@pulsobq.gov.co",
    process.env.SEED_GESTOR_PASSWORD ?? "PulsoGestion2026!",
  );

  // 1. RBAC: funcionario_campo NO puede entrar a /api/gestion/alerts/rain
  const forbiddenAlerts = await app.request("/api/gestion/alerts/rain", {
    headers: { cookie: campoCookie },
  });
  assert.equal(forbiddenAlerts.status, 403);
  const forbiddenCampo = await app.request("/api/campo/visitas", {
    headers: { cookie: gestorCookie },
  });
  assert.equal(forbiddenCampo.status, 403);

  // 2. GET /api/campo/visitas: 30 obras 2026 sin visita primero
  const campoRes = await app.request("/api/campo/visitas?pageSize=35", {
    headers: { cookie: campoCookie },
  });
  assert.equal(campoRes.status, 200);
  const campoBody = (await campoRes.json()) as {
    pendientes_2026_sin_visita: number;
    items: Array<{
      id_inmueble: string;
      anio_construccion_aprox: number | null;
      sin_visita_tecnica: boolean;
      estado_estructural: string;
      puntaje_riesgo: number;
    }>;
  };
  assert.equal(campoBody.pendientes_2026_sin_visita, 30);
  assert.ok(
    campoBody.items
      .slice(0, 30)
      .every(
        (i) => i.anio_construccion_aprox === 2026 && i.sin_visita_tecnica === true,
      ),
  );

  // 3. POST /api/campo/visitas: persiste visita y recalcula riesgo en vivo (restaurando al final)
  const target = campoBody.items[0];
  const [originalRow] = await db
    .select()
    .from(inmuebles)
    .where(eq(inmuebles.idInmueble, target.id_inmueble))
    .limit(1);

  let createdVisitaId: number | null = null;
  let createdLogId: number | null = null;

  try {
    const postVisitaRes = await app.request("/api/campo/visitas", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        cookie: campoCookie,
      },
      body: JSON.stringify({
        id_inmueble: target.id_inmueble,
        estado_estructural_reportado: "Malo",
        es_obra_nueva_2026: true,
        observaciones: "Verificacion E2E HU-07",
      }),
    });
    assert.equal(postVisitaRes.status, 201);
    const postBody = (await postVisitaRes.json()) as {
      visita: { id: number };
      inmueble_actualizado: {
        estado_estructural: string;
        sin_visita_tecnica: boolean;
      };
      total_recalculados: number;
    };
    createdVisitaId = postBody.visita.id;
    assert.equal(postBody.inmueble_actualizado.estado_estructural, "Malo");
    assert.equal(postBody.inmueble_actualizado.sin_visita_tecnica, false);
    assert.equal(postBody.total_recalculados, 910);

    // 4. GET /api/gestion/alerts/rain: cruza lluvia_horaria (2880) vs umbral_lluvia_mm_h
    const rainRes = await app.request("/api/gestion/alerts/rain", {
      headers: { cookie: gestorCookie },
    });
    assert.equal(rainRes.status, 200);
    const rainBody = (await rainRes.json()) as {
      alerts: Array<{
        id_zona: string;
        lluvia_mm: number;
        umbral_lluvia_mm_h: number;
        hogares_habilitados_ley1581: number;
        hogares_zona_total: number;
      }>;
    };
    assert.ok(rainBody.alerts.length > 0);
    for (const a of rainBody.alerts) {
      assert.ok(a.lluvia_mm > a.umbral_lluvia_mm_h);
      assert.ok(a.hogares_habilitados_ley1581 <= a.hogares_zona_total);
    }

    // Verificar conteo ciudad de acepta_notificaciones = true (992/1220)
    const [{ habilitados, total }] = (
      await db.execute(
        sql`SELECT count(*) FILTER (WHERE acepta_notificaciones = true)::int AS habilitados, count(*)::int AS total FROM hogares`,
      )
    ).rows as Array<{ habilitados: number; total: number }>;
    assert.equal(total, 1220);
    assert.equal(habilitados, 992);

    // 5. POST /api/gestion/alerts/dispatch: filtra acepta_notificaciones=true y registra bitacora
    const targetZona = rainBody.alerts[0].id_zona;
    const dispatchRes = await app.request("/api/gestion/alerts/dispatch", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        cookie: gestorCookie,
      },
      body: JSON.stringify({
        id_zona: targetZona,
        canal: "SMS",
        mensaje: "Alerta preventiva E2E HU-07",
        destinatario_prueba: "+57 300***0000",
      }),
    });
    assert.equal(dispatchRes.status, 201);
    const dispatchBody = (await dispatchRes.json()) as {
      id_campana: string;
      hogares_zona_total: number;
      hogares_notificados: number;
      hogares_elegibles: number;
      sms_prueba_aceptados: number;
      hogares_excluidos: number;
      solo_acepta_notificaciones_true: boolean;
      estado: string;
    };
    assert.equal(dispatchBody.solo_acepta_notificaciones_true, true);
    assert.equal(
      dispatchBody.hogares_elegibles + dispatchBody.hogares_excluidos,
      dispatchBody.hogares_zona_total,
    );
    assert.equal(dispatchBody.estado, "SIMULADO_AUDITADO");
    assert.equal(dispatchBody.hogares_notificados, 0);
    assert.equal(dispatchBody.sms_prueba_aceptados, 0);
    createdLogId = Number.parseInt(
      dispatchBody.id_campana.replace("CMP-", ""),
      10,
    );
  } finally {
    if (createdVisitaId !== null) {
      await db.delete(visitasCampo).where(eq(visitasCampo.id, createdVisitaId));
    }
    if (createdLogId !== null && !Number.isNaN(createdLogId)) {
      await db
        .delete(notificacionesLog)
        .where(eq(notificacionesLog.id, createdLogId));
    }
    if (originalRow) {
      await db
        .update(inmuebles)
        .set({
          estadoEstructural: originalRow.estadoEstructural,
          fechaUltimaVisita: originalRow.fechaUltimaVisita,
          sinVisitaTecnica: originalRow.sinVisitaTecnica,
          anioConstruccionAprox: originalRow.anioConstruccionAprox,
        })
        .where(eq(inmuebles.idInmueble, originalRow.idInmueble));
      await inmueblesRiskService.recalculateAllInmueblesRisk();
    }
    await pool.end();
  }
});
