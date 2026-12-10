import type {
  Inmueble25DCollection,
  Inmueble25DFeature,
  NivelAmenaza,
  OfficialMeasure,
  TipoAmenaza,
} from "../../components/map/types";
import type { InmueblePriorizadoDto } from "./types";

interface RawPolygonGeometry {
  type: "Polygon" | "MultiPolygon";
  coordinates: number[][][] | number[][][][];
}

function isValidPolygonGeometry(geom: unknown): geom is RawPolygonGeometry {
  if (!geom || typeof geom !== "object") return false;
  const g = geom as { type?: unknown; coordinates?: unknown };
  return (
    (g.type === "Polygon" || g.type === "MultiPolygon") &&
    Array.isArray(g.coordinates)
  );
}

/**
 * Construye una huella rectangular WGS84 proporcional a `area_construida_m2 / num_pisos`
 * si el registro en BD aún no trae `geometry_geojson` precalculado.
 */
function buildFootprintPolygon(
  lat: number,
  lng: number,
  areaConstruidaM2: number,
  numPisos: number,
): { type: "Polygon"; coordinates: number[][][] } {
  const footprintM2 = Math.max(24, areaConstruidaM2 / Math.max(1, numPisos));
  const halfSideM = Math.sqrt(footprintM2) / 2;
  const dLat = halfSideM / 110_574;
  const dLng = halfSideM / (111_320 * Math.cos((lat * Math.PI) / 180));

  return {
    type: "Polygon",
    coordinates: [
      [
        [lng - dLng, lat - dLat],
        [lng + dLng, lat - dLat],
        [lng + dLng, lat + dLat],
        [lng - dLng, lat + dLat],
        [lng - dLng, lat - dLat],
      ],
    ],
  };
}

export function normalizeThreat(tipo: string): TipoAmenaza {
  if (
    tipo === "inundacion" ||
    tipo === "deslizamiento" ||
    tipo === "incendio_forestal"
  ) {
    return tipo;
  }
  return "inundacion";
}

function normalizeNivelAmenaza(nivel: string): NivelAmenaza {
  const clean = nivel.trim().toLowerCase();
  if (clean === "alta" || clean === "media" || clean === "baja") {
    return clean;
  }
  return "media";
}

export function buildInmuebleMapGeoJson(baseItems: readonly InmueblePriorizadoDto[]): Inmueble25DCollection {
  const features: Inmueble25DFeature[] = baseItems.map((item) => {
    const geometry = isValidPolygonGeometry(item.geometry_geojson)
      ? (item.geometry_geojson as Inmueble25DFeature["geometry"])
      : buildFootprintPolygon(
          item.latitud,
          item.longitud,
          item.area_construida_m2,
          item.num_pisos,
        );

    const altura = Math.max(3.2, Number((item.num_pisos * 3.2).toFixed(1)));

    return {
      type: "Feature",
      id: item.id_inmueble,
      properties: {
        id_inmueble: item.id_inmueble,
        id_zona: item.id_zona,
        barrio: item.barrio,
        localidad: item.localidad,
        tipo_amenaza: normalizeThreat(item.tipo_amenaza),
        nivel_amenaza: normalizeNivelAmenaza(item.nivel_amenaza),
        altura,
        num_pisos: item.num_pisos,
        anio_construccion_aprox: item.anio_construccion_aprox ?? undefined,
        construccion_nueva_2026: item.construccion_nueva_2026,
        sin_visita_tecnica: item.sin_visita_tecnica,
        tipo_ocupacion: item.tipo_ocupacion,
        estado_estructural: item.estado_estructural,
        material_predominante: item.material_predominante,
        num_hogares: item.num_hogares,
        num_personas: item.num_personas,
        personas_vulnerables: item.personas_vulnerables,
        score_amenaza: item.score_amenaza,
        vuln_fisica: item.vuln_fisica,
        vuln_social: item.vuln_social,
        exposicion_factor: item.exposicion_factor,
        puntaje_riesgo: item.puntaje_riesgo,
        nivel_riesgo: item.nivel_riesgo,
        medida_recomendada: item.medida_recomendada as OfficialMeasure,
        posicion_priorizacion: item.posicion_priorizacion,
      },
      geometry,
    };
  });

  return {
    type: "FeatureCollection",
    features,
  };
}
