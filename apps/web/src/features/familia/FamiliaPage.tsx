import { useEffect, useState } from "react";
import { PulsoIcon } from "../../components/ui/PulsoIcon";
import { PulsoIconBadge } from "../../components/ui/PulsoIconBadge";
import { fetchPublicSummary } from "../consulta/consultaApi";
import type { PublicZoneAggregate } from "../consulta/types";
import { VERIFIED_PUBLIC_SUMMARY } from "../consulta/verifiedPublicData";
import { FamiliaPortalPanel } from "./FamiliaPortalPanel";

interface FamiliaPageProps {
  initialCodigo?: string;
  onNavigate: (to: string) => void;
}

export function FamiliaPage({ initialCodigo = "", onNavigate }: FamiliaPageProps) {
  const [zones, setZones] = useState<readonly PublicZoneAggregate[]>(
    VERIFIED_PUBLIC_SUMMARY.zonas,
  );

  useEffect(() => {
    let active = true;
    fetchPublicSummary()
      .then((res) => {
        if (active && res.summary.zonas.length > 0) {
          setZones(res.summary.zonas);
        }
      })
      .catch(() => {
        // Mantiene el resumen verificado inicial si el API aún no responde
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="mx-auto max-w-7xl space-y-5 px-4 py-5 sm:px-6 sm:py-6">
      <section className="no-print relative overflow-hidden rounded-2xl bg-navy-600 p-5 text-white shadow-sm sm:p-6">
        <span
          aria-hidden="true"
          className="pointer-events-none absolute bottom-0 right-0 h-3 w-1/3 bg-green-500"
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute bottom-3 right-0 h-1.5 w-1/6 bg-yellow-400"
        />
        <div className="relative flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-4">
            <PulsoIconBadge
              icon="idCard"
              tone="yellow"
              variant="solid"
              size="lg"
              className="hidden sm:inline-flex"
            />
            <div className="animate-gentle-enter">
              <span
                className="mb-3 flex h-1.5 w-20 overflow-hidden rounded-full"
                aria-hidden="true"
              >
                <span className="flex-1 bg-red-500" />
                <span className="flex-1 bg-yellow-400" />
                <span className="flex-1 bg-green-500" />
              </span>
              <h1 className="font-display text-2xl font-bold sm:text-3xl">
                Cuenta Familia y Emergencias
              </h1>
              <p className="mt-1 max-w-2xl text-xs leading-relaxed text-navy-100 sm:text-sm">
                Ingresa con tu código de ficha y PIN, o registra tu hogar bajo Ley 1581 de 2012
                para actualizar tu perfil de rescate y priorizar la atención de Bomberos.
              </p>
            </div>
          </div>

          <div className="flex shrink-0 flex-col items-start gap-2 sm:items-end">
            <img
              src="/brand/alcaldia-barranquilla-blanco.png"
              alt="Alcaldía de Barranquilla"
              className="hidden h-9 w-auto object-contain opacity-95 sm:block"
            />
            <button
              type="button"
              onClick={() => onNavigate("/ficha")}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-yellow-300 underline-offset-4 transition hover:text-white hover:underline"
            >
              <span>Consulta rápida solo por código</span>
              <PulsoIcon name="chevronRight" className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </section>

      <div className="animate-gentle-enter">
        <FamiliaPortalPanel zones={zones} initialCodigo={initialCodigo} />
      </div>
    </div>
  );
}
