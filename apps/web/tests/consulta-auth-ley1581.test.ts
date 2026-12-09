import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { normalizePathname } from "../src/components/layout/navigation.ts";
import {
  canAccessRoute,
  extractUserRole,
  getPostLoginRoute,
} from "../src/features/auth/authHelpers.ts";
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
});
