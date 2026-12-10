import bomberosData from "../openDataBomberos.json";
import manifestData from "../openDataManifest.json";
import planesComunitariosData from "../openDataPlanesComunitarios.json";
import type { OpenDataLayerOption } from "../types";

export interface OpenDataLayerToggleProps {
  enabled: boolean;
  onToggle: (nextEnabled: boolean) => void;
  layers: OpenDataLayerOption[];
  onToggleSubLayer?: (layerId: string) => void;
}

interface BomberoFeature {
  id?: number;
  properties: {
    nombre: string;
    direccion: string;
    telefonos: string;
    nombre_barrio: string;
    localidad: string;
    unidades: number | null;
  };
}

interface PlanComunitarioRecord {
  no: string;
  barrio: string;
  localidad: string;
  puntos_de_encuentro?: string;
  rutas_de_evacuaci_n?: string;
}

export function OpenDataLayerToggle({
  enabled,
  onToggle,
  layers,
  onToggleSubLayer,
}: OpenDataLayerToggleProps) {
  const bomberos = (
    bomberosData as unknown as { features: BomberoFeature[] }
  ).features;
  const planes = planesComunitariosData as unknown as PlanComunitarioRecord[];
  const fuentes = manifestData.fuentes;

  const isLayerActive = (id: string) =>
    layers.some((l) => l.id === id && l.enabled);

  return (
    <div className="rounded-xl border border-slate-800 bg-slate-900/90 p-3">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-sky-300">
              Contexto Territorial Abierto (HU-04 · Real)
            </span>
            <span className="rounded-full border border-slate-700 bg-slate-800 px-2 py-0.5 text-[10px] font-medium text-slate-300">
              100 % aislado del sample (910 predios / 14 zonas intactos)
            </span>
          </div>
          <p className="mt-0.5 text-xs text-slate-400">
            Consulta activos oficiales descargados en{" "}
            <code>data/open_data/</code> (MiCiudad Barranquilla y{" "}
            <code>datos.gov.co</code>) sin alterar KPIs ni el CSV oficial.
          </p>
        </div>

        <button
          type="button"
          role="switch"
          aria-checked={enabled}
          aria-label="Activar capas de datos abiertos"
          onClick={() => onToggle(!enabled)}
          className={`relative inline-flex h-7 w-12 shrink-0 cursor-pointer items-center rounded-full border transition-colors focus:outline-none focus:ring-2 focus:ring-sky-400 ${
            enabled
              ? "border-sky-400/60 bg-sky-500/30"
              : "border-slate-700 bg-slate-800"
          }`}
        >
          <span
            className={`inline-block h-5 w-5 transform rounded-full transition-transform ${
              enabled
                ? "translate-x-6 bg-sky-300"
                : "translate-x-1 bg-slate-400"
            }`}
          />
        </button>
      </div>

      {enabled && (
        <div className="mt-3 space-y-3 border-t border-slate-800 pt-2.5">
          <div className="flex flex-wrap gap-2">
            {layers.map((layer) => (
              <button
                key={layer.id}
                type="button"
                onClick={() => onToggleSubLayer?.(layer.id)}
                className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs transition ${
                  layer.enabled
                    ? "border-sky-500/50 bg-sky-500/15 text-sky-200"
                    : "border-slate-800 bg-slate-950 text-slate-400 hover:border-slate-700"
                }`}
              >
                <span
                  className={`h-2 w-2 rounded-full ${
                    layer.enabled ? "bg-sky-400" : "bg-slate-600"
                  }`}
                />
                <span className="font-medium">{layer.label}</span>
                <span className="text-[10px] text-slate-400">
                  ({layer.recordsHint})
                </span>
              </button>
            ))}
          </div>

          {/* Resumen de fuentes reales ingeridas en HU-04 (manifest.json) */}
          <div className="grid grid-cols-2 gap-2 text-[11px] sm:grid-cols-4">
            <div className="rounded-lg border border-slate-800 bg-slate-950/80 p-2">
              <span className="text-slate-400">Arroyos MiCiudad</span>
              <p className="font-mono font-bold text-sky-300">
                {fuentes.arroyos.registros - 3} de {fuentes.arroyos.registros}{" "}
                cauces
              </p>
              <p className="text-[10px] text-slate-500">
                3 registros sin geometría
              </p>
            </div>
            <div className="rounded-lg border border-slate-800 bg-slate-950/80 p-2">
              <span className="text-slate-400">Barrios POT (qui6-qeux)</span>
              <p className="font-mono font-bold text-sky-300">
                {fuentes.barrios_pot.registros} polígonos
              </p>
            </div>
            <div className="rounded-lg border border-slate-800 bg-slate-950/80 p-2">
              <span className="text-slate-400">Amenaza Inundación</span>
              <p className="font-mono font-bold text-sky-300">
                {fuentes.amenazas_1.registros.toLocaleString("es-CO")} zonas
              </p>
            </div>
            <div className="rounded-lg border border-slate-800 bg-slate-950/80 p-2">
              <span className="text-slate-400">Remoción en Masa</span>
              <p className="font-mono font-bold text-sky-300">
                {fuentes.amenazas_2.registros.toLocaleString("es-CO")} zonas
              </p>
            </div>
          </div>

          {/* Estaciones de Bomberos Reales de Barranquilla (`bomberos.geojson`) */}
          {isLayerActive("bomberos_miciudad") && (
            <div className="rounded-xl border border-slate-800 bg-slate-950/80 p-2.5">
              <p className="text-[11px] font-semibold text-sky-200">
                Estaciones de Bomberos Oficiales ({bomberos.length} sedes ·{" "}
                <code>MiCiudad MapServer/1</code>)
              </p>
              <div className="mt-1.5 grid grid-cols-1 gap-1.5 sm:grid-cols-2 lg:grid-cols-3">
                {bomberos.map((b, idx) => (
                  <div
                    key={b.id ?? idx}
                    className="rounded-lg border border-slate-800/90 bg-slate-900/80 px-2.5 py-1.5 text-[11px]"
                  >
                    <p className="font-semibold text-slate-100">
                      {b.properties.nombre}
                    </p>
                    <p className="text-slate-400">
                      {b.properties.direccion} · {b.properties.nombre_barrio}
                    </p>
                    <p className="text-[10px] text-sky-300">
                      Tel: {b.properties.telefonos}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Planes Comunitarios de Gestión del Riesgo (`9hmq-wa9y`) */}
          {isLayerActive("planes_comunitarios") && (
            <div className="rounded-xl border border-slate-800 bg-slate-950/80 p-2.5">
              <p className="text-[11px] font-semibold text-emerald-200">
                Planes Comunitarios Distritales ({planes.length} barrios ·{" "}
                <code>datos.gov.co/d/9hmq-wa9y</code>)
              </p>
              <div className="mt-1.5 max-h-36 space-y-1.5 overflow-y-auto text-[11px]">
                {planes.slice(0, 8).map((p) => (
                  <div
                    key={p.no}
                    className="rounded-lg border border-slate-800/90 bg-slate-900/80 px-2.5 py-1.5"
                  >
                    <p className="font-semibold text-slate-200">
                      {p.barrio}{" "}
                      <span className="font-normal text-slate-400">
                        ({p.localidad})
                      </span>
                    </p>
                    {p.puntos_de_encuentro && (
                      <p className="mt-0.5 truncate text-slate-300">
                        <strong>Puntos encuentro:</strong>{" "}
                        {p.puntos_de_encuentro.replace(/\s+/g, " ").trim()}
                      </p>
                    )}
                    {p.rutas_de_evacuaci_n && (
                      <p className="truncate text-slate-400">
                        <strong>Rutas evacuación:</strong>{" "}
                        {p.rutas_de_evacuaci_n.replace(/\s+/g, " ").trim()}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          <p className="text-[11px] text-slate-500">
            Citación verificada ({manifestData.ultima_ejecucion_utc}): Alcaldía
            Distrital de Barranquilla (<code>miciudad.barranquilla.gov.co</code>
            ) y Datos Abiertos Colombia (<code>datos.gov.co</code>).
          </p>
        </div>
      )}
    </div>
  );
}
