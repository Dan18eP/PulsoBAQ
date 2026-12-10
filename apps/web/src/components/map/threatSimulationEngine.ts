import { computeFeatureCenter } from "./geoFilter.ts";
import type {
  GeoJSONFeature,
  GeoJSONFeatureCollection,
  GeoJSONLineString,
  GeoJSONPolygon,
  SimulatorIntensity,
  TipoAmenaza,
  ZonaAmenazaCollection,
  ZonaAmenazaProperties,
} from "./types.ts";

export interface AffectedBuildingProperties {
  id: string;
  id_zona: string;
  nombre_zona: string;
  localidad: string;
  barrios: string;
  tipo_amenaza: TipoAmenaza;
  umbral_lluvia_mm_h: number | null;
  intensidad: number;
  rango_label: "Leve" | "Moderado" | "Severo" | "Crítico";
  altura_m: number;
  resumen_fisico: string;
}

export interface DisasterEffectProperties {
  id: string;
  id_zona: string;
  nombre_zona: string;
  localidad: string;
  barrios: string;
  tipo_amenaza: TipoAmenaza;
  umbral_lluvia_mm_h: number | null;
  capa:
    | "agua_nucleo"
    | "agua_expansion"
    | "onda_agua"
    | "fuego_base"
    | "fuego_medio"
    | "fuego_nucleo"
    | "humo_techo"
    | "bache_borde"
    | "bache_talud"
    | "bache_fondo"
    | "grieta_tierra";
  base_m: number;
  altura_m: number;
  color: string;
  rango_label: string;
  resumen_fisico: string;
}

export type AffectedBuildingCollection = GeoJSONFeatureCollection<
  GeoJSONPolygon,
  AffectedBuildingProperties
>;
export type DisasterEffectCollection = GeoJSONFeatureCollection<
  GeoJSONPolygon | GeoJSONLineString,
  DisasterEffectProperties
>;

