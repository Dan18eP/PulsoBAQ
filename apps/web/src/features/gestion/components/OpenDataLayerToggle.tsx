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
    <div className="mt-2 border-t border-slate-200 pt-2">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <p className="text-xs font-semibold text-slate-800">
          Capas de Datos Abiertos (Barranquilla / datos.gov.co)
        </p>
        <button
          type="button"
          role="switch"
          aria-checked={enabled}
          aria-label="Activar capas de datos abiertos"
          onClick={() => onToggle(!enabled)}
          className={`relative inline-flex h-7 w-12 shrink-0 cursor-pointer items-center rounded-full border transition-colors focus:outline-none focus:ring-2 focus:ring-sky-400 ${
            enabled
              ? "border-sky-700 bg-sky-700"
              : "border-slate-400 bg-slate-400"
          }`}
        >
          <span
            className={`inline-block h-5 w-5 transform rounded-full transition-transform ${
              enabled
                ? "translate-x-6 bg-white"
                : "translate-x-1 bg-slate-100"
            }`}
          />
        </button>
        <p className="text-xs text-slate-600">Estas capas aportan contexto al mapa. Los indicadores oficiales conservan sus cifras.</p>
      </div>

      {enabled && (
        <div className="mt-3 space-y-3 border-t border-slate-200 pt-2.5">
          <div className="flex flex-wrap gap-2">
            {layers.map((layer) => (
              <button
                key={layer.id}
                type="button"
                aria-pressed={layer.enabled}
                onClick={() => onToggleSubLayer?.(layer.id)}
                className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs transition ${
                  layer.enabled
                    ? "border-sky-200 bg-sky-50 text-sky-800"
                    : "border-slate-200 bg-slate-50 text-slate-600 hover:border-slate-300"
                }`}
              >
                <span
                  className={`h-2 w-2 rounded-full ${
                    layer.enabled ? "bg-sky-400" : "bg-slate-100"
                  }`}
                />
                <span className="font-medium">{layer.label}</span>
                <span className="text-[10px] text-slate-600">
                  ({layer.recordsHint})
                </span>
              </button>
            ))}
          </div>

          {/* Resumen de fuentes reales ingeridas en HU-04 (manifest.json) */}
          <div className="grid grid-cols-2 gap-2 text-[11px] sm:grid-cols-4">
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-2">
              <span className="text-slate-600">Arroyos MiCiudad</span>
              <p className="font-mono font-bold text-sky-800">
                {fuentes.arroyos.registros - 3} de {fuentes.arroyos.registros}{" "}
                cauces
              </p>
              <p className="text-[10px] text-slate-500">
                3 registros sin geometría
              </p>
            </div>
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-2">
              <span className="text-slate-600">Barrios del POT</span>
              <p className="font-mono font-bold text-sky-800">
                {fuentes.barrios_pot.registros} polígonos
              </p>
            </div>
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-2">
              <span className="text-slate-600">Amenaza Inundación</span>
              <p className="font-mono font-bold text-sky-800">
                {fuentes.amenazas_1.registros.toLocaleString("es-CO")} zonas
              </p>
            </div>
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-2">
              <span className="text-slate-600">Remoción en Masa</span>
              <p className="font-mono font-bold text-sky-800">
                {fuentes.amenazas_2.registros.toLocaleString("es-CO")} zonas
              </p>
            </div>
          </div>

          {/* Estaciones de Bomberos Reales de Barranquilla (`bomberos.geojson`) */}
          {isLayerActive("bomberos_miciudad") && (
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-2.5">
              <p className="text-[11px] font-semibold text-sky-800">
                Estaciones de bomberos ({bomberos.length} sedes)
              </p>
              <div className="mt-1.5 grid grid-cols-1 gap-1.5 sm:grid-cols-2 lg:grid-cols-3">
                {bomberos.map((b, idx) => (
                  <div
                    key={b.id ?? idx}
                    className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px]"
                  >
                    <p className="font-semibold text-slate-900">
                      {b.properties.nombre}
                    </p>
                    <p className="text-slate-600">
                      {b.properties.direccion} · {b.properties.nombre_barrio}
                    </p>
                    <p className="text-[10px] text-sky-800">
                      Tel: {b.properties.telefonos}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Planes Comunitarios de Gestión del Riesgo (`9hmq-wa9y`) */}
          {isLayerActive("planes_comunitarios") && (
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-2.5">
              <p className="text-[11px] font-semibold text-emerald-800">
                Planes comunitarios distritales ({planes.length} barrios)
              </p>
              <div className="mt-1.5 max-h-36 space-y-1.5 overflow-y-auto text-[11px]">
                {planes.slice(0, 8).map((p) => (
                  <div
                    key={p.no}
                    className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5"
                  >
                    <p className="font-semibold text-slate-800">
                      {p.barrio}{" "}
                      <span className="font-normal text-slate-600">
                        ({p.localidad})
                      </span>
                    </p>
                    {p.puntos_de_encuentro && (
                      <p className="mt-0.5 truncate text-slate-700">
                        <strong>Puntos encuentro:</strong>{" "}
                        {p.puntos_de_encuentro.replace(/\s+/g, " ").trim()}
                      </p>
                    )}
                    {p.rutas_de_evacuaci_n && (
                      <p className="truncate text-slate-600">
                        <strong>Rutas evacuación:</strong>{" "}
                        {p.rutas_de_evacuaci_n.replace(/\s+/g, " ").trim()}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

        </div>
      )}
    </div>
  );
}
