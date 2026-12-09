import { useCallback, useEffect, useMemo, useState } from "react";
import { InmuebleDetailSheet } from "./components/InmuebleDetailSheet";
import { InmueblesList } from "./components/InmueblesList";
import { Map25D } from "./components/Map25D";
import { OpenDataLayerToggle } from "./components/OpenDataLayerToggle";
import { QualityAuditModal } from "./components/QualityAuditModal";
import {
  downloadOfficialPrioritizationCsv,
  fetchInmuebleDetail,
  fetchPrioritizedInmuebles,
  fetchQualityAuditReport,
  VERIFIED_ETL_QUALITY_REPORT,
  type DataQualityReportDto,
  type GestionFiltersState,
  type InmuebleDetalleDto,
  type InmueblePriorizadoDto,
  type OpenDataLayerOption,
} from "./types";

const INITIAL_FILTERS: GestionFiltersState = {
  localidad: "",
  barrio: "",
  id_zona: "",
  tipo_amenaza: "",
  nivel_riesgo: "",
  solo_2026_sin_visita: false,
  search: "",
  page: 1,
  pageSize: 100,
};

const KNOWN_ZONES = [
  "ZI-01",
  "ZI-02",
  "ZI-03",
  "ZI-04",
  "ZI-05",
  "ZI-06",
  "ZI-07",
  "ZD-01",
  "ZD-02",
  "ZD-03",
  "ZD-04",
  "ZD-05",
  "ZF-01",
  "ZF-02",
];

const DEFAULT_OPEN_DATA_LAYERS: OpenDataLayerOption[] = [
  {
    id: "arroyos_miciudad",
    label: "Arroyos Oficiales",
    source: "MiCiudad MapServer/3",
    recordsHint: "417 cauces",
    enabled: true,
  },
  {
    id: "bomberos_miciudad",
    label: "Estaciones de Bomberos",
    source: "MiCiudad MapServer/1",
    recordsHint: "5 estaciones",
    enabled: true,
  },
  {
    id: "planes_comunitarios",
    label: "Planes Comunitarios (9hmq-wa9y)",
    source: "datos.gov.co",
    recordsHint: "Rutas y puntos",
    enabled: false,
  },
];

