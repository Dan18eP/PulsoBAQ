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
import { filterFeaturesInBounds } from "../src/components/map/geoFilter.ts";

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

  it("incluye arbolado 2.5D únicamente en parques reales de Barranquilla", () => {
    assert.equal(BARRANQUILLA_VEGETATION_GEOJSON.type, "FeatureCollection");
    assert.ok(BARRANQUILLA_VEGETATION_GEOJSON.features.length >= 10);
    const layers = new Set(
      BARRANQUILLA_VEGETATION_GEOJSON.features.map((f) => f.properties.capa),
    );
    assert.ok(layers.has("parque_base"));
    assert.ok(layers.has("tronco"));
    assert.ok(layers.has("copa_baja"));
    assert.ok(layers.has("copa_media"));
    assert.ok(layers.has("copa_alta"));
    for (const feat of BARRANQUILLA_VEGETATION_GEOJSON.features) {
      assert.equal(feat.geometry.type, "Polygon");
      assert.ok(feat.geometry.coordinates[0].length >= 4);
      const [lon, lat] = feat.geometry.coordinates[0][0];
      // Barranquilla continental: nunca fuera del casco urbano.
      assert.ok(lon > -74.9 && lon < -74.7);
      assert.ok(lat > 10.9 && lat < 11.07);
    }
    assert.ok(
      BARRANQUILLA_VEGETATION_GEOJSON.features.some((f) =>
        f.properties.nombre.includes("Parque Surí Salcedo"),
      ),
    );
  });

  it("ejecuta viewport culling estricto sobre el arbolado", () => {
    const tightBounds = {
      west: -74.806,
      south: 10.992,
      east: -74.802,
      north: 10.996,
    };
    const visible = filterFeaturesInBounds(
      BARRANQUILLA_VEGETATION_GEOJSON,
      tightBounds,
    );
    assert.ok(visible.features.length > 0);
    assert.ok(
      visible.features.length < BARRANQUILLA_VEGETATION_GEOJSON.features.length,
    );
    assert.ok(
      visible.features.some((f) =>
        f.properties.nombre.includes("Parque Surí Salcedo"),
      ),
    );
  });
});
