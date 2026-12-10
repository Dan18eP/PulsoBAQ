/**
 * Fondo institucional con patrón ambiental vectorial (curvas topográficas del Río Magdalena,
 * trazos botánicos suaves y halos atmosféricos sin imágenes estáticas sueltas).
 */
export function AmbientBackdrop() {
  return (
    <div
      className="no-print pointer-events-none fixed inset-0 -z-10 overflow-hidden"
      aria-hidden="true"
    >
      {/* Halos atmosféricos ambientales (verde botánico, azul río y acento solar cálido) */}
      <div className="ambient-blob-green absolute -left-24 -top-24 h-[420px] w-[420px] rounded-full bg-green-500/[0.08] blur-3xl" />
      <div className="ambient-blob-sky absolute -right-28 top-1/4 h-[460px] w-[460px] rounded-full bg-sky-500/[0.07] blur-3xl" />
      <div className="ambient-blob-sun absolute bottom-0 left-1/3 h-[340px] w-[520px] rounded-full bg-yellow-400/[0.06] blur-3xl" />

      {/* Acentos lineales discretos MIV (sin PNG estático en esquina) */}
      <div className="absolute bottom-0 left-0 h-24 w-28 border-b-4 border-l-4 border-green-500/20" />
      <div className="absolute right-0 top-[68px] h-24 w-32 border-r-4 border-t-4 border-navy-600/10" />

      {/* Microtexto editorial lateral MIV Barranquilla */}
      <span className="miv-vertical-caption fixed bottom-24 left-2 hidden text-[10px] font-bold tracking-[0.35em] text-navy-600/40 xl:block">
        BARRANQUILLA.GOV.CO
      </span>
    </div>
  );
}