export function GestionPage() {
  const [filters, setFilters] = useState<GestionFiltersState>(INITIAL_FILTERS);
  const [items, setItems] = useState<InmueblePriorizadoDto[]>([]);
  const [total, setTotal] = useState<number>(0);
  const [loading, setLoading] = useState<boolean>(true);
  const [isFallbackApi, setIsFallbackApi] = useState<boolean>(false);
  const [fallbackReason, setFallbackReason] = useState<string | undefined>();

  const [selectedInmueble, setSelectedInmueble] =
    useState<InmueblePriorizadoDto | null>(null);
  const [selectedDetail, setSelectedDetail] =
    useState<InmuebleDetalleDto | null>(null);
  const [loadingDetail, setLoadingDetail] = useState<boolean>(false);
  const [downloadingCsv, setDownloadingCsv] = useState<boolean>(false);

  const [auditModalOpen, setAuditModalOpen] = useState<boolean>(false);
  const [auditReport, setAuditReport] = useState<DataQualityReportDto>(
    VERIFIED_ETL_QUALITY_REPORT,
  );
  const [isAuditFallback, setIsAuditFallback] = useState<boolean>(true);

  // Interruptor separado y APAGADO por defecto (criterio estricto HU-09)
  const [openDataEnabled, setOpenDataEnabled] = useState<boolean>(false);
  const [openDataLayers, setOpenDataLayers] = useState<OpenDataLayerOption[]>(
    DEFAULT_OPEN_DATA_LAYERS,
  );

  // Carga del listado priorizado desde `/api/gestion/inmuebles` (HU-05)
  useEffect(() => {
    let cancelled = false;
    setLoading(true);

    fetchPrioritizedInmuebles(filters)
      .then((res) => {
        if (cancelled) return;
        setItems(res.data.items);
        setTotal(res.data.total);
        setIsFallbackApi(res.isFallback);
        setFallbackReason(res.reason);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [
    filters.localidad,
    filters.barrio,
    filters.id_zona,
    filters.tipo_amenaza,
    filters.nivel_riesgo,
    filters.solo_2026_sin_visita,
    filters.page,
    filters.pageSize,
  ]);

  // Carga del reporte de auditoría ETL
  useEffect(() => {
    let cancelled = false;
    fetchQualityAuditReport().then(({ report, isFallback }) => {
      if (cancelled) return;
      setAuditReport(report);
      setIsAuditFallback(isFallback);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const handleSelectInmueble = useCallback(
    (inmueble: InmueblePriorizadoDto) => {
      setSelectedInmueble(inmueble);
      setSelectedDetail(null);
      setLoadingDetail(true);
      fetchInmuebleDetail(inmueble.id_inmueble)
        .then(({ detail }) => {
          setSelectedDetail(detail);
        })
        .finally(() => {
          setLoadingDetail(false);
        });
    },
    [],
  );

  const handleDownloadCsv = useCallback(async () => {
    setDownloadingCsv(true);
    try {
      await downloadOfficialPrioritizationCsv(items);
    } finally {
      setDownloadingCsv(false);
    }
  }, [items]);

  const visibleItems = useMemo(() => {
    const q = filters.search.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (i) =>
        i.id_inmueble.toLowerCase().includes(q) ||
        i.barrio.toLowerCase().includes(q) ||
        i.direccion_aprox.toLowerCase().includes(q) ||
        i.id_zona.toLowerCase().includes(q),
    );
  }, [items, filters.search]);

  const localidadesOptions = useMemo(
    () =>
      Array.from(
        new Set([
          "Localidad Suroccidente",
          "Localidad Suroriente",
          "Localidad Metropolitana",
          "Localidad Riomar",
          "Localidad Norte-Centro Histórico",
          ...items.map((i) => i.localidad),
        ]),
      ).sort(),
    [items],
  );

  const barriosOptions = useMemo(
    () => Array.from(new Set(items.map((i) => i.barrio))).sort(),
    [items],
  );

  const handleToggleSubLayer = useCallback((layerId: string) => {
    setOpenDataLayers((prev) =>
      prev.map((l) => (l.id === layerId ? { ...l, enabled: !l.enabled } : l)),
    );
  }, []);

  const resetFilters = useCallback(() => {
    setFilters(INITIAL_FILTERS);
  }, []);

  const hasActiveFilters =
    Boolean(filters.localidad) ||
    Boolean(filters.barrio) ||
    Boolean(filters.id_zona) ||
    Boolean(filters.tipo_amenaza) ||
    Boolean(filters.nivel_riesgo) ||
    filters.solo_2026_sin_visita ||
    Boolean(filters.search);

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      {/* Encabezado Operativo `/gestion` */}
      <header className="border-b border-slate-800 bg-slate-900/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3.5">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-emerald-300">
                Centro de Gestión del Riesgo · /gestion
              </span>
              <span className="text-xs text-slate-400">
                Ley 1523 · Sample Oficial ({auditReport.clean_inmuebles}{" "}
                inmuebles · 14 zonas)
              </span>
            </div>
            <h1 className="mt-1 text-lg font-bold sm:text-xl">
              Priorización Territorial Explicable y Mapa 2.5D
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setAuditModalOpen(true)}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800 px-3 py-2 text-xs font-semibold text-slate-100 hover:border-emerald-500/50 hover:bg-slate-800/80"
            >
              <span className="h-2 w-2 rounded-full bg-emerald-400" />
              Auditoría ETL (5/5 cascaritas)
            </button>

            <button
              type="button"
              disabled={downloadingCsv}
              onClick={handleDownloadCsv}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-emerald-500 px-3.5 py-2 text-xs font-bold text-slate-950 hover:bg-emerald-400 disabled:opacity-50"
            >
              {downloadingCsv ? "Exportando..." : "⬇ Exportar CSV Oficial"}
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-4 px-4 py-4">
        {isFallbackApi && (
          <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-2.5 text-xs text-amber-200">
            <strong>Modo previsualización resiliente:</strong>{" "}
            <code>/api/gestion/inmuebles</code> respondió{" "}
            <code>{fallbackReason}</code>. Mostrando muestra tipada compatible
            con HU-05 hasta iniciar sesión como <code>gestor_riesgo</code> /
            levantar PostgreSQL.
          </div>
        )}

        {/* Barra de Filtros Sincronizada (Mapa + Lista) */}
        <section
          aria-label="Filtros territoriales de inmuebles"
          className="rounded-2xl border border-slate-800 bg-slate-900/90 p-3.5 shadow"
        >
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-6">
            <input
              type="search"
              value={filters.search}
              onChange={(e) =>
                setFilters((f) => ({ ...f, search: e.target.value }))
              }
              placeholder="Buscar ID, barrio o dirección..."
              aria-label="Buscar por identificador, barrio o dirección"
              className="min-h-[40px] rounded-xl border border-slate-700 bg-slate-950 px-3 text-xs text-slate-100 placeholder:text-slate-500 focus:border-emerald-400 focus:outline-none"
            />

            <select
              value={filters.localidad}
              onChange={(e) =>
                setFilters((f) => ({
                  ...f,
                  localidad: e.target.value,
                  page: 1,
                }))
              }
              aria-label="Filtrar por localidad"
              className="min-h-[40px] rounded-xl border border-slate-700 bg-slate-950 px-3 text-xs text-slate-100 focus:border-emerald-400 focus:outline-none"
            >
              <option value="">Todas las localidades</option>
              {localidadesOptions.map((loc) => (
                <option key={loc} value={loc}>
                  {loc}
                </option>
              ))}
            </select>

            <select
              value={filters.barrio}
              onChange={(e) =>
                setFilters((f) => ({ ...f, barrio: e.target.value, page: 1 }))
              }
              aria-label="Filtrar por barrio"
              className="min-h-[40px] rounded-xl border border-slate-700 bg-slate-950 px-3 text-xs text-slate-100 focus:border-emerald-400 focus:outline-none"
            >
              <option value="">Todos los barrios</option>
              {barriosOptions.map((b) => (
                <option key={b} value={b}>
                  {b}
                </option>
              ))}
            </select>

            <select
              value={filters.id_zona}
              onChange={(e) =>
                setFilters((f) => ({ ...f, id_zona: e.target.value, page: 1 }))
              }
              aria-label="Filtrar por zona de amenaza"
              className="min-h-[40px] rounded-xl border border-slate-700 bg-slate-950 px-3 text-xs text-slate-100 focus:border-emerald-400 focus:outline-none"
            >
              <option value="">Todas las zonas (14)</option>
              {KNOWN_ZONES.map((z) => (
                <option key={z} value={z}>
                  {z}
                </option>
              ))}
            </select>

            <select
              value={filters.tipo_amenaza}
              onChange={(e) =>
                setFilters((f) => ({
                  ...f,
                  tipo_amenaza: e.target.value,
                  page: 1,
                }))
              }
              aria-label="Filtrar por tipo de amenaza"
              className="min-h-[40px] rounded-xl border border-slate-700 bg-slate-950 px-3 text-xs text-slate-100 focus:border-emerald-400 focus:outline-none"
            >
              <option value="">Todas las amenazas</option>
              <option value="inundacion">Inundación</option>
              <option value="deslizamiento">Deslizamiento</option>
              <option value="incendio_forestal">Incendio vegetal</option>
            </select>

            <select
              value={filters.nivel_riesgo}
              onChange={(e) =>
                setFilters((f) => ({
                  ...f,
                  nivel_riesgo: e.target.value,
                  page: 1,
                }))
              }
              aria-label="Filtrar por nivel de riesgo"
              className="min-h-[40px] rounded-xl border border-slate-700 bg-slate-950 px-3 text-xs text-slate-100 focus:border-emerald-400 focus:outline-none"
            >
              <option value="">Todos los niveles</option>
              <option value="CRITICO">CRÍTICO (85–100)</option>
              <option value="ALTO">ALTO (70–84)</option>
              <option value="MODERADO">MODERADO (40–69)</option>
              <option value="BAJO">BAJO (0–39)</option>
            </select>
          </div>

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-800 pt-2.5">
            <label className="inline-flex min-h-[36px] cursor-pointer items-center gap-2 text-xs text-slate-200">
              <input
                type="checkbox"
                checked={filters.solo_2026_sin_visita}
                onChange={(e) =>
                  setFilters((f) => ({
                    ...f,
                    solo_2026_sin_visita: e.target.checked,
                    page: 1,
                  }))
                }
                className="h-4 w-4 rounded border-slate-600 bg-slate-950 text-amber-400 focus:ring-amber-400"
              />
              <span>
                Solo construcciones nuevas <strong>2026 sin visita</strong> (
                {auditReport.construcciones_2026_sin_visita} detectadas)
              </span>
            </label>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="min-h-[34px] rounded-lg border border-slate-700 bg-slate-800 px-3 py-1 text-xs text-slate-200 hover:bg-slate-700"
              >
                Limpiar filtros
              </button>
            )}
          </div>
        </section>

        {/* Toggle aislado de Datos Abiertos (`data/open_data/`, apagado por defecto) */}
        <OpenDataLayerToggle
          enabled={openDataEnabled}
          onToggle={setOpenDataEnabled}
          layers={openDataLayers}
          onToggleSubLayer={handleToggleSubLayer}
        />

        {/* Layout Principal Responsive: Mapa + Lista a la izquierda, Panel Explicable a la derecha */}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <div className="space-y-4 lg:col-span-8">
            <Map25D
              items={visibleItems}
              selectedId={selectedInmueble?.id_inmueble ?? null}
              onSelectInmueble={handleSelectInmueble}
              activeThreatFilter={filters.tipo_amenaza}
              openDataEnabled={openDataEnabled}
              openDataLayers={openDataLayers}
            />

            <InmueblesList
              items={visibleItems}
              total={total}
              page={filters.page}
              pageSize={filters.pageSize}
              loading={loading}
              selectedId={selectedInmueble?.id_inmueble ?? null}
              onSelect={handleSelectInmueble}
              onPageChange={(nextPage) =>
                setFilters((f) => ({ ...f, page: nextPage }))
              }
            />
          </div>

          <div className="lg:col-span-4">
            <InmuebleDetailSheet
              inmueble={selectedInmueble}
              detail={selectedDetail}
              loadingDetail={loadingDetail}
              downloadingCsv={downloadingCsv}
              onClose={() => {
                setSelectedInmueble(null);
                setSelectedDetail(null);
              }}
              onDownloadCsv={handleDownloadCsv}
            />
          </div>
        </div>
      </main>

      <QualityAuditModal
        open={auditModalOpen}
        onClose={() => setAuditModalOpen(false)}
        report={auditReport}
        isFallback={isAuditFallback}
        onFilterUnvisited2026={() =>
          setFilters((f) => ({ ...f, solo_2026_sin_visita: true, page: 1 }))
        }
      />
    </div>
  );
}

export default GestionPage;
