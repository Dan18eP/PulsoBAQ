import { useState } from 'react';
import { Map25D } from '../../components/map';
import { PulsoIcon } from '../../components/ui/PulsoIcon';
import { PulsoIconBadge } from '../../components/ui/PulsoIconBadge';
import { VERIFIED_ZONAS_GEOJSON } from '../consulta/verifiedZonasGeoJson';

interface CampoZoneMapProps {
  idZona: string;
  barrio: string;
}

export function CampoZoneMap({ idZona, barrio }: CampoZoneMapProps) {
  const [open, setOpen] = useState(false);

  return (
    <section className="card-alcaldia no-print p-4" aria-label="Referencia territorial de la zona">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <PulsoIconBadge icon="mapPin" tone="navy" variant="solid" size="sm" />
          <div>
            <p className="text-xs font-bold text-navy-600">
              Referencia zonal: {idZona} · {barrio}
            </p>
            <p className="text-[11px] text-ink-soft">
              Vista centrada en el polígono de la zona (sin coordenadas prediales).
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setOpen((prev) => !prev)}
          aria-expanded={open}
          className="btn-pulso btn-pulso-outline min-h-[40px]"
        >
          <PulsoIcon name="layers" className="h-3.5 w-3.5 text-navy-600" />
          <span>{open ? 'Ocultar mapa' : 'Ver zona en mapa'}</span>
        </button>
      </div>

      {open && (
        <div className="animate-gentle-enter mt-3 h-[230px] overflow-hidden rounded-xl border border-navy-100 sm:h-[290px]">
          <Map25D
            mode="campo"
            zonasGeoJson={VERIFIED_ZONAS_GEOJSON}
            selectedZonaId={idZona}
            defaultIsolateZone
            height="100%"
          />
        </div>
      )}
    </section>
  );
}
