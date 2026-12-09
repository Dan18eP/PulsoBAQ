import { useState } from "react";
import type { TipoAmenaza } from "../../../components/map/types";

interface ThreatGuide {
  id: TipoAmenaza;
  title: string;
  subtitle: string;
  accentClasses: string;
  before: string[];
  during: string[];
  avoid: string[];
}

const THREAT_GUIDES: ThreatGuide[] = [
  {
    id: "inundacion",
    title: "Inundación por Desbordamiento y Arroyos",
    subtitle: "Zonas ZI-01 a ZI-07 · Respuesta en minutos ante lluvias sobre umbral",
    accentClasses: "border-sky-500/40 bg-sky-500/10 text-sky-300",
    before: [
      "Mantén limpios desagües, techos y canales; evita disponer residuos cerca del cauce.",
      "Guarda documentos de identidad, fórmulas médicas y linterna en bolsa impermeable elevada.",
      "Identifica la ruta hacia una zona alta del barrio y el punto de encuentro comunitario.",
    ],
    during: [
      "Si la lluvia supera el umbral de tu zona (20–40 mm/h), suspende desplazamientos y sube objetos esenciales.",
      "Desconecta el interruptor eléctrico principal si el agua empieza a ingresar a la vivienda.",
      "Prioriza la evacuación temprana de menores de 5 años, adultos mayores y personas con discapacidad.",
    ],
    avoid: [
      "Nunca intentes cruzar un arroyo a pie, en moto ni en vehículo, aunque parezca poco profundo.",
      "No regreses a la vivienda hasta que cese la corriente y se verifique estabilidad estructural.",
    ],
  },
  {
    id: "deslizamiento",
    title: "Deslizamiento en Ladera (Remoción en Masa)",
    subtitle: "Zonas ZD-01 a ZD-05 · Vigilancia de taludes, grietas y lluvias acumuladas",
    accentClasses: "border-amber-500/40 bg-amber-500/10 text-amber-300",
    before: [
      "Revisa periódicamente muros, pisos y terreno en busca de grietas nuevas o inclinación de postes/árboles.",
      "Canaliza aguas lluvias y residuales para que no se infiltren directamente en el talud.",
      "Evita cortes o excavaciones informales en la base o corona de la ladera.",
    ],
    during: [
      "Ante ruidos subterráneos, desprendimiento de tierra o grietas súbitas, evacúa de inmediato en dirección lateral (nunca cuesta abajo).",
      "Alerta a tus vecinos inmediatos y reporta al equipo de Gestión del Riesgo o Línea 123.",
    ],
    avoid: [
      "No permanezcas dentro de viviendas con estado estructural comprometido durante tormentas prolongadas.",
      "No construyas ampliaciones sin visita y concepto técnico previo.",
    ],
  },
  {
    id: "incendio_forestal",
    title: "Incendio de Cobertura Vegetal",
    subtitle: "Zonas ZF-01 y ZF-02 · Temporada seca y bordes de vegetación urbana",
    accentClasses: "border-rose-500/40 bg-rose-500/10 text-rose-300",
    before: [
      "Mantén una franja limpia de maleza seca, madera o materiales inflamables alrededor de la vivienda.",
      "Conoce al menos dos rutas de salida despejadas en dirección contraria al viento predominante.",
    ],
    during: [
      "Si observas humo o llamas cercanas, llama de inmediato a Bomberos (119) indicando barrio y punto de referencia.",
      "Cierra puertas, ventanas y llaves de gas; cubre nariz y boca con un paño húmedo al evacuar.",
    ],
    avoid: [
      "Nunca realices quemas de basura, rastrojo ni lotes baldíos.",
      "No intentes apagar focos grandes sin equipo; prioriza poner a salvo a tu familia.",
    ],
  },
];

export function PreventionGuidePanel() {
  const [selectedGuide, setSelectedGuide] = useState<TipoAmenaza>("inundacion");
  const active =
    THREAT_GUIDES.find((g) => g.id === selectedGuide) ?? THREAT_GUIDES[0];

  return (
    <section
      id="seccion-guia"
      className="rounded-2xl border border-slate-800 bg-slate-900/85 p-4 sm:p-5"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <span className="text-[11px] font-semibold uppercase tracking-wider text-emerald-400">
            Prevención Comunitaria · Ley 1523
          </span>
          <h2 className="mt-0.5 text-base font-bold text-white sm:text-lg">
            Guía Práctica: ¿Qué hacer según la amenaza?
          </h2>
        </div>
        <div className="flex flex-wrap gap-1.5">
          <span className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs font-semibold text-slate-200">
            Emergencias: <strong className="text-emerald-300">123</strong> ·
            Bomberos: <strong className="text-rose-300">119</strong>
          </span>
        </div>
      </div>

      <div className="mt-3.5 grid grid-cols-1 gap-1.5 sm:grid-cols-3">
        {THREAT_GUIDES.map((g) => {
          const isSelected = g.id === active.id;
          return (
            <button
              key={g.id}
              type="button"
              onClick={() => setSelectedGuide(g.id)}
              className={`min-h-[46px] rounded-xl border px-3.5 py-2.5 text-left text-xs font-semibold transition ${
                isSelected
                  ? g.accentClasses
                  : "border-slate-800 bg-slate-950/70 text-slate-300 hover:bg-slate-800"
              }`}
            >
              {g.id === "inundacion"
                ? "1. Inundación y Arroyos"
                : g.id === "deslizamiento"
                  ? "2. Deslizamiento en Ladera"
                  : "3. Incendio Vegetal"}
            </button>
          );
        })}
      </div>

      <div className="mt-4 rounded-xl border border-slate-800 bg-slate-950/80 p-4">
        <h3 className="text-sm font-bold text-white">{active.title}</h3>
        <p className="mt-0.5 text-xs text-slate-400">{active.subtitle}</p>

        <div className="mt-3.5 grid gap-3 md:grid-cols-3">
          <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-3">
            <p className="text-xs font-bold text-emerald-300">
              Antes (Preparación)
            </p>
            <ul className="mt-2 space-y-1.5 text-xs leading-relaxed text-slate-200">
              {active.before.map((step) => (
                <li key={step} className="flex gap-2">
                  <span className="text-emerald-400">•</span>
                  <span>{step}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="rounded-xl border border-amber-500/20 bg-amber-500/5 p-3">
            <p className="text-xs font-bold text-amber-300">
              Durante la Alerta
            </p>
            <ul className="mt-2 space-y-1.5 text-xs leading-relaxed text-slate-200">
              {active.during.map((step) => (
                <li key={step} className="flex gap-2">
                  <span className="text-amber-400">•</span>
                  <span>{step}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="rounded-xl border border-rose-500/20 bg-rose-500/5 p-3">
            <p className="text-xs font-bold text-rose-300">Qué Evitar</p>
            <ul className="mt-2 space-y-1.5 text-xs leading-relaxed text-slate-200">
              {active.avoid.map((step) => (
                <li key={step} className="flex gap-2">
                  <span className="text-rose-400">✕</span>
                  <span>{step}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </section>
  );
}
