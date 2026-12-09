import { useEffect, useState, type FormEvent } from "react";
import { fetchPublicFicha, updateFichaPreferences } from "../consultaApi";
import type {
  PreferredContactChannel,
  PublicFichaResponse,
  PublicSemaforo,
} from "../types";

interface FichaControladaCardProps {
  initialCodigo?: string;
}

const CONTACT_CHANNELS: PreferredContactChannel[] = [
  "WhatsApp",
  "SMS",
  "Llamada",
  "Visita presencial",
];

const DEMO_CODES = [
  { code: "FICHA-ZD01-DEMO", label: "Demo Ladera (Crítico)" },
  { code: "FICHA-ZI01-DEMO", label: "Demo Inundación (Alto)" },
  { code: "FICHA-ZF01-DEMO", label: "Demo Vegetal (Moderado)" },
] as const;

const SEMAFORO_STYLES: Record<
  PublicSemaforo,
  { badge: string; label: string; border: string }
> = {
  ROJO: {
    badge: "bg-red-600 text-white",
    label: "Semáforo Rojo · Riesgo Crítico",
    border: "border-red-200",
  },
  NARANJA: {
    badge: "bg-orange-500 text-white",
    label: "Semáforo Naranja · Riesgo Alto",
    border: "border-orange-200",
  },
  AMARILLO: {
    badge: "bg-yellow-400 text-navy-700",
    label: "Semáforo Amarillo · Riesgo Moderado",
    border: "border-yellow-200",
  },
  VERDE: {
    badge: "bg-green-500 text-white",
    label: "Semáforo Verde · Riesgo Bajo",
    border: "border-green-200",
  },
};

function normalizeChannel(raw: string): PreferredContactChannel {
  if (
    raw === "WhatsApp" ||
    raw === "SMS" ||
    raw === "Llamada" ||
    raw === "Visita presencial"
  ) {
    return raw;
  }
  return "WhatsApp";
}

