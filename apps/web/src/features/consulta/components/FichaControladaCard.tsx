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
    badge: "bg-rose-500 text-slate-950",
    label: "Semáforo Rojo · Riesgo Crítico",
    border: "border-rose-500/40",
  },
  NARANJA: {
    badge: "bg-orange-500 text-slate-950",
    label: "Semáforo Naranja · Riesgo Alto",
    border: "border-orange-500/40",
  },
  AMARILLO: {
    badge: "bg-yellow-400 text-slate-950",
    label: "Semáforo Amarillo · Riesgo Moderado",
    border: "border-yellow-500/40",
  },
  VERDE: {
    badge: "bg-emerald-500 text-slate-950",
    label: "Semáforo Verde · Riesgo Bajo",
    border: "border-emerald-500/40",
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
    <section
      id="seccion-ficha"
      className="rounded-2xl border border-slate-800 bg-slate-900/85 p-4 sm:p-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <span className="text-[11px] font-semibold uppercase tracking-wider text-sky-400">
            Acceso Controlado · Habeas Data (Ley 1581 de 2012)
          </span>
          <h2 className="mt-0.5 text-base font-bold text-white sm:text-lg">
            Consultar Mi Ficha Familiar por Código
          </h2>
          <p className="mt-1 text-xs text-slate-400">
            Ingresa el código entregado en visita técnica para conocer el
            semáforo de tu vivienda, qué hacer y gestionar tu autorización de
            notificaciones sin exponer datos personales.
          </p>
        </div>
      </div>

      <form
        onSubmit={handleSubmit}
        className="mt-4 flex flex-col gap-2 sm:flex-row"
      >
        <label htmlFor="input-ficha-codigo" className="sr-only">
          Código de ficha familiar
        </label>
        <input
          id="input-ficha-codigo"
          type="text"
          value={codigo}
          onChange={(e) => setCodigo(e.target.value)}
          placeholder="Ej. código entregado en visita o FICHA-ZD01-DEMO"
          className="min-h-[46px] flex-1 rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 font-mono text-xs text-white placeholder-slate-500 focus:border-sky-400"
        />
        <button
          type="submit"
          disabled={loading || !codigo.trim()}
          className="min-h-[46px] rounded-xl bg-emerald-500 px-5 py-2.5 text-xs font-bold text-slate-950 transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {loading ? "Consultando..." : "Consultar Ficha"}
        </button>
      </form>

      {/* Chips táctiles de prueba sin PII */}
      <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
        <span className="text-[11px] text-slate-400">Códigos de prueba:</span>
        {DEMO_CODES.map((item) => (
          <button
            key={item.code}
            type="button"
            onClick={() => {
              setCodigo(item.code);
              void lookupCode(item.code);
            }}
            className="min-h-[36px] rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1 text-[11px] font-medium text-slate-300 transition hover:border-emerald-500/40 hover:text-emerald-300"
          >
            {item.label}
          </button>
        ))}
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="mt-3 rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-200"
        >
          {errorMsg}
        </div>
      )}

      {ficha && semStyle && (
        <div
          className={`mt-4 rounded-2xl border bg-slate-950/90 p-4 ${semStyle.border}`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span
              className={`rounded-full px-3 py-1 text-xs font-extrabold ${semStyle.badge}`}
            >
              {semStyle.label} ({ficha.puntaje_riesgo}/100)
            </span>
            <span className="rounded-full border border-slate-700 bg-slate-900 px-2.5 py-0.5 text-[10px] text-emerald-300">
              Ley 1581: Cero PII expuesta ({source === "api" ? "BD" : "Demo"})
            </span>
          </div>

          <div className="mt-3 grid gap-2 text-xs text-slate-200 sm:grid-cols-3">
            <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-2.5">
              <span className="block text-[10px] text-slate-400">
                Zona y Barrio
              </span>
              <strong>
                {ficha.id_zona} · {ficha.barrio}
              </strong>
              <span className="block text-[11px] text-slate-400">
                {ficha.localidad}
              </span>
            </div>

            <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-2.5">
              <span className="block text-[10px] text-slate-400">
                Amenaza Principal
              </span>
              <strong className="capitalize">
                {ficha.tipo_amenaza.replace("_", " ")}
              </strong>
              <span className="block text-[11px] text-slate-400">
                {ficha.nombre_zona}
              </span>
            </div>

            <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-2.5">
              <span className="block text-[10px] text-slate-400">
                Medida Institucional Recomendada
              </span>
              <strong className="text-sky-300">
                {ficha.medida_recomendada}
              </strong>
            </div>
          </div>

          <div className="mt-3 rounded-xl border border-slate-800 bg-slate-900/60 p-3">
            <p className="text-xs font-bold text-white">
              Recomendaciones inmediatas para tu hogar:
            </p>
            <ul className="mt-2 space-y-1.5 text-xs text-slate-200">
              {ficha.que_hacer.map((item) => (
                <li key={item} className="flex gap-2">
                  <span className="text-emerald-400">✓</span>
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>

          {/* Gestión de Habeas Data: acepta_notificaciones y canal_contacto_preferido */}
          <div className="mt-4 rounded-xl border border-sky-500/25 bg-sky-500/5 p-3.5">
            <p className="text-xs font-bold text-sky-200">
              Preferencias de Alerta Temprana (Autorización Ley 1581)
            </p>
            <p className="mt-0.5 text-[11px] text-slate-300">
              PulsoBQ envía mensajes directos (SMS/WhatsApp/Llamada) únicamente
              a hogares con consentimiento expreso activo.
            </p>

            <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <label className="flex min-h-[44px] cursor-pointer items-center gap-2.5 rounded-xl border border-slate-800 bg-slate-950 px-3 py-2 text-xs font-semibold text-slate-100">
                <input
                  type="checkbox"
                  checked={aceptaNotif}
                  onChange={(e) => setAceptaNotif(e.target.checked)}
                  className="h-4 w-4 accent-emerald-500"
                />
                <span>Autorizo recibir alertas preventivas (`acepta_notificaciones`)</span>
              </label>

              <div className="flex items-center gap-2">
                <label
                  htmlFor="select-canal-preferido"
                  className="text-xs font-medium text-slate-300"
                >
                  Canal:
                </label>
                <select
                  id="select-canal-preferido"
                  value={canalPreferido}
                  onChange={(e) =>
                    setCanalPreferido(
                      e.target.value as PreferredContactChannel,
                    )
                  }
                  className="min-h-[44px] rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs font-semibold text-white"
                >
                  {CONTACT_CHANNELS.map((ch) => (
                    <option key={ch} value={ch}>
                      {ch}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                disabled={savingPref}
                onClick={() => void handleSavePreferences()}
                className="min-h-[44px] rounded-xl bg-sky-500 px-4 py-2 text-xs font-bold text-slate-950 transition hover:bg-sky-400 disabled:opacity-60"
              >
                {savingPref
                  ? "Guardando preferencia..."
                  : "Guardar Preferencias Habeas Data"}
              </button>

              {savedNotice && (
                <span className="text-xs font-medium text-emerald-300">
                  {savedNotice}
                </span>
              )}
              {prefErrorMsg && (
                <span role="alert" className="text-xs font-medium text-rose-300">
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
