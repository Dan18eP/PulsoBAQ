import { useState } from "react";
import type { TipoAmenaza } from "../../../components/map/types";

interface ThreatGuide {
  id: TipoAmenaza;
  title: string;
  subtitle: string;
  before: string[];
  during: string[];
  avoid: string[];
}

const THREAT_GUIDES: ThreatGuide[] = [
  {
    id: "inundacion",
    title: "Inundación por Desbordamiento y Arroyos",
    subtitle: "Zonas ZI-01 a ZI-07 · Lluvias sobre umbral (20–40 mm/h)",
    before: [
      "Mantén limpios desagües, techos y canales; evita disponer residuos cerca del cauce.",
      "Guarda documentos de identidad, fórmulas médicas y linterna en bolsa impermeable elevada.",
      "Identifica la ruta hacia una zona alta del barrio y el punto de encuentro comunitario.",
    ],
    during: [
      "Si la lluvia supera el umbral de tu zona, suspende desplazamientos y sube objetos esenciales.",
      "Desconecta el interruptor eléctrico principal si el agua empieza a ingresar a la vivienda.",
      "Prioriza la evacuación temprana de menores de 5 años, adultos mayores y personas con discapacidad.",
    ],
    avoid: [
      "Nunca intentes cruzar un arroyo a pie, en moto ni en vehículo.",
      "No regreses a la vivienda hasta que cese la corriente y se verifique estabilidad.",
    ],
  },
  {
    id: "deslizamiento",
    title: "Deslizamiento en Ladera (Remoción en Masa)",
    subtitle: "Zonas ZD-01 a ZD-05 · Vigilancia de taludes y grietas",
    before: [
      "Revisa muros, pisos y terreno en busca de grietas nuevas o inclinación de postes.",
      "Canaliza aguas lluvias para que no se infiltren directamente en el talud.",
      "Evita excavaciones informales en la base o corona de la ladera.",
    ],
    during: [
      "Ante ruidos subterráneos o grietas súbitas, evacúa en dirección lateral (nunca cuesta abajo).",
      "Alerta a tus vecinos inmediatos y reporta al equipo de Gestión del Riesgo o Línea 123.",
    ],
    avoid: [
      "No permanezcas dentro de viviendas comprometidas durante tormentas prolongadas.",
      "No construyas ampliaciones sin visita técnica previa.",
    ],
  },
  {
    id: "incendio_forestal",
    title: "Incendio de Cobertura Vegetal",
    subtitle: "Zonas ZF-01 y ZF-02 · Temporada seca y bordes de vegetación",
    before: [
      "Mantén una franja limpia de maleza seca o materiales inflamables alrededor de la vivienda.",
      "Conoce al menos dos rutas de salida despejadas en dirección contraria al viento.",
    ],
    during: [
      "Si observas humo o llamas cercanas, llama de inmediato a Bomberos (119) indicando tu barrio.",
      "Cierra puertas, ventanas y llaves de gas; cubre nariz y boca con paño húmedo al evacuar.",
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
    <section id="seccion-guia" className="card-alcaldia animate-gentle-enter">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <span className="badge-clean bg-green-50 text-green-700">
            Prevención Comunitaria · Ley 1523
          </span>
          <h2 className="mt-1 font-display text-lg font-bold text-navy-600">
            Guía Práctica: ¿Qué hacer según la amenaza?
          </h2>
        </div>
        <span className="badge-clean bg-navy-50 text-navy-600">
          Emergencias: <strong className="text-green-700">123</strong> ·
          Bomberos: <strong className="text-red-600">119</strong>
        </span>
      </div>

      <div className="mt-4">
        <md-chip-set aria-label="Seleccionar guía de amenaza">
          {THREAT_GUIDES.map((g) => (
            <md-filter-chip
              key={g.id}
              label={
                g.id === "inundacion"
                  ? "1. Inundación y Arroyos"
                  : g.id === "deslizamiento"
                    ? "2. Deslizamiento en Ladera"
                    : "3. Incendio Vegetal"
              }
              selected={selectedGuide === g.id || undefined}
              onClick={() => setSelectedGuide(g.id)}
            />
          ))}
        </md-chip-set>
      </div>

      <div
        key={active.id}
        className="animate-gentle-enter mt-4 rounded-2xl border border-navy-100 bg-[#f8f9fa] p-4"
      >
        <h3 className="font-display text-base font-bold text-navy-600">
          {active.title}
        </h3>
        <p className="mt-0.5 text-xs text-ink-soft">{active.subtitle}</p>

        <div className="mt-4 grid gap-3 md:grid-cols-3">
          <div className="rounded-xl border border-green-200 bg-white p-3.5">
            <p className="text-xs font-bold text-green-700">
              Antes (Preparación)
            </p>
            <ul className="mt-2 space-y-1.5 text-xs leading-relaxed text-navy-600">
              {active.before.map((step) => (
                <li key={step} className="flex gap-2">
                  <span className="font-bold text-green-600">•</span>
                  <span>{step}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="rounded-xl border border-yellow-200 bg-white p-3.5">
            <p className="text-xs font-bold text-yellow-700">
              Durante la Alerta
            </p>
            <ul className="mt-2 space-y-1.5 text-xs leading-relaxed text-navy-600">
              {active.during.map((step) => (
                <li key={step} className="flex gap-2">
                  <span className="font-bold text-yellow-700">•</span>
                  <span>{step}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="rounded-xl border border-red-200 bg-white p-3.5">
            <p className="text-xs font-bold text-red-700">Qué Evitar</p>
            <ul className="mt-2 space-y-1.5 text-xs leading-relaxed text-navy-600">
              {active.avoid.map((step) => (
                <li key={step} className="flex gap-2">
                  <span className="font-bold text-red-600">✕</span>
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
