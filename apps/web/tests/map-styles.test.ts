import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  buildInmueblesFilter,
  buildZonasFilter,
  createOfflineBarranquillaStyle,
  getRiskColorFromScore,
  getRiskLevelFromScore,
  RISK_COLORS,
} from "../src/components/map/styles.ts";
import { BARRANQUILLA_VEGETATION_GEOJSON } from "../src/components/map/vegetationGeoJson.ts";
import {
  BARRANQUILLA_CITY_DETAILS_GEOJSON,
  filterFeaturesInBounds,
} from "../src/components/map/cityDetailsGeoJson.ts";

describe("Map25D styles, filters & 2.5D vegetation", () => {
  it("clasifica correctamente los rangos oficiales 0-100", () => {
    assert.equal(getRiskLevelFromScore(0), "BAJO");
    assert.equal(getRiskLevelFromScore(39), "BAJO");
    assert.equal(getRiskLevelFromScore(40), "MODERADO");
    assert.equal(getRiskLevelFromScore(69), "MODERADO");
    assert.equal(getRiskLevelFromScore(70), "ALTO");
    assert.equal(getRiskLevelFromScore(84), "ALTO");
    assert.equal(getRiskLevelFromScore(85), "CRITICO");
    assert.equal(getRiskLevelFromScore(100), "CRITICO");

    assert.equal(getRiskColorFromScore(25), RISK_COLORS.BAJO);
    assert.equal(getRiskColorFromScore(55), RISK_COLORS.MODERADO);
    assert.equal(getRiskColorFromScore(75), RISK_COLORS.ALTO);
    assert.equal(getRiskColorFromScore(92), RISK_COLORS.CRITICO);
  });

  it("construye filtros de zonas y cauces respetando filtros activos", () => {
    const basic = buildZonasFilter(undefined, "zona");
    assert.deepEqual(basic, ["==", ["get", "elemento"], "zona"]);

    const filtered = buildZonasFilter(
      { localidad: "Localidad Suroriente", tipoAmenaza: "inundacion", idZona: "ZI-01" },
      "cauce",
    );
    assert.deepEqual(filtered, [
      "all",
      ["==", ["get", "elemento"], "cauce"],
      ["==", ["get", "localidad"], "Localidad Suroriente"],
      ["==", ["get", "id_zona"], "ZI-01"],
      ["==", ["get", "tipo_amenaza"], "inundacion"],
    ]);
  });

  it("construye filtros de inmuebles incluyendo obras 2026 sin visita", () => {
    assert.equal(buildInmueblesFilter(undefined, "gestion"), undefined);

    const obrasFilter = buildInmueblesFilter({ soloObras2026SinVisita: true }, "campo");
    assert.deepEqual(obrasFilter, [
      "all",
      ["==", ["get", "construccion_nueva_2026"], true],
      ["==", ["get", "sin_visita_tecnica"], true],
    ]);
  });

  it("genera estilo offline válido sin capas de semáforos ni tráfico", () => {
    const darkStyle = createOfflineBarranquillaStyle(true);
    assert.equal(darkStyle.version, 8);
    assert.ok(darkStyle.sources["offline-magdalena"]);
    assert.equal(darkStyle.layers.length, 2);
  });

  it("incluye cobertura vegetal 2.5D válida para evitar zonas blancas planas", () => {
    assert.equal(BARRANQUILLA_VEGETATION_GEOJSON.type, "FeatureCollection");
    assert.ok(BARRANQUILLA_VEGETATION_GEOJSON.features.length >= 10);
    for (const feat of BARRANQUILLA_VEGETATION_GEOJSON.features) {
      assert.equal(feat.geometry.type, "Polygon");
      assert.ok(feat.properties.altura_m > 0);
    }
  });

  it("incluye ríos, piscinas, estructuras públicas y postes y ejecuta viewport culling estricto", () => {
    const kinds = new Set(
      BARRANQUILLA_CITY_DETAILS_GEOJSON.features.map((f) => f.properties.tipo),
    );
    assert.ok(kinds.has("rio"));
    assert.ok(kinds.has("piscina_agua") && kinds.has("piscina_borde"));
    assert.ok(kinds.has("clinica") && kinds.has("cerca_linea") && kinds.has("banca_asiento"));
    assert.ok(kinds.has("estructura_publica"));
    assert.ok(kinds.has("poste"));

    // Viewport pequeño centrado en Paseo Bolívar (solo debe devolver lo visible ahí)
    const tightBounds = {
      west: -74.782,
      south: 10.978,
      east: -74.777,
      north: 10.982,
    };
    const visible = filterFeaturesInBounds(
      BARRANQUILLA_CITY_DETAILS_GEOJSON,
      tightBounds,
    );
    assert.ok(visible.features.length > 0);
    assert.ok(
      visible.features.length < BARRANQUILLA_CITY_DETAILS_GEOJSON.features.length,
    );
    assert.ok(
      visible.features.some((f) => f.properties.id === "pub-alcaldia-paseo-bolivar"),
    );
    assert.equal(
      visible.features.some((f) => f.properties.id === "pub-estadio-metropolitano"),
      false,
    );
  });
});
