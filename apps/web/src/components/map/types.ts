export interface GeoJSONPoint {
  type: "Point";
  coordinates: number[];
}

export interface GeoJSONPolygon {
  type: "Polygon";
  coordinates: number[][][];
}

export interface GeoJSONMultiPolygon {
  type: "MultiPolygon";
  coordinates: number[][][][];
}

export interface GeoJSONLineString {
  type: "LineString";
  coordinates: number[][];
}

export interface GeoJSONFeature<G, P> {
  type: "Feature";
  id?: string | number;
  properties: P;
  geometry: G;
}

export interface GeoJSONFeatureCollection<G, P> {
  type: "FeatureCollection";
  features: Array<GeoJSONFeature<G, P>>;
}

export type TipoAmenaza = "inundacion" | "deslizamiento" | "incendio_forestal";

export type NivelAmenaza = "alta" | "media" | "baja";

export type RiskLevel = "BAJO" | "MODERADO" | "ALTO" | "CRITICO";

export type OfficialMeasure = "MITIGAR" | "REUBICAR" | "VIGILAR" | "COMUNICAR";

export type Map25DMode = "consulta" | "gestion" | "campo";

export type Map25DBaseStyle = "liberty" | "satellite";

export type SimulatorIntensity = "moderado" | "alerta" | "critico";

export interface ZonaAmenazaProperties {
  id_zona: string;
  nombre_zona: string;
  tipo_amenaza: TipoAmenaza;
  fuente?: string;
  localidad: string;
  barrios: string;
  umbral_lluvia_mm_h: number | null;
  nivel_amenaza: NivelAmenaza;
  elemento: "zona" | "cauce";
  puntaje_promedio?: number;
  nivel_riesgo_zona?: RiskLevel;
  inmuebles_total?: number;
  inmuebles_criticos?: number;
}

export type ZonaAmenazaFeature = GeoJSONFeature<
  GeoJSONPolygon | GeoJSONMultiPolygon | GeoJSONLineString,
  ZonaAmenazaProperties
>;
export type ZonaAmenazaCollection = GeoJSONFeatureCollection<
  GeoJSONPolygon | GeoJSONMultiPolygon | GeoJSONLineString,
  ZonaAmenazaProperties
>;

export interface Inmueble25DProperties {
  id_inmueble: string;
  id_zona: string;
  barrio: string;
  localidad: string;
  tipo_amenaza: TipoAmenaza;
  nivel_amenaza: NivelAmenaza;
  altura: number;
  num_pisos: number;
  anio_construccion_aprox?: number;
  construccion_nueva_2026: boolean;
  sin_visita_tecnica: boolean;
  tipo_ocupacion?: string;
  estado_estructural?: string;
  material_predominante?: string;
  num_hogares?: number;
  num_personas?: number;
  personas_vulnerables?: number;
  score_amenaza?: number;
  vuln_fisica?: number;
  vuln_social?: number;
  exposicion_factor?: number;
  puntaje_riesgo: number;
  nivel_riesgo: RiskLevel;
  medida_recomendada?: OfficialMeasure;
  posicion_priorizacion?: number;
  hogares_acepta_notif?: number;
}

export type Inmueble25DFeature = GeoJSONFeature<
  GeoJSONPolygon | GeoJSONMultiPolygon,
  Inmueble25DProperties
>;
export type Inmueble25DCollection = GeoJSONFeatureCollection<
  GeoJSONPolygon | GeoJSONMultiPolygon,
  Inmueble25DProperties
>;

export interface Map25DFilters {
  localidad?: string;
  barrio?: string;
  idZona?: string;
  tipoAmenaza?: TipoAmenaza;
  soloObras2026SinVisita?: boolean;
  nivelRiesgo?: string;
}

export interface InmuebleSimulationOverride {
  puntaje_simulado: number;
  nivel_simulado: RiskLevel;
}

export type InmuebleSimulationMap = Record<string, InmuebleSimulationOverride>;

export interface MapContextLayer {
  id: string;
  url: string;
  type: "line" | "circle";
  color: string;
}

export interface SelectedMapFeature {
  kind: "inmueble" | "evento" | "zona";
  id: string;
  zona_id: string;
  titulo: string;
  subtitulo?: string;
  tipo_amenaza: TipoAmenaza;
  score?: number;
  amenaza_pct?: number;
  vuln_fisica_pct?: number;
  vuln_social_pct?: number;
  nivel?: RiskLevel;
  recomendacion?: OfficialMeasure;
  efecto?: string;
  detalle?: string;
  ultima_visita?: string | null;
}

export interface Map25DProps {
  /** Rol operativo del mapa. En 'consulta' nunca se montan predios individuales (Ley 1581). */
  mode: Map25DMode;
  /** GeoJSON de zonas de amenaza y cauces (por defecto usa mock ligero si no se provee). */
  zonasGeoJson?: ZonaAmenazaCollection | null;
  /** GeoJSON de inmuebles 2.5D (ignorado en mode='consulta' por Ley 1581). */
  inmueblesGeoJson?: Inmueble25DCollection | null;
  /** Filtros territoriales y de amenaza sincronizados con listas/tableros. */
  filters?: Map25DFilters;
  /** Sobrescritura en vivo vía feature-state para simulación Antes vs. Después. */
  simulationState?: InmuebleSimulationMap;
  contextLayers?: readonly MapContextLayer[];
  /** ID de inmueble seleccionado (`id_inmueble` o feature id) para resaltado. */
  selectedInmuebleId?: string | null;
  /** ID de zona seleccionada para resaltado o foco. */
  selectedZonaId?: string | null;
  /** Estilo base inicial ('liberty' vectorial OpenFreeMap o 'satellite' Esri World Imagery). */
  defaultBaseStyle?: Map25DBaseStyle;
  /** Tema oscuro para controles y edificios contextuales. */
  darkMode?: boolean;
  /** Altura CSS del contenedor (ej. '100%', '480px'). */
  height?: string;
  className?: string;
  /** Callback al seleccionar un polígono de zona. */
  onSelectZona?: (zona: ZonaAmenazaProperties) => void;
  /** Callback al seleccionar un inmueble 2.5D (solo en 'gestion' y 'campo'). */
  onSelectInmueble?: (inmueble: Inmueble25DProperties) => void;
  /** Callback unificado con el detalle exacto del feature clicado (inmueble, evento o zona). */
  onSelectFeature?: (feature: SelectedMapFeature) => void;
  /** Permite aislar únicamente la zona en foco en el mapa (por defecto true en 'consulta'). */
  defaultIsolateZone?: boolean;
  /** Oculta la barra superior interna del mapa cuando el contenedor usa su propio HUD. */
  hideTopControls?: boolean;
  fitManagedTerritory?: boolean;
}
