import { useEffect } from "react";
import { PulsoIcon } from "../ui/PulsoIcon";
import { PulsoIconBadge } from "../ui/PulsoIconBadge";

interface EtlAuditBadgeModalProps {
  open: boolean;
  onClose: () => void;
}

const PUBLIC_ETL_CHECKS = [
  {
    title: "Registros brutos → dataset limpio",
    detail: "915 registros iniciales depurados a 910 inmuebles verificados (5 duplicados removidos).",
  },
  {
    title: "Corrección espacial (lat/lon invertidas)",
    detail: "3 geometrías con latitud/longitud invertidas restauradas dentro del polígono de Barranquilla.",
  },
  {
    title: "Normalización territorial de barrios",
    detail: "6 nombres de barrios unificados a catálogo oficial y 14 zonas (ZI, ZD, ZF) validadas.",
  },
  {
    title: "Imputación documentada de vacíos",
    detail: "15 valores de material y 22 estados estructurales imputados con bitácora auditable.",
  },
  {
    title: "Garantía Ley 1581 de 2012 (Cero PII)",
    detail: "Portal ciudadano expone exclusivamente agregados zonales sin teléfonos, cédulas ni predios.",
  },
] as const;

export function EtlAuditBadgeModal({ open, onClose }: EtlAuditBadgeModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="no-print fixed inset-0 z-50 flex items-center justify-center bg-navy-700/45 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="public-etl-audit-title"
      onClick={onClose}
    >
      <div
        className="animate-gentle-enter w-full max-w-lg rounded-2xl border border-navy-100 bg-white p-5 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <PulsoIconBadge icon="shieldCheck" tone="green" variant="solid" size="md" />
            <div>
              <span className="badge-clean bg-green-50 text-green-700">
                Auditoría ETL 5/5 Verificada
              </span>
              <h2
                id="public-etl-audit-title"
                className="mt-1 font-display text-lg font-bold text-navy-600"
              >
                Integridad de Datos Públicos (HU-02)
              </h2>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar resumen de auditoría ETL"
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-navy-100 text-navy-600 transition hover:bg-navy-50"
          >
            <PulsoIcon name="x" className="h-4 w-4" />
          </button>
        </div>

        <ul className="mt-4 space-y-2.5">
          {PUBLIC_ETL_CHECKS.map((check) => (
            <li
              key={check.title}
              className="flex items-start gap-2.5 rounded-xl border border-navy-100/80 bg-[#f8fafc] p-3"
            >
              <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-green-500 text-white">
                <PulsoIcon name="check" className="h-3 w-3" />
              </span>
              <div>
                <p className="text-xs font-bold text-navy-600">{check.title}</p>
                <p className="mt-0.5 text-[11px] leading-relaxed text-ink-soft">
                  {check.detail}
                </p>
              </div>
            </li>
          ))}
        </ul>

        <div className="mt-4 flex items-center justify-between gap-2 border-t border-navy-100 pt-3">
          <span className="text-[11px] font-medium text-ink-soft">
            Resumen agregado sin información personal (Ley 1581).
          </span>
          <button
            type="button"
            onClick={onClose}
            className="btn-pulso btn-pulso-primary"
          >
            Entendido
          </button>
        </div>
      </div>
    </div>
  );
}
