import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { normalizePathname } from "../src/components/layout/navigation.ts";
import {
  canAccessRoute,
  extractUserRole,
  getPostLoginRoute,
} from "../src/features/auth/authHelpers.ts";
import {
  fetchActivePublicAlerts,
  fetchPublicFicha,
  updateFichaPreferences,
} from "../src/features/consulta/consultaApi.ts";
import {
  DEMO_PUBLIC_FICHAS,
  filterPublicZones,
  hasForbiddenPiiKeys,
  VERIFIED_PUBLIC_SUMMARY,
} from "../src/features/consulta/verifiedPublicData.ts";
import { VERIFIED_ZONAS_GEOJSON } from "../src/features/consulta/verifiedZonasGeoJson.ts";

describe("HU-08 Auth RBAC, Router & Ley 1581 Public Portal", () => {
  it("normaliza rutas limpias del shell SPA", () => {
    assert.equal(normalizePathname("/"), "/");
    assert.equal(normalizePathname("/consulta/"), "/consulta");
    assert.equal(normalizePathname("/zonas"), "/zonas");
    assert.equal(normalizePathname("/guia"), "/guia");
    assert.equal(normalizePathname("/ficha"), "/ficha");
    assert.equal(normalizePathname("/login?next=/gestion"), "/login");
    assert.equal(normalizePathname("/gestion"), "/gestion");
    assert.equal(normalizePathname("/campo"), "/campo");
    assert.equal(normalizePathname("/ruta-desconocida"), "/");
  });

  it("redirige y autoriza correctamente según rol better-auth", () => {
    assert.equal(extractUserRole({ role: "gestor_riesgo" }), "gestor_riesgo");
    assert.equal(
      extractUserRole({ role: "funcionario_campo" }),
      "funcionario_campo",
    );
    assert.equal(extractUserRole({ role: "ciudadano" }), null);

    assert.equal(getPostLoginRoute("gestor_riesgo"), "/gestion");
    assert.equal(getPostLoginRoute("funcionario_campo"), "/campo");

    assert.equal(canAccessRoute("gestor_riesgo", ["gestor_riesgo"]), true);
    assert.equal(canAccessRoute("funcionario_campo", ["gestor_riesgo"]), false);
    assert.equal(
      canAccessRoute("funcionario_campo", [
        "funcionario_campo",
        "gestor_riesgo",
      ]),
      true,
    );
  });

  it("cumple Ley 1581: cero llaves PII en resumen público, GeoJSON zonal y fichas", () => {
    assert.equal(hasForbiddenPiiKeys(VERIFIED_PUBLIC_SUMMARY), false);
    assert.equal(hasForbiddenPiiKeys(VERIFIED_ZONAS_GEOJSON), false);
    assert.equal(hasForbiddenPiiKeys(DEMO_PUBLIC_FICHAS), false);

    // Detecta inmediatamente si algún payload filtra datos prohibidos
    assert.equal(
      hasForbiddenPiiKeys({ zona: "ZI-01", telefono_enmascarado: "300***1234" }),
      true,
    );
    assert.equal(
      hasForbiddenPiiKeys({ nested: [{ id_inmueble: "INM-00001" }] }),
      true,
    );
    assert.equal(hasForbiddenPiiKeys({ grupo_sisben: "A1" }), true);
  });

  it("mantiene consistencia matemática 100% con validation_summary.json (910 inmuebles, 14 zonas)", () => {
    assert.equal(VERIFIED_PUBLIC_SUMMARY.zonas.length, 14);
    assert.equal(VERIFIED_ZONAS_GEOJSON.features.length, 35);

    const sumTotal = VERIFIED_PUBLIC_SUMMARY.zonas.reduce(
      (acc, z) => acc + z.total_inmuebles,
      0,
    );
    const sumCriticos = VERIFIED_PUBLIC_SUMMARY.zonas.reduce(
      (acc, z) => acc + z.conteos_por_nivel.CRITICO,
      0,
    );
    const sumAltos = VERIFIED_PUBLIC_SUMMARY.zonas.reduce(
      (acc, z) => acc + z.conteos_por_nivel.ALTO,
      0,
    );
    const sumModerados = VERIFIED_PUBLIC_SUMMARY.zonas.reduce(
      (acc, z) => acc + z.conteos_por_nivel.MODERADO,
      0,
    );
    const sumBajos = VERIFIED_PUBLIC_SUMMARY.zonas.reduce(
      (acc, z) => acc + z.conteos_por_nivel.BAJO,
      0,
    );

    assert.equal(sumTotal, 910);
    assert.equal(sumCriticos, 21);
    assert.equal(sumAltos, 51);
    assert.equal(sumModerados, 364);
    assert.equal(sumBajos, 474);
  });

  it("filtra zonas públicas por barrio y amenaza correctamente", () => {
    const sanIsidro = filterPublicZones(
      VERIFIED_PUBLIC_SUMMARY.zonas,
      "san isidro",
      "todas",
    );
    assert.equal(sanIsidro.length, 1);
    assert.equal(sanIsidro[0]?.id_zona, "ZI-01");

    const forestales = filterPublicZones(
      VERIFIED_PUBLIC_SUMMARY.zonas,
      "",
      "incendio_forestal",
    );
    assert.equal(forestales.length, 2);
  });

  it("conserva mayúsculas/minúsculas en ficha real, persiste en servidor y confirma con nueva consulta sin localStorage", async () => {
    const mixedCode = "AbC_9xYz-TokenReal";
    let serverAcepta = false;
    let serverCanal = "SMS";
    const calledUrls: string[] = [];

    const originalFetch = globalThis.fetch;
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      calledUrls.push(`${init?.method ?? "GET"} ${url}`);

      if (url === `/api/public/ficha/${encodeURIComponent(mixedCode)}` && (!init?.method || init.method === "GET")) {
        return new Response(
          JSON.stringify({
            ley_1581_sin_pii: true,
            barrio: "San Isidro",
            localidad: "Localidad Suroriente",
            id_zona: "ZI-01",
            nombre_zona: "Inundación San Isidro - La Esperanza",
            tipo_amenaza: "inundacion",
            semaforo: "NARANJA",
            nivel_riesgo: "ALTO",
            puntaje_riesgo: 76,
            medida_recomendada: "MITIGAR",
            que_hacer: ["Revisar desagües."],
            canal_contacto_preferido: serverCanal,
            acepta_notificaciones: serverAcepta,
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }

      if (
        url === `/api/public/ficha/${encodeURIComponent(mixedCode)}/preferences` &&
        init?.method === "PATCH"
      ) {
        const body = JSON.parse(String(init.body)) as {
          acepta_notificaciones: boolean;
          canal_contacto_preferido: string;
        };
        serverAcepta = body.acepta_notificaciones;
        serverCanal = body.canal_contacto_preferido;
        return new Response(
          JSON.stringify({
            acepta_notificaciones: serverAcepta,
            canal_contacto_preferido: serverCanal,
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }

      if (url === "/api/public/alerts") {
        return new Response(JSON.stringify({ alertas_activas: [] }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }

      return new Response(JSON.stringify({ error: "Not found" }), { status: 404 });
    }) as typeof fetch;

    try {
      const initial = await fetchPublicFicha(mixedCode);
      assert.equal(initial.source, "api");
      assert.equal(initial.ficha.ficha_codigo, mixedCode);
      assert.equal(initial.ficha.acepta_notificaciones, false);

      await updateFichaPreferences(mixedCode, {
        acepta_notificaciones: true,
        canal_contacto_preferido: "WhatsApp",
      });

      const confirmed = await fetchPublicFicha(mixedCode);
      assert.equal(confirmed.ficha.acepta_notificaciones, true);
      assert.equal(confirmed.ficha.canal_contacto_preferido, "WhatsApp");
      assert.ok(calledUrls.includes(`GET /api/public/ficha/${mixedCode}`));
      assert.ok(calledUrls.includes(`PATCH /api/public/ficha/${mixedCode}/preferences`));

      const alertsOk = await fetchActivePublicAlerts();
      assert.deepEqual(alertsOk, { alerts: [], status: "ok" });
    } finally {
      globalThis.fetch = originalFetch;
    }

    // Verifica distinción explícita cuando /api/public/alerts no responde
    globalThis.fetch = (async () =>
      new Response(JSON.stringify({ error: "Not found" }), {
        status: 404,
      })) as typeof fetch;
    try {
      const alertsDown = await fetchActivePublicAlerts();
      assert.deepEqual(alertsDown, { alerts: [], status: "unavailable" });
    } finally {
      globalThis.fetch = originalFetch;
    }
  });
});
