import { useEffect, useState } from "react";
import { ArrowRight, PhoneCall } from "lucide-react";

interface PublicSummaryData {
  total_zonas: number;
  total_inmuebles: number;
  critico: number;
  alto: number;
  moderado: number;
  bajo: number;
}

interface HomePageProps {
  onNavigate: (to: string) => void;
}

const KPI_ITEMS = [
  {
    value: "910",
    label: "Inmuebles evaluados",
    detail: "Registros prediales verificados y georreferenciados",
  },
  {
    value: "14",
    label: "Zonas oficiales",
    detail: "Cobertura territorial priorizada en Barranquilla",
  },
  {
    value: "992 / 1.220",
    label: "Hogares con SMS",
    detail: "Consentimiento activo bajo Ley 1581 de 2012",
  },
  {
    value: "41",
    label: "Construcciones 2026",
    detail: "30 priorizadas para visita técnica en terreno",
  },
];

const THREAT_COVERAGE = [
  {
    title: "Arroyos e Inundaciones",
    count: "7 zonas",
    ratioWidth: "w-1/2",
    barColor: "bg-[#0284C7]",
    tintBg: "bg-sky-50/70",
    desc: "Seguimiento de cauces urbanos, escorrentía y puntos críticos durante precipitaciones intensas.",
    borderColor: "border-t-[#0284C7]",
  },
  {
    title: "Laderas y Deslizamientos",
    count: "5 zonas",
    ratioWidth: "w-[36%]",
    barColor: "bg-[#F59E0B]",
    tintBg: "bg-amber-50/70",
    desc: "Vigilancia de taludes, pendientes pronunciadas y estabilidad del terreno en sectores altos.",
    borderColor: "border-t-[#F59E0B]",
  },
  {
    title: "Cobertura Vegetal",
    count: "2 zonas",
    ratioWidth: "w-[14%]",
    barColor: "bg-[#EF4444]",
    tintBg: "bg-rose-50/70",
    desc: "Control preventivo en áreas periurbanas, bordes de reserva y zonas verdes vulnerables.",
    borderColor: "border-t-[#EF4444]",
  },
];

const MODULES = [
  {
    id: "ciudadano",
    number: "01",
    title: "Portal Ciudadano",
    audience: "Ciudadanía y familias",
    summary:
      "Consulta pública agregada por barrio y sector sin exponer datos personales.",
    details:
      "Permite verificar el nivel de amenaza del entorno, consultar la guía práctica qué hacer ante emergencias y revisar el semáforo familiar mediante código único bajo cumplimiento de la Ley 1581.",
    highlights: [
      "Mapa territorial con 14 zonas y cauces oficiales",
      "Guía de acción inmediata por tipo de amenaza",
      "Consulta controlada de ficha familiar sin PII",
    ],
  },
  {
    id: "gestion",
    number: "02",
    title: "Centro de Gestión del Riesgo",
    audience: "Equipo técnico distrital",
    summary:
      "Priorización territorial explicable y simulación de medidas de intervención.",
    details:
      "Integra el índice 0–100 por predio (Amenaza, Vulnerabilidad Física y Vulnerabilidad Social), auditoría de calidad de datos y simulador comparativo entre mitigación en sitio y reubicación.",
    highlights: [
      "910 inmuebles priorizados con explicabilidad Ley 1523",
      "Simulador Antes vs. Después con costeo de referencia",
      "Consola de alertas por umbral de lluvia y despacho SMS",
    ],
  },
  {
    id: "campo",
    number: "03",
    title: "Operación en Terreno",
    audience: "Inspectores en campo",
    summary:
      "Verificación directa en sitio de construcciones recientes y actualización en vivo.",
    details:
      "Organiza la cola priorizada de las 30 construcciones 2026 sin inspección previa, permite registrar visitas técnicas desde móvil y recalcula automáticamente el riesgo en el tablero central.",
    highlights: [
      "Cola priorizada de obras 2026 sin visita previa",
      "Registro estructurado de condiciones físicas en sitio",
      "Emisión de ficha familiar y actualización en tiempo real",
    ],
  },
];

function scrollToSection(id: string) {
  const el = document.getElementById(id);
  el?.scrollIntoView({ behavior: "smooth", block: "start" });
}