export function FichaControladaCard({
  initialCodigo = "",
}: FichaControladaCardProps) {
  const [codigo, setCodigo] = useState(initialCodigo);
  const [activeCodigo, setActiveCodigo] = useState("");
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [prefErrorMsg, setPrefErrorMsg] = useState<string | null>(null);
  const [ficha, setFicha] = useState<PublicFichaResponse | null>(null);
  const [source, setSource] = useState<"api" | "demo" | null>(null);

  const [aceptaNotif, setAceptaNotif] = useState(false);
  const [canalPreferido, setCanalPreferido] =
    useState<PreferredContactChannel>("WhatsApp");
  const [savingPref, setSavingPref] = useState(false);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  const lookupCode = async (targetCode: string) => {
    const clean = targetCode.trim();
    if (!clean) return;
    setLoading(true);
    setErrorMsg(null);
    setPrefErrorMsg(null);
    setSavedNotice(null);

    try {
      const res = await fetchPublicFicha(clean);
      setActiveCodigo(clean);
      setFicha(res.ficha);
      setSource(res.source);
      setAceptaNotif(res.ficha.acepta_notificaciones);
      setCanalPreferido(normalizeChannel(res.ficha.canal_contacto_preferido));
    } catch (err) {
      setFicha(null);
      setActiveCodigo("");
      setErrorMsg(
        err instanceof Error
          ? err.message
          : "No se encontró el código de ficha ingresado.",
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (initialCodigo.trim()) {
      setCodigo(initialCodigo.trim());
      void lookupCode(initialCodigo.trim());
    }
  }, [initialCodigo]);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void lookupCode(codigo);
  };

  const handleSavePreferences = async () => {
    const targetCode = activeCodigo || codigo.trim();
    if (!ficha || !targetCode) return;
    setSavingPref(true);
    setSavedNotice(null);
    setPrefErrorMsg(null);
    try {
      await updateFichaPreferences(targetCode, {
        acepta_notificaciones: aceptaNotif,
        canal_contacto_preferido: canalPreferido,
      });
      const refreshed = await fetchPublicFicha(targetCode);
      setFicha(refreshed.ficha);
      setAceptaNotif(refreshed.ficha.acepta_notificaciones);
      setCanalPreferido(
        normalizeChannel(refreshed.ficha.canal_contacto_preferido),
      );
      setSavedNotice(
        refreshed.ficha.acepta_notificaciones
          ? `Preferencias confirmadas en servidor: recibirás avisos por ${refreshed.ficha.canal_contacto_preferido}.`
          : "Preferencia confirmada en servidor: notificaciones individuales desactivadas.",
      );
    } catch (err) {
      setPrefErrorMsg(
        err instanceof Error
          ? `No se pudo persistir en servidor: ${err.message}`
          : "No se pudo persistir la preferencia en el servidor.",
      );
    } finally {
      setSavingPref(false);
    }
  };

  const semStyle = ficha ? SEMAFORO_STYLES[ficha.semaforo] : null;

  return (
    <section id="seccion-ficha" className="card-alcaldia animate-gentle-enter">
      <div>
        <span className="badge-clean bg-navy-50 text-navy-600">
          Acceso Controlado · Habeas Data (Ley 1581 de 2012)
        </span>
        <h2 className="mt-1.5 font-display text-lg font-bold text-navy-600">
          Consultar Mi Ficha Familiar por Código
        </h2>
        <p className="mt-1 text-xs text-ink-soft">
          Ingresa el código entregado en visita técnica para revisar tu semáforo
          de riesgo, qué hacer y gestionar tu consentimiento de alertas sin
          exponer datos personales.
        </p>
      </div>

      <form
        onSubmit={handleSubmit}
        className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center"
      >
        <div className="flex-1">
          <md-outlined-text-field
            label="Código de ficha familiar"
            type="text"
            value={codigo}
            onInput={(e) =>
              setCodigo((e.currentTarget as HTMLInputElement).value)
            }
            placeholder="Ej. código exacto o FICHA-ZD01-DEMO"
            class="w-full"
          />
        </div>
        <md-filled-button
          type="submit"
          disabled={loading || !codigo.trim()}
        >
          {loading ? "Consultando..." : "Consultar Ficha"}
        </md-filled-button>
      </form>

      <div className="mt-3 flex flex-wrap items-center gap-1.5">
        <span className="text-[11px] font-medium text-ink-soft">
          Códigos de prueba:
        </span>
        {DEMO_CODES.map((item) => (
          <button
            key={item.code}
            type="button"
            onClick={() => {
              setCodigo(item.code);
              void lookupCode(item.code);
            }}
            className="min-h-[34px] rounded-full border border-navy-100 bg-[#f8f9fa] px-3 py-1 text-[11px] font-semibold text-navy-600 transition hover:border-green-400 hover:bg-green-50"
          >
            {item.label}
          </button>
        ))}
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="mt-3 rounded-xl border border-red-200 bg-red-50 p-3 text-xs font-medium text-red-700"
        >
          {errorMsg}
        </div>
      )}

      {ficha && semStyle && (
        <div
          className={`animate-gentle-enter mt-5 rounded-2xl border bg-[#f8f9fa] p-4 ${semStyle.border}`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span
              className={`rounded-full px-3 py-1 text-xs font-bold ${semStyle.badge}`}
            >
              {semStyle.label} ({ficha.puntaje_riesgo}/100)
            </span>
            <span className="badge-clean bg-green-100 text-green-700">
              Ley 1581: Cero PII ({source === "api" ? "BD" : "Demo"})
            </span>
          </div>

          <div className="mt-3 grid gap-2.5 text-xs sm:grid-cols-3">
            <div className="rounded-xl border border-navy-100 bg-white p-3">
              <span className="block text-[10px] font-medium text-ink-muted">
                Zona y Barrio
              </span>
              <strong className="text-navy-600">
                {ficha.id_zona} · {ficha.barrio}
              </strong>
              <span className="block text-[11px] text-ink-soft">
                {ficha.localidad}
              </span>
            </div>

            <div className="rounded-xl border border-navy-100 bg-white p-3">
              <span className="block text-[10px] font-medium text-ink-muted">
                Amenaza Principal
              </span>
              <strong className="capitalize text-navy-600">
                {ficha.tipo_amenaza.replace("_", " ")}
              </strong>
              <span className="block text-[11px] text-ink-soft">
                {ficha.nombre_zona}
              </span>
            </div>

            <div className="rounded-xl border border-navy-100 bg-white p-3">
              <span className="block text-[10px] font-medium text-ink-muted">
                Medida Institucional
              </span>
              <strong className="text-green-700">
                {ficha.medida_recomendada}
              </strong>
            </div>
          </div>

          <div className="mt-3 rounded-xl border border-navy-100 bg-white p-3.5">
            <p className="text-xs font-bold text-navy-600">
              Recomendaciones inmediatas para tu hogar:
            </p>
            <ul className="mt-2 space-y-1.5 text-xs text-navy-600">
              {ficha.que_hacer.map((item) => (
                <li key={item} className="flex gap-2">
                  <span className="font-bold text-green-600">✓</span>
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>

          {/* Preferencias Habeas Data con Material 3 Switch & Select */}
          <div className="mt-4 rounded-xl border border-navy-100 bg-white p-4">
            <p className="text-xs font-bold text-navy-600">
              Preferencias de Alerta Temprana (Ley 1581)
            </p>
            <p className="mt-0.5 text-[11px] text-ink-soft">
              Solo enviamos avisos directos a hogares con autorización expresa.
            </p>

            <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <label className="flex min-h-[44px] cursor-pointer items-center gap-3 text-xs font-semibold text-navy-600">
                <md-switch
                  selected={aceptaNotif || undefined}
                  onChange={(e) =>
                    setAceptaNotif(
                      Boolean(
                        (e.currentTarget as HTMLElement & { selected?: boolean })
                          .selected,
                      ),
                    )
                  }
                />
                <span>Autorizo recibir alertas preventivas</span>
              </label>

              <md-outlined-select
                label="Canal preferido"
                value={canalPreferido}
                onChange={(e) =>
                  setCanalPreferido(
                    (e.currentTarget as unknown as HTMLSelectElement)
                      .value as PreferredContactChannel,
                  )
                }
              >
                {CONTACT_CHANNELS.map((ch) => (
                  <md-select-option key={ch} value={ch}>
                    <div slot="headline">{ch}</div>
                  </md-select-option>
                ))}
              </md-outlined-select>
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
              <md-filled-tonal-button
                disabled={savingPref}
                onClick={() => void handleSavePreferences()}
              >
                {savingPref ? "Guardando..." : "Guardar Preferencias"}
              </md-filled-tonal-button>

              {savedNotice && (
                <span className="text-xs font-semibold text-green-700">
                  {savedNotice}
                </span>
              )}
              {prefErrorMsg && (
                <span role="alert" className="text-xs font-semibold text-red-600">
                  {prefErrorMsg}
                </span>
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