export interface ThreatSimulationScene {
  affectedBuildings: AffectedBuildingCollection;
  floodPolygons: DisasterEffectCollection;
  floodRipples: DisasterEffectCollection;
  fireVolumes: DisasterEffectCollection;
  landslidePits: DisasterEffectCollection;
  landslideCracks: DisasterEffectCollection;
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function rectPoly(
  lon: number,
  lat: number,
  halfW: number,
  halfH: number,
  angleRad = 0,
): GeoJSONPolygon {
  const cos = Math.cos(angleRad);
  const sin = Math.sin(angleRad);
  const corners: Array<[number, number]> = [
    [-halfW, -halfH],
    [halfW, -halfH],
    [halfW, halfH],
    [-halfW, halfH],
    [-halfW, -halfH],
  ];
  return {
    type: "Polygon",
    coordinates: [
      corners.map(([dx, dy]) => [
        Number((lon + dx * cos - dy * sin).toFixed(6)),
        Number((lat + dx * sin + dy * cos).toFixed(6)),
      ]),
    ],
  };
}

function organicPoly(
  lon: number,
  lat: number,
  rx: number,
  ry: number,
  rand: () => number,
  sides = 10,
): GeoJSONPolygon {
  const coords: number[][] = [];
  for (let i = 0; i < sides; i++) {
    const a = ((Math.PI * 2) / sides) * i;
    const jitter = 0.72 + rand() * 0.45;
    coords.push([
      Number((lon + Math.cos(a) * rx * jitter).toFixed(6)),
      Number((lat + Math.sin(a) * ry * jitter).toFixed(6)),
    ]);
  }
  coords.push([...coords[0]]);
  return { type: "Polygon", coordinates: [coords] };
}

function classifyRango(intensidad: number): AffectedBuildingProperties["rango_label"] {
  if (intensidad >= 0.8) return "Crítico";
  if (intensidad >= 0.58) return "Severo";
  if (intensidad >= 0.36) return "Moderado";
  return "Leve";
}

function describePhysicalImpact(
  tipo: TipoAmenaza,
  rango: string,
  intensidad: number,
): string {
  if (tipo === "inundacion") {
    const depth = (0.25 + intensidad * 1.45).toFixed(2);
    return `Lámina estimada ~${depth} m sobre base de vivienda · Rango ${rango}`;
  }
  if (tipo === "incendio_forestal") {
    const temp = Math.round(180 + intensidad * 420);
    return `Carga térmica ~${temp} °C en cubierta y borde vegetal · Rango ${rango}`;
  }
  const drop = Math.round(15 + intensidad * 75);
  return `Asentamiento/baches en talud (~${drop} cm) y grietas de tracción · Rango ${rango}`;
}

function hashId(id: string): number {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function extractPoints(coords: unknown): number[][] {
  const pts: number[][] = [];
  const walk = (node: unknown) => {
    if (!Array.isArray(node)) return;
    if (typeof node[0] === "number" && typeof node[1] === "number") {
      pts.push([node[0], node[1]]);
      return;
    }
    node.forEach(walk);
  };
  walk(coords);
  return pts;
}

const INTENSITY_SCALE: Record<SimulatorIntensity, number> = {
  moderado: 0.65,
  alerta: 0.85,
  critico: 1.0,
};

/**
 * Construye simulación física directa por desastre sobre viviendas y terreno
 * SIN radios circulares superpuestos.
 */
export function buildThreatSimulationScene(
  zonas: ZonaAmenazaCollection,
  intensity: SimulatorIntensity = "alerta",
  filterAmenaza?: TipoAmenaza,
  mitigatedZoneIds?: ReadonlySet<string>,
): ThreatSimulationScene {
  const affectedBuildings: Array<GeoJSONFeature<GeoJSONPolygon, AffectedBuildingProperties>> = [];
  const floodPolygons: Array<GeoJSONFeature<GeoJSONPolygon, DisasterEffectProperties>> = [];
  const floodRipples: Array<GeoJSONFeature<GeoJSONLineString, DisasterEffectProperties>> = [];
  const fireVolumes: Array<GeoJSONFeature<GeoJSONPolygon, DisasterEffectProperties>> = [];
  const landslidePits: Array<GeoJSONFeature<GeoJSONPolygon, DisasterEffectProperties>> = [];
  const landslideCracks: Array<GeoJSONFeature<GeoJSONLineString, DisasterEffectProperties>> = [];

  const scale = INTENSITY_SCALE[intensity];
  const processedZones = new Map<string, { props: ZonaAmenazaProperties; pts: number[][] }>();

  for (const feat of zonas.features) {
    const props = feat.properties;
    if (filterAmenaza && props.tipo_amenaza !== filterAmenaza) continue;
    const pts = extractPoints(feat.geometry.coordinates);
    if (pts.length === 0) continue;

    const existing = processedZones.get(props.id_zona);
    if (!existing || props.elemento === "cauce" || props.nivel_amenaza === "alta") {
      processedZones.set(props.id_zona, {
        props,
        pts: existing && props.elemento !== "cauce" ? existing.pts : pts,
      });
    }
  }

  for (const [idZona, entry] of processedZones) {
    const { props, pts } = entry;
    const isMitigated = Boolean(mitigatedZoneIds?.has(idZona));
    const effectiveScale = isMitigated ? scale * 0.28 : scale;
    const rand = mulberry32(hashId(idZona));
    const center = computeFeatureCenter(pts) ?? pts[0];
    const tipo = props.tipo_amenaza;

    // 1. Viviendas graduadas de suave -> saturado directamente sobre los predios del sector
    const houseCount = tipo === "incendio_forestal" ? 12 : 16;
    for (let i = 0; i < houseCount; i++) {
      const anchor = pts[i % pts.length];
      const lateral = ((i % 2 === 0 ? 1 : -1) * (0.00018 + rand() * 0.00055));
      const along = (rand() - 0.5) * 0.00045;
      const lon = anchor[0] + lateral;
      const lat = anchor[1] + along;

      // Distancia normalizada respecto al eje del desastre: más cerca = más saturado
      const dist = Math.hypot(lateral, along);
      const baseIntensity = Math.max(0.18, Math.min(1, (1 - dist / 0.0009) * effectiveScale));
      const rango = classifyRango(baseIntensity);
      const altura = Number((3.4 + rand() * 6.2).toFixed(1));
      const resumen = isMitigated
        ? `Escenario mitigado/reubicado (Ley 1523) · ${describePhysicalImpact(tipo, rango, baseIntensity)}`
        : describePhysicalImpact(tipo, rango, baseIntensity);

      const angle = (rand() - 0.5) * 0.5;
      const hw = 0.000055 + rand() * 0.000045;
      const hh = 0.000045 + rand() * 0.000035;

      affectedBuildings.push({
        type: "Feature",
        id: `${idZona}-viv-${i}`,
        properties: {
          id: `${idZona}-viv-${i}`,
          id_zona: idZona,
          nombre_zona: props.nombre_zona,
          localidad: props.localidad,
          barrios: props.barrios,
          tipo_amenaza: tipo,
          umbral_lluvia_mm_h: props.umbral_lluvia_mm_h,
          intensidad: Number(baseIntensity.toFixed(2)),
          rango_label: rango,
          altura_m: altura,
          resumen_fisico: resumen,
        },
        geometry: rectPoly(lon, lat, hw, hh, angle),
      });

      // Para INCENDIO: llamas volumétricas animables directamente sobre áreas del techo de viviendas severas/críticas
      if (tipo === "incendio_forestal" && baseIntensity >= 0.45) {
        const fireColorBase = "#dc2626";
        const fireColorMid = "#f97316";
        const fireColorCore = "#fde047";
        const flameH = 1.6 + baseIntensity * 2.8;

        fireVolumes.push(
          {
            type: "Feature",
            id: `${idZona}-fire-base-${i}`,
            properties: {
              id: `${idZona}-fire-base-${i}`,
              id_zona: idZona,
              nombre_zona: props.nombre_zona,
              localidad: props.localidad,
              barrios: props.barrios,
              tipo_amenaza: tipo,
              umbral_lluvia_mm_h: props.umbral_lluvia_mm_h,
              capa: "fuego_base",
              base_m: altura,
              altura_m: Number((altura + flameH).toFixed(1)),
              color: fireColorBase,
              rango_label: rango,
              resumen_fisico: resumen,
            },
            geometry: organicPoly(lon, lat, hw * 0.78, hh * 0.78, rand, 7),
          },
          {
            type: "Feature",
            id: `${idZona}-fire-mid-${i}`,
            properties: {
              id: `${idZona}-fire-mid-${i}`,
              id_zona: idZona,
              nombre_zona: props.nombre_zona,
              localidad: props.localidad,
              barrios: props.barrios,
              tipo_amenaza: tipo,
              umbral_lluvia_mm_h: props.umbral_lluvia_mm_h,
              capa: "fuego_medio",
              base_m: Number((altura + flameH * 0.4).toFixed(1)),
              altura_m: Number((altura + flameH * 1.45).toFixed(1)),
              color: fireColorMid,
              rango_label: rango,
              resumen_fisico: resumen,
            },
            geometry: organicPoly(lon, lat, hw * 0.52, hh * 0.52, rand, 6),
          },
          {
            type: "Feature",
            id: `${idZona}-fire-core-${i}`,
            properties: {
              id: `${idZona}-fire-core-${i}`,
              id_zona: idZona,
              nombre_zona: props.nombre_zona,
              localidad: props.localidad,
              barrios: props.barrios,
              tipo_amenaza: tipo,
              umbral_lluvia_mm_h: props.umbral_lluvia_mm_h,
              capa: "fuego_nucleo",
              base_m: Number((altura + flameH * 0.9).toFixed(1)),
              altura_m: Number((altura + flameH * 1.85).toFixed(1)),
              color: fireColorCore,
              rango_label: rango,
              resumen_fisico: resumen,
            },
            geometry: organicPoly(lon, lat, hw * 0.3, hh * 0.3, rand, 6),
          },
        );
      }
    }

    // 2. Para INUNDACIÓN: láminas orgánicas de agua inundando la vaguada y base de viviendas + ondas
    if (tipo === "inundacion" && !isMitigated) {
      const sampleStep = Math.max(1, Math.floor(pts.length / 5));
      for (let pIdx = 0; pIdx < pts.length; pIdx += sampleStep) {
        const pt = pts[pIdx];
        const rx = (0.00055 + rand() * 0.00038) * effectiveScale;
        const ry = (0.00045 + rand() * 0.00032) * scale;
        const resumen = describePhysicalImpact(tipo, "Severo", 0.85 * scale);

        floodPolygons.push(
          {
            type: "Feature",
            id: `${idZona}-agua-exp-${pIdx}`,
            properties: {
              id: `${idZona}-agua-exp-${pIdx}`,
              id_zona: idZona,
              nombre_zona: props.nombre_zona,
              localidad: props.localidad,
              barrios: props.barrios,
              tipo_amenaza: tipo,
              umbral_lluvia_mm_h: props.umbral_lluvia_mm_h,
              capa: "agua_expansion",
              base_m: 0,
              altura_m: Number((0.45 * scale).toFixed(2)),
              color: "#38bdf8",
              rango_label: "Moderado",
              resumen_fisico: resumen,
            },
            geometry: organicPoly(pt[0], pt[1], rx * 1.35, ry * 1.35, rand, 10),
          },
          {
            type: "Feature",
            id: `${idZona}-agua-nuc-${pIdx}`,
            properties: {
              id: `${idZona}-agua-nuc-${pIdx}`,
              id_zona: idZona,
              nombre_zona: props.nombre_zona,
              localidad: props.localidad,
              barrios: props.barrios,
              tipo_amenaza: tipo,
              umbral_lluvia_mm_h: props.umbral_lluvia_mm_h,
              capa: "agua_nucleo",
              base_m: 0,
              altura_m: Number((1.15 * scale).toFixed(2)),
              color: "#0284c7",
              rango_label: "Crítico",
              resumen_fisico: resumen,
            },
            geometry: organicPoly(pt[0], pt[1], rx * 0.75, ry * 0.75, rand, 9),
          },
        );

        floodRipples.push({
          type: "Feature",
          id: `${idZona}-onda-${pIdx}`,
          properties: {
            id: `${idZona}-onda-${pIdx}`,
            id_zona: idZona,
            nombre_zona: props.nombre_zona,
            localidad: props.localidad,
            barrios: props.barrios,
            tipo_amenaza: tipo,
            umbral_lluvia_mm_h: props.umbral_lluvia_mm_h,
            capa: "onda_agua",
            base_m: 0,
            altura_m: 0,
            color: "#e0f2fe",
            rango_label: "Corriente activa",
            resumen_fisico: resumen,
          },
          geometry: {
            type: "LineString",
            coordinates: [
              [pt[0] - rx * 0.6, pt[1] - ry * 0.25],
              [pt[0], pt[1] + ry * 0.15],
              [pt[0] + rx * 0.6, pt[1] - ry * 0.1],
            ],
          },
        });
      }
    }

    // 3. Para DESLIZAMIENTO: baches, huecos hundidos en la tierra y grietas ramificadas
    if (tipo === "deslizamiento") {
      const pitCount = 7;
      for (let k = 0; k < pitCount; k++) {
        const px = center[0] + (rand() - 0.5) * 0.0014;
        const py = center[1] + (rand() - 0.5) * 0.0011;
        const r = (0.00011 + rand() * 0.00009) * (0.8 + 0.35 * scale);
        const resumen = describePhysicalImpact(tipo, "Crítico", 0.9 * scale);

        landslidePits.push(
          {
            type: "Feature",
            id: `${idZona}-bache-borde-${k}`,
            properties: {
              id: `${idZona}-bache-borde-${k}`,
              id_zona: idZona,
              nombre_zona: props.nombre_zona,
              localidad: props.localidad,
              barrios: props.barrios,
              tipo_amenaza: tipo,
              umbral_lluvia_mm_h: props.umbral_lluvia_mm_h,
              capa: "bache_borde",
              base_m: 0,
              altura_m: 0.35,
              color: "#b45309",
              rango_label: "Hundimiento",
              resumen_fisico: resumen,
            },
            geometry: organicPoly(px, py, r * 1.4, r * 1.1, rand, 9),
          },
          {
            type: "Feature",
            id: `${idZona}-bache-fondo-${k}`,
            properties: {
              id: `${idZona}-bache-fondo-${k}`,
              id_zona: idZona,
              nombre_zona: props.nombre_zona,
              localidad: props.localidad,
              barrios: props.barrios,
              tipo_amenaza: tipo,
              umbral_lluvia_mm_h: props.umbral_lluvia_mm_h,
              capa: "bache_fondo",
              base_m: 0,
              altura_m: 0.05,
              color: "#292524",
              rango_label: "Cavidad",
              resumen_fisico: resumen,
            },
            geometry: organicPoly(px, py, r * 0.72, r * 0.55, rand, 8),
          },
        );

        // Grieta quebrada saliendo del bache
        landslideCracks.push({
          type: "Feature",
          id: `${idZona}-grieta-${k}`,
          properties: {
            id: `${idZona}-grieta-${k}`,
            id_zona: idZona,
            nombre_zona: props.nombre_zona,
            localidad: props.localidad,
            barrios: props.barrios,
            tipo_amenaza: tipo,
            umbral_lluvia_mm_h: props.umbral_lluvia_mm_h,
            capa: "grieta_tierra",
            base_m: 0,
            altura_m: 0,
            color: "#1c1917",
            rango_label: "Grieta en talud",
            resumen_fisico: resumen,
          },
          geometry: {
            type: "LineString",
            coordinates: [
              [px - r * 1.9, py - r * 0.5],
              [px - r * 0.6, py + r * 0.4],
              [px + r * 0.4, py - r * 0.2],
              [px + r * 2.1, py + r * 0.6],
            ],
          },
        });
      }
    }
  }

  return {
    affectedBuildings: { type: "FeatureCollection", features: affectedBuildings },
    floodPolygons: { type: "FeatureCollection", features: floodPolygons },
    floodRipples: { type: "FeatureCollection", features: floodRipples },
    fireVolumes: { type: "FeatureCollection", features: fireVolumes },
    landslidePits: { type: "FeatureCollection", features: landslidePits },
    landslideCracks: { type: "FeatureCollection", features: landslideCracks },
  };
}
