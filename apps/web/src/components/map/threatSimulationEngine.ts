import { computeFeatureCenter } from "./geoFilter.ts";
import type {
  GeoJSONFeature,
  GeoJSONFeatureCollection,
  GeoJSONLineString,
  GeoJSONPoint,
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
    | "bache_escombro"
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

export interface HazardHotspotProperties {
  id: string;
  id_zona: string;
  nombre_zona: string;
  localidad: string;
  barrios: string;
  tipo_amenaza: TipoAmenaza;
  umbral_lluvia_mm_h: number | null;
  intensidad: number;
  radio_px: number;
  causa: string;
  rango_label: string;
  resumen_fisico: string;
}

export type HazardHotspotCollection = GeoJSONFeatureCollection<
  GeoJSONPoint,
  HazardHotspotProperties
>;

export interface ThreatSimulationScene {
  affectedBuildings: AffectedBuildingCollection;
  floodPolygons: DisasterEffectCollection;
  floodRipples: DisasterEffectCollection;
  fireVolumes: DisasterEffectCollection;
  landslidePits: DisasterEffectCollection;
  landslideCracks: DisasterEffectCollection;
  floodHotspots: HazardHotspotCollection;
  fireHotspots: HazardHotspotCollection;
  landslideHotspots: HazardHotspotCollection;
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
  const floodHotspots: Array<GeoJSONFeature<GeoJSONPoint, HazardHotspotProperties>> = [];
  const fireHotspots: Array<GeoJSONFeature<GeoJSONPoint, HazardHotspotProperties>> = [];
  const landslideHotspots: Array<GeoJSONFeature<GeoJSONPoint, HazardHotspotProperties>> = [];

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
      const perimIdx = Math.floor((i * pts.length) / houseCount) % pts.length;
      const perim = pts[perimIdx];
      const radialT = 0.14 + rand() * 0.72;
      const anchor: [number, number] = [
        center[0] + (perim[0] - center[0]) * radialT,
        center[1] + (perim[1] - center[1]) * radialT,
      ];
      const lateral = (i % 2 === 0 ? 1 : -1) * (0.00008 + rand() * 0.00032);
      const along = (rand() - 0.5) * 0.00028;
      const lon = anchor[0] + lateral;
      const lat = anchor[1] + along;

      // Distancia normalizada respecto al eje del desastre: más cerca = más saturado
      const dist = Math.hypot(lateral, along);
      const baseIntensity = Math.max(0.22, Math.min(1, (1 - dist / 0.0009) * effectiveScale));
      const rango = classifyRango(baseIntensity);
      const altura = Number((6.2 + rand() * 8.4).toFixed(1));
      const resumen = isMitigated
        ? `Escenario mitigado/reubicado (Ley 1523) · ${describePhysicalImpact(tipo, rango, baseIntensity)}`
        : describePhysicalImpact(tipo, rango, baseIntensity);

      const angle = (rand() - 0.5) * 0.5;
      const hw = 0.000072 + rand() * 0.000052;
      const hh = 0.000058 + rand() * 0.000042;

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

      // Para INCENDIO: foco térmico difuso GPU + llamas volumétricas
      if (tipo === "incendio_forestal" && baseIntensity >= 0.35) {
        fireHotspots.push({
          type: "Feature",
          id: `${idZona}-fire-hot-${i}`,
          properties: {
            id: `${idZona}-fire-hot-${i}`,
            id_zona: idZona,
            nombre_zona: props.nombre_zona,
            localidad: props.localidad,
            barrios: props.barrios,
            tipo_amenaza: tipo,
            umbral_lluvia_mm_h: props.umbral_lluvia_mm_h,
            intensidad: Number(baseIntensity.toFixed(2)),
            radio_px: Math.round(14 + baseIntensity * 22 + rand() * 8),
            causa: "Combustible vegetal seco en interfaz urbano-forestal",
            rango_label: rango,
            resumen_fisico: resumen,
          },
          geometry: {
            type: "Point",
            coordinates: [Number(lon.toFixed(6)), Number(lat.toFixed(6))],
          },
        });
        const fireColorBase = baseIntensity > 0.72 ? "#dc2626" : "#ea580c";
        const fireColorMid = "#f97316";
        const fireColorCore = "#fef08a";
        const flameH = 4.2 + baseIntensity * 6.4;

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
            geometry: organicPoly(lon, lat, hw * 0.92, hh * 0.92, rand, 8),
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
              base_m: Number((altura + flameH * 0.35).toFixed(1)),
              altura_m: Number((altura + flameH * 1.48).toFixed(1)),
              color: fireColorMid,
              rango_label: rango,
              resumen_fisico: resumen,
            },
            geometry: organicPoly(lon, lat, hw * 0.62, hh * 0.62, rand, 7),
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
              base_m: Number((altura + flameH * 0.85).toFixed(1)),
              altura_m: Number((altura + flameH * 1.95).toFixed(1)),
              color: fireColorCore,
              rango_label: rango,
              resumen_fisico: resumen,
            },
            geometry: organicPoly(lon, lat, hw * 0.36, hh * 0.36, rand, 6),
          },
          {
            type: "Feature",
            id: `${idZona}-smoke-${i}`,
            properties: {
              id: `${idZona}-smoke-${i}`,
              id_zona: idZona,
              nombre_zona: props.nombre_zona,
              localidad: props.localidad,
              barrios: props.barrios,
              tipo_amenaza: tipo,
              umbral_lluvia_mm_h: props.umbral_lluvia_mm_h,
              capa: "humo_techo",
              base_m: Number((altura + flameH * 1.75).toFixed(1)),
              altura_m: Number((altura + flameH * 2.55).toFixed(1)),
              color: "#475569",
              rango_label: rango,
              resumen_fisico: resumen,
            },
            geometry: organicPoly(
              lon + (rand() - 0.5) * hw * 0.5,
              lat + (rand() - 0.5) * hh * 0.5,
              hw * 0.72,
              hh * 0.72,
              rand,
              8,
            ),
          },
        );
      }
    }

    // 2. Para INUNDACIÓN: puntos de anegamiento pluvial en cotas bajas sin alcantarillado + bolsas orgánicas
    if (tipo === "inundacion" && !isMitigated) {
      const sampleStep = Math.max(1, Math.floor(pts.length / 5));
      for (let pIdx = 0; pIdx < pts.length; pIdx += sampleStep) {
        const pt = pts[pIdx];
        const rx = (0.00055 + rand() * 0.00038) * effectiveScale;
        const ry = (0.00045 + rand() * 0.00032) * scale;
        const depthM = (0.35 + (0.65 + rand() * 0.35) * effectiveScale).toFixed(2);
        const resumen = `Anegamiento pluvial ~${depthM} m por cota baja y déficit de alcantarillado en ${props.barrios}`;

        // 2 puntos de acumulación por nodo bajo (intersecciones y sumideros colapsados)
        for (let sub = 0; sub < 2; sub += 1) {
          const jLon = Number((pt[0] + (rand() - 0.5) * 0.00095).toFixed(6));
          const jLat = Number((pt[1] + (rand() - 0.5) * 0.00075).toFixed(6));
          const spotIntensity = Number(Math.min(1, (0.55 + rand() * 0.45) * effectiveScale).toFixed(2));
          floodHotspots.push({
            type: "Feature",
            id: `${idZona}-flood-spot-${pIdx}-${sub}`,
            properties: {
              id: `${idZona}-flood-spot-${pIdx}-${sub}`,
              id_zona: idZona,
              nombre_zona: props.nombre_zona,
              localidad: props.localidad,
              barrios: props.barrios,
              tipo_amenaza: tipo,
              umbral_lluvia_mm_h: props.umbral_lluvia_mm_h,
              intensidad: spotIntensity,
              radio_px: Math.round(16 + spotIntensity * 24 + rand() * 10),
              causa: "Cota baja · déficit de alcantarillado pluvial",
              rango_label: spotIntensity >= 0.78 ? "Anegamiento crítico" : "Encharcamiento severo",
              resumen_fisico: resumen,
            },
            geometry: { type: "Point", coordinates: [jLon, jLat] },
          });
        }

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
              altura_m: Number((0.95 * scale).toFixed(2)),
              color: "#38bdf8",
              rango_label: "Moderado",
              resumen_fisico: resumen,
            },
            geometry: organicPoly(pt[0], pt[1], rx * 1.42, ry * 1.42, rand, 11),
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
              altura_m: Number((1.95 * scale).toFixed(2)),
              color: "#0284c7",
              rango_label: "Crítico",
              resumen_fisico: resumen,
            },
            geometry: organicPoly(pt[0], pt[1], rx * 0.82, ry * 0.82, rand, 10),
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

    // 3. Para DESLIZAMIENTO: baches realistas de diferentes tamaños con relieve escalonado, escombros 3D y grietas ramificadas
    if (tipo === "deslizamiento") {
      const pitSizes = [0.000048, 0.00008, 0.00012, 0.000062, 0.00018, 0.000095, 0.00022, 0.000055, 0.00014, 0.000075];
      for (let k = 0; k < pitSizes.length; k++) {
        const perimIdx = Math.floor((k * pts.length) / pitSizes.length) % pts.length;
        const perim = pts[perimIdx];
        const radialT = k < 3 ? 0.08 + rand() * 0.25 : 0.25 + rand() * 0.58;
        const px =
          center[0] + (perim[0] - center[0]) * radialT + (rand() - 0.5) * 0.00035;
        const py =
          center[1] + (perim[1] - center[1]) * radialT + (rand() - 0.5) * 0.00035;
        const r = pitSizes[k] * (0.85 + 0.3 * effectiveScale);
        const rimHeight = Number((1.3 + (k % 3) * 0.55 + rand() * 0.8).toFixed(2));
        const slopeHeight = Number((0.45 + rand() * 0.35).toFixed(2));
        const resumen = describePhysicalImpact(tipo, "Crítico", 0.9 * effectiveScale);

        landslideHotspots.push({
          type: "Feature",
          id: `${idZona}-slide-spot-${k}`,
          properties: {
            id: `${idZona}-slide-spot-${k}`,
            id_zona: idZona,
            nombre_zona: props.nombre_zona,
            localidad: props.localidad,
            barrios: props.barrios,
            tipo_amenaza: tipo,
            umbral_lluvia_mm_h: props.umbral_lluvia_mm_h,
            intensidad: Number(Math.min(1, 0.55 + (r / 0.00022) * 0.45).toFixed(2)),
            radio_px: Math.round(7 + (r / 0.00022) * 19),
            causa: "Asentamiento de talud y fractura superficial en ladera",
            rango_label: r > 0.00015 ? "Socavón mayor" : r > 0.00008 ? "Hundimiento medio" : "Bache vial",
            resumen_fisico: resumen,
          },
          geometry: { type: "Point", coordinates: [Number(px.toFixed(6)), Number(py.toFixed(6))] },
        });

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
              altura_m: rimHeight,
              color: k % 2 === 0 ? "#9a3412" : "#b45309",
              rango_label: r > 0.00015 ? "Socavón mayor" : r > 0.00008 ? "Hundimiento medio" : "Bache vial",
              resumen_fisico: resumen,
            },
            geometry: organicPoly(px, py, r * 1.45, r * 1.15, rand, 11),
          },
          {
            type: "Feature",
            id: `${idZona}-bache-talud-${k}`,
            properties: {
              id: `${idZona}-bache-talud-${k}`,
              id_zona: idZona,
              nombre_zona: props.nombre_zona,
              localidad: props.localidad,
              barrios: props.barrios,
              tipo_amenaza: tipo,
              umbral_lluvia_mm_h: props.umbral_lluvia_mm_h,
              capa: "bache_talud",
              base_m: 0,
              altura_m: slopeHeight,
              color: "#57534e",
              rango_label: "Talud fracturado",
              resumen_fisico: resumen,
            },
            geometry: organicPoly(px, py, r * 0.98, r * 0.78, rand, 9),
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
              altura_m: 0.1,
              color: "#1c1917",
              rango_label: "Cavidad profunda",
              resumen_fisico: resumen,
            },
            geometry: organicPoly(px, py, r * 0.56, r * 0.44, rand, 8),
          },
          {
            type: "Feature",
            id: `${idZona}-bache-escombro-${k}`,
            properties: {
              id: `${idZona}-bache-escombro-${k}`,
              id_zona: idZona,
              nombre_zona: props.nombre_zona,
              localidad: props.localidad,
              barrios: props.barrios,
              tipo_amenaza: tipo,
              umbral_lluvia_mm_h: props.umbral_lluvia_mm_h,
              capa: "bache_escombro",
              base_m: rimHeight * 0.65,
              altura_m: Number((rimHeight + 1.1 + rand() * 1.2).toFixed(2)),
              color: "#78350f",
              rango_label: "Material deslizado",
              resumen_fisico: resumen,
            },
            geometry: organicPoly(
              px + (rand() > 0.5 ? 1 : -1) * r * 0.95,
              py + (rand() > 0.5 ? 1 : -1) * r * 0.55,
              r * 0.48,
              r * 0.36,
              rand,
              7,
            ),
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
              [px - r * 2.1, py - r * 0.55],
              [px - r * 0.65, py + r * 0.42],
              [px + r * 0.45, py - r * 0.25],
              [px + r * 2.25, py + r * 0.68],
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
    floodHotspots: { type: "FeatureCollection", features: floodHotspots },
    fireHotspots: { type: "FeatureCollection", features: fireHotspots },
    landslideHotspots: { type: "FeatureCollection", features: landslideHotspots },
  };
}
