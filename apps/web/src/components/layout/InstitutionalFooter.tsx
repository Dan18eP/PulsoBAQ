import { PulsoIcon } from "../ui/PulsoIcon";

/** Bloque de dependencia según MIV P.26: Alcaldía + regla + Oficina de Gestión del Riesgo. */
export function InstitutionalFooter() {
  return (
    <footer className="no-print mb-[4.75rem] bg-navy-600 text-white lg:mb-0">
      <div className="mx-auto flex max-w-7xl flex-col gap-4 px-4 py-6 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <div className="flex items-center gap-4">
          <img
            src="/brand/alcaldia-barranquilla-blanco.png"
            alt="Alcaldía de Barranquilla"
            className="h-9 w-auto object-contain"
          />
          <span className="h-10 w-0.5 rounded-full bg-yellow-400" aria-hidden="true" />
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.18em]">
              Oficina de Gestión del Riesgo
            </p>
            <p className="text-[11px] text-navy-100">
              Ley 1523 de 2012 · Ley 1581 de 2012
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2 text-xs font-semibold">
          <a
            href="tel:123"
            className="inline-flex items-center gap-1.5 rounded-xl bg-white/10 px-3 py-2 transition hover:bg-white/20"
          >
            <PulsoIcon name="phone" className="h-3.5 w-3.5 text-green-400" />
            Emergencias 123
          </a>
          <a
            href="tel:119"
            className="inline-flex items-center gap-1.5 rounded-xl bg-white/10 px-3 py-2 transition hover:bg-white/20"
          >
            <PulsoIcon name="flame" className="h-3.5 w-3.5 text-red-400" />
            Bomberos 119
          </a>
        </div>
      </div>
    </footer>
  );
}
