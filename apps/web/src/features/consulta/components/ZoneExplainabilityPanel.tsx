import { PulsoIcon } from "../../../components/ui/PulsoIcon";
import { PulsoIconBadge } from "../../../components/ui/PulsoIconBadge";
import { threatVisual } from "../../../components/ui/iconBadgeTokens.ts";
import type {
  Inmueble25DProperties,
  OfficialMeasure,
  RiskLevel,
  SelectedMapFeature,
} from "../../../components/map/types";
import type { PublicZoneAggregate } from "../types";
import { buildZoneExplainability } from "../zoneExplainability";

interface ZoneExplainabilityPanelProps {
  zone: PublicZoneAggregate;
  selectedInmueble?: Inmueble25DProperties | null;
  selectedFeature?: SelectedMapFeature | null;
  isExplicitSelection: boolean;
  onResetSelection: () => void;
  onCloseDrawer?: () => void;
  onOpenFicha: (demoFichaCode: string) => void;
  onPrintReport: () => void;
}

const NIVEL_STYLE: Record<RiskLevel, { pill: string; text: string }> = {
  CRITICO: { pill: "bg-red-600 text-white", text: "text-red-600" },
  ALTO: { pill: "bg-orange-500 text-white", text: "text-orange-600" },
  MODERADO: { pill: "bg-yellow-400 text-navy-700", text: "text-yellow-700" },
  BAJO: { pill: "bg-green-500 text-white", text: "text-green-600" },
};

const MEASURE_BADGE: Record<OfficialMeasure, string> = {
  REUBICAR: "bg-red-500 text-white",
  MITIGAR: "bg-navy-600 text-yellow-400",
  VIGILAR: "bg-orange-500 text-white",
  COMUNICAR: "bg-green-500 text-white",
};