export function HomePage({ onNavigate }: HomePageProps) {
  const [activeModuleId, setActiveModuleId] = useState(MODULES[0].id);
  const [summary, setSummary] = useState<PublicSummaryData>({
    total_zonas: 14,
    total_inmuebles: 910,
    critico: 21,
    alto: 51,
    moderado: 364,
    bajo: 474,
  });

  useEffect(() => {
    let active = true;
    fetch("/api/public/summary")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active || !data) return;
        const dist = data.distribucion_riesgo ?? {};
        setSummary({
          total_zonas: Number(data.total_zonas ?? 14),
          total_inmuebles: Number(data.total_inmuebles ?? 910),
          critico: Number(dist.critico ?? 21),
          alto: Number(dist.alto ?? 51),
          moderado: Number(dist.moderado ?? 364),
          bajo: Number(dist.bajo ?? 474),
        });
      })
      .catch(() => {
        // Mantiene resumen verificado del dataset limpio si la API no responde
      });
    return () => {
      active = false;
    };
  }, []);

  const activeModule =
    MODULES.find((m) => m.id === activeModuleId) ?? MODULES[0];

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-slate-900">
      {/* Navbar superior fija y limpia */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-md">
        <div className="h-1 w-full bg-gradient-to-r from-red-600 via-yellow-400 to-green-600" />
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-6 py-3.5 lg:px-8">
          <button
            type="button"
            onClick={() => scrollToSection("resumen")}
            className="flex items-center gap-2.5 text-left"
          >
            <img
              src="/brand/pulsobq-symbol.png"
              alt="PulsoBQ"
              className="h-8 w-8 object-contain"
            />
            <div>
              <span className="block font-display text-sm font-bold leading-none text-[#0F172A]">
                PulsoBQ
              </span>
              <span className="block text-[11px] font-medium text-slate-500">
                Alcaldía de Barranquilla
              </span>
            </div>
          </button>

          <nav
            aria-label="Secciones de inicio"
            className="hidden items-center gap-6 md:flex"
          >
            <button
              type="button"
              onClick={() => scrollToSection("resumen")}
              className="text-xs font-semibold text-slate-600 transition-colors hover:text-[#0F172A]"
            >
              Resumen
            </button>
            <button
              type="button"
              onClick={() => scrollToSection("cobertura")}
              className="text-xs font-semibold text-slate-600 transition-colors hover:text-[#0F172A]"
            >
              Cobertura
            </button>
            <button
              type="button"
              onClick={() => scrollToSection("modulos")}
              className="text-xs font-semibold text-slate-600 transition-colors hover:text-[#0F172A]"
            >
              Módulos
            </button>
            <button
              type="button"
              onClick={() => scrollToSection("marco-legal")}
              className="text-xs font-semibold text-slate-600 transition-colors hover:text-[#0F172A]"
            >
              Marco Legal
            </button>
          </nav>

          <button
            type="button"
            onClick={() => onNavigate("/login")}
            className="inline-flex items-center gap-2 rounded-lg bg-[#0F172A] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-slate-800 active:scale-[0.98]"
          >
            <span>Iniciar sesión</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </header>

      <main>
        {/* Hero institucional limpio */}
        <section id="resumen" className="bg-[#0F172A] text-white">
          <div className="mx-auto grid max-w-7xl items-center gap-12 px-6 py-16 lg:grid-cols-12 lg:px-8 lg:py-20">
            <div className="lg:col-span-7">
              <div className="flex gap-1.5">
                <span className="h-1.5 w-9 rounded-full bg-[#EF4444]" />
                <span className="h-1.5 w-9 rounded-full bg-[#F59E0B]" />
                <span className="h-1.5 w-9 rounded-full bg-[#16A34A]" />
              </div>

              <h1 className="mt-6 font-display text-3xl font-bold leading-tight tracking-tight text-white sm:text-4xl lg:text-[2.75rem]">
                PulsoBQ — Prevención Inteligente del Riesgo Territorial
              </h1>

              <p className="mt-4 max-w-2xl text-base leading-relaxed text-slate-300">
                Plataforma de monitoreo territorial y coordinación operativa
                para Barranquilla. Integra vigilancia de arroyos, laderas y
                alertas tempranas bajo la Ley 1523 y la Ley 1581.
              </p>

              <div className="mt-8 flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={() => onNavigate("/login")}
                  className="inline-flex items-center gap-2 rounded-lg bg-[#16A34A] px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-green-500 active:scale-[0.98]"
                >
                  <span>Iniciar sesión</span>
                  <ArrowRight className="h-4 w-4" />
                </button>

                <button
                  type="button"
                  onClick={() => scrollToSection("modulos")}
                  className="inline-flex items-center gap-2 rounded-lg border border-white/20 px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-white/5 active:scale-[0.98]"
                >
                  <span>Ver cómo funciona</span>
                </button>
              </div>
            </div>

            {/* Resumen tabular limpio con divide-y */}
            <div className="lg:col-span-5">
              <div className="border-t border-white/15 pt-4">
                <div className="flex items-center justify-between pb-4">
                  <div>
                    <p className="text-xs font-medium uppercase tracking-wider text-slate-400">
                      Estado territorial
                    </p>
                    <p className="mt-1 font-display text-lg font-bold text-white">
                      {summary.total_zonas} Zonas Monitoreadas
                    </p>
                  </div>
                  <img
                    src="/brand/alcaldia-barranquilla-blanco.png"
                    alt="Alcaldía de Barranquilla"
                    className="h-8 w-auto object-contain opacity-90"
                  />
                </div>

                <dl className="divide-y divide-white/10 border-y border-white/10 text-sm">
                  <div className="flex items-center justify-between py-3">
                    <dt className="text-slate-300">Distribución por amenaza</dt>
                    <dd className="font-semibold text-white">
                      7 Inundación · 5 Ladera · 2 Vegetal
                    </dd>
                  </div>
                  <div className="flex items-center justify-between py-3">
                    <dt className="text-slate-300">
                      Semáforo predial ({summary.total_inmuebles})
                    </dt>
                    <dd className="flex flex-wrap items-center justify-end gap-1.5 text-xs font-semibold">
                      <span className="rounded bg-red-500/20 px-1.5 py-0.5 text-red-200">
                        {summary.critico} Crítico
                      </span>
                      <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-amber-200">
                        {summary.alto} Alto
                      </span>
                      <span className="rounded bg-sky-500/20 px-1.5 py-0.5 text-sky-200">
                        {summary.moderado} Mod
                      </span>
                      <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 text-emerald-200">
                        {summary.bajo} Bajo
                      </span>
                    </dd>
                  </div>
                  <div className="flex items-center justify-between py-3">
                    <dt className="text-slate-300">
                      Población en riesgo crítico
                    </dt>
                    <dd className="font-semibold text-white">160 personas</dd>
                  </div>
                  <div className="flex items-center justify-between py-3">
                    <dt className="text-slate-300">
                      Pico de lluvia registrado
                    </dt>
                    <dd className="font-semibold text-white">
                      47.0 mm/h (EST-04)
                    </dd>
                  </div>
                </dl>
              </div>
            </div>
          </div>
        </section>

        {/* Franja de métricas abierta */}
        <section className="border-b border-slate-200 bg-white">
          <div className="mx-auto grid max-w-7xl grid-cols-1 divide-y divide-slate-200 px-6 sm:grid-cols-2 sm:divide-x sm:divide-y-0 lg:grid-cols-4 lg:px-8">
            {KPI_ITEMS.map((kpi) => (
              <div key={kpi.label} className="py-7 sm:px-6 first:sm:pl-0 last:sm:pr-0">
                <p className="font-display text-3xl font-bold tracking-tight text-[#0F172A]">
                  {kpi.value}
                </p>
                <p className="mt-1 text-sm font-semibold text-slate-900">
                  {kpi.label}
                </p>
                <p className="mt-1 text-xs leading-relaxed text-slate-500">
                  {kpi.detail}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* Cobertura territorial sin tarjetas (border-t editorial) */}
        <section id="cobertura" className="mx-auto max-w-7xl px-6 py-16 lg:px-8">
          <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-end">
            <h2 className="font-display text-2xl font-bold tracking-tight text-[#0F172A]">
              Cobertura por amenaza en Barranquilla
            </h2>
            <p className="text-xs font-medium text-slate-500">
              14 zonas oficiales priorizadas
            </p>
          </div>

          <div className="mt-8 grid gap-6 md:grid-cols-3">
            {THREAT_COVERAGE.map((item) => (
              <div
                key={item.title}
                className={`border-t-2 p-6 ${item.borderColor} ${item.tintBg}`}
              >
                <div className="flex items-baseline justify-between gap-2">
                  <h3 className="font-display text-base font-bold text-[#0F172A]">
                    {item.title}
                  </h3>
                  <span className="text-xs font-bold text-slate-700">
                    {item.count}
                  </span>
                </div>
                <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-slate-200/80">
                  <div className={`h-full rounded-full ${item.barColor} ${item.ratioWidth}`} />
                </div>
                <p className="mt-3 text-sm leading-relaxed text-slate-600">
                  {item.desc}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* Sección interactiva: ¿Cómo funciona PulsoBQ? */}
        <section
          id="modulos"
          className="border-t border-slate-200 bg-slate-50 py-16 lg:py-20"
          style={{
            backgroundImage:
              "radial-gradient(circle at 92% 12%, rgba(2, 132, 199, 0.06), transparent 35%), radial-gradient(circle at 8% 88%, rgba(245, 158, 11, 0.06), transparent 35%)",
          }}
        >
          <div className="mx-auto max-w-7xl px-6 lg:px-8">
            <div className="max-w-2xl">
              <h2 className="font-display text-2xl font-bold tracking-tight text-[#0F172A] sm:text-3xl">
                ¿Cómo funciona PulsoBQ?
              </h2>
              <p className="mt-2 text-sm text-slate-600">
                Selecciona un entorno para conocer su alcance y flujo operativo.
              </p>
            </div>

            <div className="mt-10 grid gap-8 lg:grid-cols-12">
              {/* Selector lateral */}
              <div className="divide-y divide-slate-200 border-y border-slate-200 lg:col-span-5">
                {MODULES.map((mod) => {
                  const isActive = mod.id === activeModule.id;
                  return (
                    <button
                      key={mod.id}
                      type="button"
                      onClick={() => setActiveModuleId(mod.id)}
                      className={`flex w-full items-start gap-4 border-l-4 px-4 py-5 text-left transition-colors ${
                        isActive
                          ? "border-l-[#16A34A] bg-white"
                          : "border-l-transparent bg-white/60 hover:bg-white"
                      }`}
                    >
                      <span
                        className={`font-display text-lg font-bold ${
                          isActive ? "text-[#16A34A]" : "text-slate-400"
                        }`}
                      >
                        {mod.number}
                      </span>
                      <div>
                        <p className="font-display text-base font-bold text-[#0F172A]">
                          {mod.title}
                        </p>
                        <p className="mt-0.5 text-xs text-slate-500">
                          {mod.audience}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Panel de detalle limpio con borde 1px */}
              <div className="border border-slate-200 bg-[#F8FAFC] p-8 lg:col-span-7">
                <p className="text-xs font-semibold uppercase tracking-wider text-[#16A34A]">
                  {activeModule.number} · {activeModule.audience}
                </p>
                <h3 className="mt-2 font-display text-2xl font-bold text-[#0F172A]">
                  {activeModule.title}
                </h3>
                <p className="mt-3 text-sm leading-relaxed text-slate-700">
                  {activeModule.details}
                </p>

                <dl className="mt-6 divide-y divide-slate-200 border-t border-slate-200">
                  {activeModule.highlights.map((item) => (
                    <div key={item} className="py-3 text-sm text-slate-700">
                      {item}
                    </div>
                  ))}
                </dl>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Cierre unificado con Footer en #0F172A */}
      <footer id="marco-legal" className="bg-[#0F172A] text-slate-300">
        <div className="h-1 w-full bg-gradient-to-r from-red-600 via-yellow-400 to-green-600" />
        <div className="mx-auto max-w-7xl px-6 py-16 lg:px-8">
          <div className="flex flex-col items-start justify-between gap-8 lg:flex-row lg:items-center">
            <div className="max-w-2xl">
              <p className="text-xs font-semibold uppercase tracking-wider text-emerald-400">
                Ley 1523 de 2012 · Ley 1581 de 2012
              </p>
              <h2 className="mt-2 font-display text-2xl font-bold text-white">
                Gestión del riesgo con protección de datos personales
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-slate-300">
                La consulta pública expone únicamente indicadores agregados por
                zona y barrio sin datos personales. Los módulos operativos de
                Centro de Gestión y Operación en Terreno operan bajo control de
                acceso por roles.
              </p>
            </div>

            <button
              type="button"
              onClick={() => onNavigate("/login")}
              className="inline-flex shrink-0 items-center gap-2 rounded-lg bg-[#16A34A] px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-green-500 active:scale-[0.98]"
            >
              <span>Iniciar sesión</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>

          <div className="mt-12 flex flex-col items-start justify-between gap-4 border-t border-white/10 pt-8 text-xs sm:flex-row sm:items-center">
            <div className="flex items-center gap-3">
              <img
                src="/brand/alcaldia-barranquilla-blanco.png"
                alt="Alcaldía Distrital de Barranquilla"
                className="h-7 w-auto object-contain"
              />
              <span className="text-slate-300">
                © 2026 Alcaldía Distrital de Barranquilla · Sistema PulsoBQ
              </span>
            </div>

            <div className="inline-flex items-center gap-2 font-semibold text-white">
              <PhoneCall className="h-3.5 w-3.5 text-red-400" />
              <span>123 Emergencias · 119 Bomberos</span>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}