export function ZoneExplainabilityPanel({
  zone,
  selectedInmueble,
  selectedFeature,
  isExplicitSelection,
  onResetSelection,
  onCloseDrawer,
  onOpenFicha,
  onPrintReport,
}: ZoneExplainabilityPanelProps) {
  const explain = buildZoneExplainability(zone);
  const activeThreat =
    selectedFeature?.tipo_amenaza ??
    selectedInmueble?.tipo_amenaza ??
    zone.tipo_amenaza;
  const visual = threatVisual(activeThreat);
  const activeNivel =
    selectedFeature?.nivel ?? selectedInmueble?.nivel_riesgo ?? explain.nivel;
  const activeScore =
    selectedFeature?.score ??
    selectedInmueble?.puntaje_riesgo ??
    explain.indice_riesgo;
  const activeMedida =
    selectedFeature?.recomendacion ??
    selectedInmueble?.medida_recomendada ??
    explain.medida;
  const nivelStyle = NIVEL_STYLE[activeNivel];

  const threatBadgeStyle =
    activeThreat === "inundacion"
      ? "bg-sky-50 text-sky-700 border-sky-200"
      : activeThreat === "deslizamiento"
        ? "bg-amber-50 text-amber-800 border-amber-200"
        : "bg-rose-50 text-rose-700 border-rose-200";

  const threatLabel =
    activeThreat === "inundacion"
      ? "Inundación"
      : activeThreat === "deslizamiento"
        ? "Deslizamiento"
        : "Incendio Vegetal";

  const threatBadgeLabel = selectedFeature
    ? selectedFeature.kind === "inmueble"
      ? `Predio Crítico · ${selectedFeature.id}`
      : `${threatLabel} · ${selectedFeature.id}`
    : selectedInmueble
      ? `Predio Crítico · ${selectedInmueble.id_inmueble}`
      : `${threatLabel} · ${zone.id_zona}`;

  const bars = [
    {
      label:
        activeThreat === "inundacion"
          ? "Amenaza (Lluvia / Arroyo)"
          : activeThreat === "deslizamiento"
            ? "Amenaza (Remoción / Talud)"
            : "Amenaza (Cobertura Vegetal)",
      pct: selectedFeature?.amenaza_pct ?? explain.amenaza_pct,
      color:
        activeThreat === "inundacion"
          ? "bg-sky-600"
          : activeThreat === "deslizamiento"
            ? "bg-amber-500"
            : "bg-rose-600",
    },
    {
      label: "Vulnerabilidad Física",
      pct: selectedFeature?.vuln_fisica_pct ?? explain.vuln_fisica_pct,
      color: "bg-orange-500",
    },
    {
      label: "Vulnerabilidad Social",
      pct: selectedFeature?.vuln_social_pct ?? explain.vuln_social_pct,
      color: "bg-amber-400",
    },
  ];

  return (
    <aside
      key={selectedFeature?.id ?? selectedInmueble?.id_inmueble ?? zone.id_zona}
      className="card-alcaldia animate-gentle-enter flex flex-col justify-between p-5 pb-6"
      aria-label="Panel de explicabilidad Ley 1523 de 2012"
    >
      <div>
        {/* Cabecera limpia en 2 filas */}
        <div className="flex items-center justify-between gap-2">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${threatBadgeStyle}`}
          >
            <PulsoIcon name={visual.icon} className="h-3.5 w-3.5" />
            <span>{threatBadgeLabel}</span>
          </span>
          <div className="flex items-center gap-1.5">
            {isExplicitSelection && !onCloseDrawer && (
              <button
                type="button"
                onClick={onResetSelection}
                className="text-[11px] font-semibold text-ink-muted hover:text-navy-600"
              >
                Restablecer
              </button>
            )}
            {onCloseDrawer && (
              <button
                type="button"
                onClick={onCloseDrawer}
                aria-label="Cerrar panel de explicabilidad"
                className="flex h-7 w-7 items-center justify-center rounded-full border border-slate-200 bg-white text-sm font-bold text-slate-600 transition hover:bg-slate-100 hover:text-slate-900"
              >
                ×
              </button>
            )}
          </div>
        </div>

        <div className="mt-2.5">
          <h3 className="font-display text-lg font-bold leading-snug text-navy-600">
            {selectedFeature
              ? selectedFeature.titulo
              : selectedInmueble
                ? `${selectedInmueble.barrio || zone.nombre_zona}`
                : zone.nombre_zona}
          </h3>
          <p className="mt-0.5 text-xs font-medium text-ink-soft">
            {selectedFeature
              ? selectedFeature.subtitulo || zone.localidad
              : selectedInmueble
                ? `${selectedInmueble.localidad || zone.localidad} · ${selectedInmueble.num_personas} personas · ${selectedInmueble.personas_vulnerables} vulnerables (Ley 1581)`
                : `${zone.localidad}${zone.umbral_lluvia_mm_h ? ` · Umbral ${zone.umbral_lluvia_mm_h} mm/h` : ""}`}
          </p>
        </div>

        {/* Puntaje Principal /100 + Severidad + Medida Oficial */}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-baseline gap-2">
            <span className={`font-display text-4xl font-bold tabular-nums ${nivelStyle.text}`}>
              {activeScore}
              <span className="text-lg font-semibold text-ink-muted">/100</span>
            </span>
            <span className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${nivelStyle.pill}`}>
              {activeNivel}
            </span>
          </div>

          <span
            className={`rounded-lg px-2.5 py-1 text-[11px] font-bold tracking-wide shadow-xs ${MEASURE_BADGE[activeMedida]}`}
          >
            {activeMedida}
          </span>
        </div>

        {/* 3 Barras de Descomposición Ley 1523 */}
        <div className="mt-4 space-y-2.5">
          {bars.map((bar) => (
            <div key={bar.label}>
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-navy-600">{bar.label}</span>
                <strong className="tabular-nums text-navy-600">{bar.pct}%</strong>
              </div>
              <div className="mt-1 h-2 overflow-hidden rounded-full bg-navy-50">
                <div
                  className={`animate-bar h-full rounded-full ${bar.color}`}
                  style={{ width: `${bar.pct}%` }}
                />
              </div>
            </div>
          ))}
        </div>

        {/* Detalle de Evaluación Ley 1523 */}
        <div className="mt-4 rounded-xl border border-navy-100 bg-[#f8fafc] p-3.5">
          <div className="flex items-center gap-2">
            <PulsoIconBadge icon={visual.icon} tone={visual.tone} variant="solid" size="sm" />
            <p className="text-xs font-bold text-navy-600">
              Detalle de Evaluación Ley 1523 de 2012
            </p>
          </div>
          <ul className="mt-2.5 space-y-1.5 text-[11px] leading-relaxed text-ink-soft">
            {selectedFeature?.efecto && (
              <li className="flex gap-1.5 font-medium text-navy-600">
                <span className="font-bold text-navy-500">•</span>
                <span>{selectedFeature.efecto}</span>
              </li>
            )}
            {selectedFeature?.detalle && (
              <li className="flex gap-1.5">
                <span className="font-bold text-navy-400">•</span>
                <span>{selectedFeature.detalle}</span>
              </li>
            )}
            {explain.detalles_ley1523.map((line) => (
              <li key={line} className="flex gap-1.5">
                <span className="font-bold text-navy-400">•</span>
                <span>{line}</span>
              </li>
            ))}
          </ul>

          <div className="mt-3 flex items-center justify-between border-t border-navy-100 pt-2 text-[11px] font-semibold">
            <span className="text-navy-600">
              {zone.total_inmuebles} viviendas totales
            </span>
            <span className="text-red-600">
              {zone.conteos_por_nivel.CRITICO} crítico · {zone.conteos_por_nivel.ALTO} alto
            </span>
          </div>
        </div>
      </div>

      {/* CTAs Inferiores del Mockup: Ver Ficha Completa + Descargar Reporte PDF */}
      <div className="mt-4 space-y-2.5">
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => onOpenFicha(explain.demo_ficha_codigo)}
            className="btn-pulso btn-pulso-primary w-full px-3 text-[11px]"
          >
            <PulsoIcon name="idCard" className="h-3.5 w-3.5 text-yellow-400" />
            <span>Ver Ficha Completa</span>
          </button>

          <button
            type="button"
            onClick={onPrintReport}
            className="btn-pulso btn-pulso-outline w-full px-3 text-[11px]"
          >
            <PulsoIcon name="layers" className="h-3.5 w-3.5 text-navy-600" />
            <span>Descargar Reporte PDF</span>
          </button>
        </div>

        <div className="flex items-center gap-2 rounded-xl border border-green-200 bg-green-50/75 px-3 py-2 text-[10px] leading-snug text-navy-600">
          <PulsoIconBadge icon="shieldCheck" tone="green" variant="solid" size="sm" />
          <span>
            <strong className="text-green-700">Ley 1581:</strong> Agregados zonales sin
            datos personales ni coordenadas prediales.
          </span>
        </div>
      </div>
    </aside>
  );
}
