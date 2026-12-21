import { useEffect, useMemo, useState, type FormEvent } from "react";
import { PulsoIcon, type PulsoIconName } from "../../components/ui/PulsoIcon";
import { PulsoIconBadge } from "../../components/ui/PulsoIconBadge";
import type { BadgeTone } from "../../components/ui/iconBadgeTokens.ts";
import { isAuthError } from "../../lib/api.ts";
import { requestFieldPosition, type FieldGpsCoords } from "../campo/geolocation.ts";
import type {
  PreferredContactChannel,
  PublicZoneAggregate,
} from "../consulta/types.ts";
import {
  activateFamilia,
  getFamiliaMe,
  loginFamilia,
  logoutFamilia,
  registerFamilia,
  triggerPublicPanic,
  updateFamiliaMe,
  type FamiliaProfile,
  type FamiliaUpdatePayload,
  type PanicThreatType,
  type PanicTriageResponse,
} from "./familiaApi.ts";

interface FamiliaPortalPanelProps {
  zones: readonly PublicZoneAggregate[];
  initialCodigo?: string;
}

type AuthTab = "login" | "activate" | "register";

const CONTACT_CHANNELS: PreferredContactChannel[] = [
  "WhatsApp",
  "SMS",
  "Llamada",
  "Visita presencial",
];

const CHANNEL_ICON: Record<PreferredContactChannel, PulsoIconName> = {
  WhatsApp: "message",
  SMS: "mail",
  Llamada: "phone",
  "Visita presencial": "walk",
};

const PANIC_OPTIONS: Array<{
  type: PanicThreatType;
  label: string;
  subtitle: string;
  icon: PulsoIconName;
  tone: BadgeTone;
  cardClass: string;
}> = [
  {
    type: "incendio",
    label: "Incendio",
    subtitle: "Fuego estructural o vegetal cercano",
    icon: "flame",
    tone: "red",
    cardClass:
      "border-red-200 bg-red-50/80 text-red-800 hover:border-red-400 hover:bg-red-100/70",
  },
  {
    type: "inundacion",
    label: "Inundación",
    subtitle: "Desbordamiento o arroyo peligroso",
    icon: "droplets",
    tone: "sky",
    cardClass:
      "border-sky-200 bg-sky-50/80 text-sky-900 hover:border-sky-400 hover:bg-sky-100/70",
  },
  {
    type: "deslizamiento",
    label: "Deslizamiento",
    subtitle: "Inestabilidad de ladera o grietas",
    icon: "mountain",
    tone: "amber",
    cardClass:
      "border-amber-200 bg-amber-50/80 text-amber-900 hover:border-amber-400 hover:bg-amber-100/70",
  },
];

function priorityBadgeClass(level: string): string {
  const norm = level.toUpperCase();
  if (norm === "CRITICA" || norm === "CRITICO") {
    return "border-red-200 bg-red-100 text-red-800";
  }
  if (norm === "ALTA" || norm === "ALTO") {
    return "border-amber-200 bg-amber-100 text-amber-800";
  }
  return "border-sky-200 bg-sky-100 text-sky-800";
}

function formatNotificationSummary(res: PanicTriageResponse): string {
  const parts: string[] = [];
  if (res.notifications?.whatsapp) {
    parts.push(`WhatsApp: ${res.notifications.whatsapp}`);
  }
  if (res.notifications?.telegram) {
    parts.push(`Telegram: ${res.notifications.telegram}`);
  }
  if (parts.length === 0) {
    if (res.dispatch_channel || res.notification_status) {
      return `${res.dispatch_channel ?? "Despacho"} · ${res.notification_status ?? "Registrado"}`;
    }
    return "Registrado en sala de crisis distrital";
  }
  return parts.join(" · ");
}

function CounterField({
  label,
  value,
  min = 0,
  onChange,
}: {
  label: string;
  value: number;
  min?: number;
  onChange: (next: number) => void;
}) {
  return (
    <div className="rounded-xl border border-navy-100 bg-[#f8f9fa] p-3">
      <span className="block text-[11px] font-semibold text-navy-600">
        {label}
      </span>
      <div className="mt-2 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => onChange(Math.max(min, value - 1))}
          disabled={value <= min}
          aria-label={`Disminuir ${label}`}
          className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-navy-200 bg-white text-sm font-bold text-navy-600 transition hover:bg-navy-50 disabled:opacity-40"
        >
          -
        </button>
        <input
          type="number"
          min={min}
          value={value}
          aria-label={label}
          onChange={(e) => {
            const parsed = Number.parseInt(e.target.value, 10);
            onChange(Number.isFinite(parsed) ? Math.max(min, parsed) : min);
          }}
          className="w-16 rounded-lg border border-navy-200 bg-white px-2 py-1 text-center text-sm font-bold tabular-nums text-navy-600"
        />
        <button
          type="button"
          onClick={() => onChange(value + 1)}
          aria-label={`Aumentar ${label}`}
          className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-navy-200 bg-white text-sm font-bold text-navy-600 transition hover:bg-navy-50"
        >
          +
        </button>
      </div>
    </div>
  );
}

export function FamiliaPortalPanel({
  zones,
  initialCodigo = "",
}: FamiliaPortalPanelProps) {
  const [activeTab, setActiveTab] = useState<AuthTab>("login");
  const [checkingSession, setCheckingSession] = useState(true);
  const [sessionBannerError, setSessionBannerError] = useState<string | null>(
    null,
  );
  const [profile, setProfile] = useState<FamiliaProfile | null>(null);

  // Estado compartido de autenticación
  const [fichaCodigo, setFichaCodigo] = useState(initialCodigo);
  const [pin, setPin] = useState("");
  const [showPin, setShowPin] = useState(false);
  const [habeasAccepted, setHabeasAccepted] = useState(false);
  const [authSubmitting, setAuthSubmitting] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  // Campos de Registro de Hogar Nuevo
  const defaultZona = zones[0]?.id_zona ?? "";
  const [regZona, setRegZona] = useState(defaultZona);
  const [regBarrio, setRegBarrio] = useState(zones[0]?.barrios[0] ?? "");
  const [regDireccion, setRegDireccion] = useState("");
  const [regGps, setRegGps] = useState<FieldGpsCoords | null>(null);
  const [regGpsStatus, setRegGpsStatus] = useState<string | null>(null);
  const [regGpsLoading, setRegGpsLoading] = useState(false);

  // Campos de composición familiar (usados en Registro y Editor firmado)
  const [formState, setFormState] = useState<FamiliaUpdatePayload>({
    num_personas: 1,
    menores_5: 0,
    adultos_mayores: 0,
    personas_discapacidad: 0,
    movilidad_reducida: 0,
    requiere_apoyo_medico: false,
    mascotas: 0,
    notas_rescate: "",
    acepta_notificaciones: true,
    canal_contacto_preferido: "WhatsApp",
  });

  // Estado de guardado en sesión
  const [savingProfile, setSavingProfile] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);

  // Estado de pánico 2 pasos
  const [confirmThreat, setConfirmThreat] = useState<PanicThreatType | null>(
    null,
  );
  const [panicNote, setPanicNote] = useState("");
  const [panicGps, setPanicGps] = useState<FieldGpsCoords | null>(null);
  const [panicGpsLoading, setPanicGpsLoading] = useState(false);
  const [panicSubmitting, setPanicSubmitting] = useState(false);
  const [panicError, setPanicError] = useState<string | null>(null);
  const [panicResult, setPanicResult] = useState<PanicTriageResponse | null>(
    null,
  );

  const selectedZoneObj = useMemo(
    () => zones.find((z) => z.id_zona === regZona) ?? zones[0],
    [zones, regZona],
  );

  useEffect(() => {
    if (!regZona && zones[0]?.id_zona) {
      setRegZona(zones[0].id_zona);
      setRegBarrio(zones[0].barrios[0] ?? "");
    }
  }, [zones, regZona]);

  useEffect(() => {
    if (initialCodigo.trim()) {
      setFichaCodigo(initialCodigo.trim());
    }
  }, [initialCodigo]);

  const syncFormFromProfile = (next: FamiliaProfile) => {
    setFormState({
      num_personas: next.num_personas,
      menores_5: next.menores_5,
      adultos_mayores: next.adultos_mayores,
      personas_discapacidad: next.personas_discapacidad,
      movilidad_reducida: next.movilidad_reducida,
      requiere_apoyo_medico: next.requiere_apoyo_medico,
      mascotas: next.mascotas,
      notas_rescate: next.notas_rescate ?? "",
      acepta_notificaciones: next.acepta_notificaciones,
      canal_contacto_preferido: next.canal_contacto_preferido,
    });
  };

  useEffect(() => {
    let active = true;
    setCheckingSession(true);
    setSessionBannerError(null);
    getFamiliaMe()
      .then((me) => {
        if (!active) return;
        setProfile(me);
        syncFormFromProfile(me);
      })
      .catch((err) => {
        if (!active) return;
        if (!isAuthError(err)) {
          setSessionBannerError(
            err instanceof Error
              ? err.message
              : "No fue posible verificar la sesión familiar.",
          );
        }
      })
      .finally(() => {
        if (active) setCheckingSession(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleCaptureRegisterGps = async () => {
    setRegGpsLoading(true);
    setRegGpsStatus(null);
    try {
      const coords = await requestFieldPosition();
      if (!coords) {
        setRegGps(null);
        setRegGpsStatus(
          "No se obtuvo GPS válido en Barranquilla. Selecciona tu zona y barrio manualmente.",
        );
      } else {
        setRegGps(coords);
        setRegGpsStatus(
          `Ubicación verificada: ${coords.lat}, ${coords.lon} (precision aprox. ${coords.accuracyM ?? 0} m).`,
        );
      }
    } finally {
      setRegGpsLoading(false);
    }
  };

  const handleLoginSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthSubmitting(true);
    try {
      const me = await loginFamilia({
        ficha_codigo: fichaCodigo.trim(),
        pin: pin.trim(),
      });
      setProfile(me);
      syncFormFromProfile(me);
      setPin("");
      setPanicResult(null);
      setPanicError(null);
    } catch (err) {
      setAuthError(
        err instanceof Error
          ? err.message
          : "No se pudo iniciar sesión con la ficha y PIN ingresados.",
      );
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleActivateSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    if (!habeasAccepted) {
      setAuthError(
        "Debes aceptar la autorización de Habeas Data (Ley 1581 de 2012) para activar tu ficha.",
      );
      return;
    }
    setAuthSubmitting(true);
    try {
      const me = await activateFamilia({
        ficha_codigo: fichaCodigo.trim(),
        pin: pin.trim(),
        habeas_data_accepted: true,
      });
      setProfile(me);
      syncFormFromProfile(me);
      setPin("");
      setPanicResult(null);
      setPanicError(null);
    } catch (err) {
      setAuthError(
        err instanceof Error
          ? err.message
          : "No se pudo activar la ficha familiar.",
      );
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleRegisterSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    if (!habeasAccepted) {
      setAuthError(
        "Debes aceptar la autorización de Habeas Data (Ley 1581 de 2012) para registrar tu hogar.",
      );
      return;
    }
    setAuthSubmitting(true);
    try {
      const me = await registerFamilia({
        pin: pin.trim(),
        habeas_data_accepted: true,
        id_zona: regZona,
        barrio: regBarrio.trim(),
        direccion_aprox: regDireccion.trim(),
        ...(regGps
          ? { latitude: regGps.lat, longitude: regGps.lon }
          : {}),
        num_personas: formState.num_personas,
        menores_5: formState.menores_5,
        adultos_mayores: formState.adultos_mayores,
        personas_discapacidad: formState.personas_discapacidad,
        movilidad_reducida: formState.movilidad_reducida,
        requiere_apoyo_medico: formState.requiere_apoyo_medico,
        mascotas: formState.mascotas,
        notas_rescate: formState.notas_rescate?.trim() || null,
        acepta_notificaciones: formState.acepta_notificaciones,
        canal_contacto_preferido: formState.canal_contacto_preferido,
      });
      setProfile(me);
      syncFormFromProfile(me);
      setPin("");
      setPanicResult(null);
      setPanicError(null);
    } catch (err) {
      setAuthError(
        err instanceof Error
          ? err.message
          : "No se pudo registrar el hogar en el servidor.",
      );
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleLogout = async () => {
    setSaveError(null);
    setSaveSuccess(null);
    try {
      await logoutFamilia();
    } finally {
      setProfile(null);
      setPanicResult(null);
      setPanicError(null);
      setConfirmThreat(null);
    }
  };

  const handleSaveProfile = async (e: FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    setSavingProfile(true);
    setSaveError(null);
    setSaveSuccess(null);
    try {
      const updated = await updateFamiliaMe({
        ...formState,
        notas_rescate: formState.notas_rescate?.trim() || null,
      });
      setProfile(updated);
      syncFormFromProfile(updated);
      setSaveSuccess(
        "Composición familiar y preferencias guardadas en el servidor.",
      );
    } catch (err) {
      setSaveError(
        err instanceof Error
          ? err.message
          : "No se pudo guardar la composición familiar.",
      );
    } finally {
      setSavingProfile(false);
    }
  };

  const openPanicConfirmation = (threatType: PanicThreatType) => {
    setConfirmThreat(threatType);
    setPanicError(null);
    setPanicNote("");
    setPanicGpsLoading(true);
    void requestFieldPosition(5000)
      .then((coords) => {
        setPanicGps(coords);
      })
      .finally(() => {
        setPanicGpsLoading(false);
      });
  };

  const handleConfirmPanic = async () => {
    if (!profile || !confirmThreat) return;
    setPanicSubmitting(true);
    setPanicError(null);
    try {
      const response = await triggerPublicPanic({
        threat_type: confirmThreat,
        confirmed: true,
        ficha_codigo: profile.ficha_codigo,
        id_zona: profile.id_zona,
        ...(panicGps
          ? { latitude: panicGps.lat, longitude: panicGps.lon }
          : {}),
        ...(panicNote.trim() ? { note: panicNote.trim() } : {}),
      });
      setPanicResult(response);
      setConfirmThreat(null);
    } catch (err) {
      setPanicError(
        err instanceof Error
          ? err.message
          : "No se pudo enviar la alerta prioritaria. Llama de inmediato a la línea 119 o 123.",
      );
    } finally {
      setPanicSubmitting(false);
    }
  };

  const selectedPanicMeta = PANIC_OPTIONS.find(
    (opt) => opt.type === confirmThreat,
  );

  return (
    <section
      id="portal-familia-pin"
      aria-labelledby="portal-familia-title"
      className="card-alcaldia animate-gentle-enter space-y-5"
    >
      {/* Encabezado MIV */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <PulsoIconBadge icon="home" tone="navy" variant="solid" size="lg" />
          <div>
            <span className="badge-clean bg-navy-50 text-navy-600">
              Portal Hogar · Ficha + PIN · Ley 1581 de 2012
            </span>
            <h2
              id="portal-familia-title"
              className="mt-1.5 font-display text-lg font-bold text-navy-600"
            >
              Portal Familiar de Emergencia y Perfil de Rescate
            </h2>
            <p className="mt-0.5 text-xs text-ink-soft">
              Tu código de <strong>ficha</strong> funciona como usuario y tu{" "}
              <strong>PIN (4-8 dígitos)</strong> como contraseña personal para
              activar alertas prioritarias y actualizar quién vive en tu hogar.
            </p>
          </div>
        </div>

        {profile && (
          <button
            type="button"
            onClick={() => void handleLogout()}
            className="btn-pulso btn-pulso-outline"
          >
            <PulsoIcon name="logout" className="h-4 w-4" />
            Cerrar sesión
          </button>
        )}
      </div>

      {checkingSession && (
        <div
          role="status"
          className="rounded-xl border border-navy-100 bg-[#f8f9fa] p-3 text-xs text-ink-soft"
        >
          Verificando sesión familiar en el servidor...
        </div>
      )}

      {sessionBannerError && !profile && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800"
        >
          <PulsoIcon name="alertTriangle" className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{sessionBannerError}</span>
        </div>
      )}

      {/* ESTADO SIN SESIÓN */}
      {!profile && (
        <div className="space-y-4">
          <div
            role="tablist"
            aria-label="Opciones de acceso familiar"
            className="flex flex-wrap gap-2 border-b border-navy-100 pb-3"
          >
            {(
              [
                { id: "login", label: "Ingresar con Ficha + PIN" },
                { id: "activate", label: "Activar mi Ficha existente" },
                { id: "register", label: "Registrar Hogar Nuevo" },
              ] as const
            ).map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => {
                    setActiveTab(tab.id);
                    setAuthError(null);
                  }}
                  className={`min-h-[40px] rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
                    active
                      ? "bg-navy-600 text-white shadow-sm"
                      : "border border-navy-100 bg-[#f8f9fa] text-navy-600 hover:bg-navy-50"
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          {authError && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-xs font-medium text-red-700"
            >
              <PulsoIcon
                name="alertTriangle"
                className="mt-0.5 h-4 w-4 shrink-0"
              />
              <span>{authError}</span>
            </div>
          )}

          {/* TAB 1: INGRESAR */}
          {activeTab === "login" && (
            <form onSubmit={handleLoginSubmit} className="space-y-3">
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block text-xs font-semibold text-navy-600">
                  Código de Ficha (usuario)
                  <input
                    type="text"
                    required
                    value={fichaCodigo}
                    onChange={(e) => setFichaCodigo(e.target.value)}
                    placeholder="Ej. FICHA-ZD01-0042"
                    className="mt-1 min-h-[42px] w-full rounded-xl border border-navy-200 bg-white px-3 text-sm text-navy-600"
                  />
                </label>

                <label className="block text-xs font-semibold text-navy-600">
                  PIN de Seguridad (4-8 dígitos · contraseña)
                  <div className="relative mt-1">
                    <input
                      type={showPin ? "text" : "password"}
                      required
                      inputMode="numeric"
                      pattern="[0-9]{4,8}"
                      minLength={4}
                      maxLength={8}
                      value={pin}
                      onChange={(e) => setPin(e.target.value)}
                      placeholder="Ingresa tu PIN de 4 a 8 dígitos"
                      className="min-h-[42px] w-full rounded-xl border border-navy-200 bg-white px-3 pr-10 text-sm text-navy-600"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPin((v) => !v)}
                      aria-label={showPin ? "Ocultar PIN" : "Mostrar PIN"}
                      className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-ink-soft hover:text-navy-600"
                    >
                      <PulsoIcon
                        name={showPin ? "eyeOff" : "eye"}
                        className="h-4 w-4"
                      />
                    </button>
                  </div>
                </label>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <p className="text-[11px] text-ink-soft">
                  Si recibiste una ficha en visita técnica pero aún no tienes
                  PIN, usa la pestaña <strong>Activar mi Ficha existente</strong>.
                </p>
                <button
                  type="submit"
                  disabled={authSubmitting}
                  className="btn-pulso btn-pulso-primary"
                >
                  <PulsoIcon name="lock" className="h-4 w-4" />
                  {authSubmitting ? "Ingresando..." : "Ingresar al Portal"}
                </button>
              </div>
            </form>
          )}

          {/* TAB 2: ACTIVAR FICHA EXISTENTE */}
          {activeTab === "activate" && (
            <form onSubmit={handleActivateSubmit} className="space-y-3">
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block text-xs font-semibold text-navy-600">
                  Código de Ficha entregado en visita (usuario)
                  <input
                    type="text"
                    required
                    value={fichaCodigo}
                    onChange={(e) => setFichaCodigo(e.target.value)}
                    placeholder="Ej. FICHA-ZI01-0018"
                    className="mt-1 min-h-[42px] w-full rounded-xl border border-navy-200 bg-white px-3 text-sm text-navy-600"
                  />
                </label>

                <label className="block text-xs font-semibold text-navy-600">
                  Crea tu PIN (4-8 dígitos · contraseña)
                  <div className="relative mt-1">
                    <input
                      type={showPin ? "text" : "password"}
                      required
                      inputMode="numeric"
                      pattern="[0-9]{4,8}"
                      minLength={4}
                      maxLength={8}
                      value={pin}
                      onChange={(e) => setPin(e.target.value)}
                      placeholder="Solo números, 4 a 8 dígitos"
                      className="min-h-[42px] w-full rounded-xl border border-navy-200 bg-white px-3 pr-10 text-sm text-navy-600"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPin((v) => !v)}
                      aria-label={showPin ? "Ocultar PIN" : "Mostrar PIN"}
                      className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-ink-soft hover:text-navy-600"
                    >
                      <PulsoIcon
                        name={showPin ? "eyeOff" : "eye"}
                        className="h-4 w-4"
                      />
                    </button>
                  </div>
                </label>
              </div>

              <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-navy-100 bg-[#f8f9fa] p-3 text-xs text-navy-600">
                <input
                  type="checkbox"
                  checked={habeasAccepted}
                  onChange={(e) => setHabeasAccepted(e.target.checked)}
                  className="mt-0.5 h-4 w-4 accent-green-600"
                />
                <span>
                  Autorizo el tratamiento de la información de vulnerabilidad de
                  mi hogar exclusivamente para gestión del riesgo y atención de
                  emergencias conforme a la{" "}
                  <strong>Ley 1581 de 2012 (Habeas Data)</strong>.
                </span>
              </label>

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={authSubmitting}
                  className="btn-pulso btn-pulso-primary"
                >
                  <PulsoIcon name="shieldCheck" className="h-4 w-4" />
                  {authSubmitting ? "Activando..." : "Activar mi Ficha"}
                </button>
              </div>
            </form>
          )}

          {/* TAB 3: REGISTRAR HOGAR NUEVO */}
          {activeTab === "register" && (
            <form onSubmit={handleRegisterSubmit} className="space-y-4">
              <div className="rounded-xl border border-green-200 bg-green-50 p-3 text-xs text-green-800">
                Al completar este registro, el sistema generará un{" "}
                <strong>código único de ficha familiar</strong> (tu usuario)
                vinculado al PIN (4-8 dígitos) que elijas.
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block text-xs font-semibold text-navy-600">
                  PIN de Seguridad (4-8 dígitos · contraseña)
                  <div className="relative mt-1">
                    <input
                      type={showPin ? "text" : "password"}
                      required
                      inputMode="numeric"
                      pattern="[0-9]{4,8}"
                      minLength={4}
                      maxLength={8}
                      value={pin}
                      onChange={(e) => setPin(e.target.value)}
                      placeholder="Ej. 4829"
                      className="min-h-[42px] w-full rounded-xl border border-navy-200 bg-white px-3 pr-10 text-sm text-navy-600"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPin((v) => !v)}
                      aria-label={showPin ? "Ocultar PIN" : "Mostrar PIN"}
                      className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-ink-soft hover:text-navy-600"
                    >
                      <PulsoIcon
                        name={showPin ? "eyeOff" : "eye"}
                        className="h-4 w-4"
                      />
                    </button>
                  </div>
                </label>

                <label className="block text-xs font-semibold text-navy-600">
                  Zona de Barranquilla
                  <select
                    required
                    value={regZona}
                    onChange={(e) => {
                      const nextId = e.target.value;
                      setRegZona(nextId);
                      const z = zones.find((item) => item.id_zona === nextId);
                      if (z && z.barrios[0]) {
                        setRegBarrio(z.barrios[0]);
                      }
                    }}
                    className="mt-1 min-h-[42px] w-full rounded-xl border border-navy-200 bg-white px-3 text-sm text-navy-600"
                  >
                    {zones.map((z) => (
                      <option key={z.id_zona} value={z.id_zona}>
                        {z.id_zona} · {z.nombre_zona}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block text-xs font-semibold text-navy-600">
                  Barrio
                  <input
                    type="text"
                    required
                    list="familia-barrios-list"
                    value={regBarrio}
                    onChange={(e) => setRegBarrio(e.target.value)}
                    placeholder="Nombre del barrio"
                    className="mt-1 min-h-[42px] w-full rounded-xl border border-navy-200 bg-white px-3 text-sm text-navy-600"
                  />
                  <datalist id="familia-barrios-list">
                    {(selectedZoneObj?.barrios ?? []).map((b) => (
                      <option key={b} value={b} />
                    ))}
                  </datalist>
                </label>

                <label className="block text-xs font-semibold text-navy-600">
                  Dirección aproximada o referencia (sin cédulas)
                  <input
                    type="text"
                    required
                    value={regDireccion}
                    onChange={(e) => setRegDireccion(e.target.value)}
                    placeholder="Ej. Cra 26 con Cll 75, frente al parque"
                    className="mt-1 min-h-[42px] w-full rounded-xl border border-navy-200 bg-white px-3 text-sm text-navy-600"
                  />
                </label>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-navy-100 bg-[#f8f9fa] p-3">
                <div className="text-xs text-navy-600">
                  <strong className="block">Ubicación GPS opcional</strong>
                  <span className="text-[11px] text-ink-soft">
                    {regGpsStatus ??
                      "Ayuda a calcular la estación de bomberos más cercana en una emergencia."}
                  </span>
                </div>
                <button
                  type="button"
                  disabled={regGpsLoading}
                  onClick={() => void handleCaptureRegisterGps()}
                  className="btn-pulso btn-pulso-outline"
                >
                  <PulsoIcon name="compass" className="h-4 w-4" />
                  {regGpsLoading ? "Ubicando..." : "Capturar GPS"}
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
                <CounterField
                  label="Personas"
                  min={1}
                  value={formState.num_personas}
                  onChange={(v) =>
                    setFormState((s) => ({ ...s, num_personas: v }))
                  }
                />
                <CounterField
                  label="Menores (<5)"
                  value={formState.menores_5}
                  onChange={(v) =>
                    setFormState((s) => ({ ...s, menores_5: v }))
                  }
                />
                <CounterField
                  label="Adultos mayores"
                  value={formState.adultos_mayores}
                  onChange={(v) =>
                    setFormState((s) => ({ ...s, adultos_mayores: v }))
                  }
                />
                <CounterField
                  label="Discapacidad"
                  value={formState.personas_discapacidad}
                  onChange={(v) =>
                    setFormState((s) => ({ ...s, personas_discapacidad: v }))
                  }
                />
                <CounterField
                  label="Mov. reducida"
                  value={formState.movilidad_reducida}
                  onChange={(v) =>
                    setFormState((s) => ({ ...s, movilidad_reducida: v }))
                  }
                />
                <CounterField
                  label="Mascotas"
                  value={formState.mascotas}
                  onChange={(v) =>
                    setFormState((s) => ({ ...s, mascotas: v }))
                  }
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-navy-100 bg-[#f8f9fa] p-3 text-xs font-semibold text-navy-600">
                  <input
                    type="checkbox"
                    checked={formState.requiere_apoyo_medico}
                    onChange={(e) =>
                      setFormState((s) => ({
                        ...s,
                        requiere_apoyo_medico: e.target.checked,
                      }))
                    }
                    className="h-4 w-4 accent-red-600"
                  />
                  Requiere apoyo médico / oxígeno
                </label>

                <label className="block text-xs font-semibold text-navy-600">
                  Canal preferido de notificación
                  <select
                    value={formState.canal_contacto_preferido}
                    onChange={(e) =>
                      setFormState((s) => ({
                        ...s,
                        canal_contacto_preferido: e.target
                          .value as PreferredContactChannel,
                      }))
                    }
                    className="mt-1 min-h-[40px] w-full rounded-xl border border-navy-200 bg-white px-3 text-xs text-navy-600"
                  >
                    {CONTACT_CHANNELS.map((ch) => (
                      <option key={ch} value={ch}>
                        {ch}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <label className="block text-xs font-semibold text-navy-600">
                Notas de rescate (Ley 1581: no escribas cédulas ni teléfonos)
                <textarea
                  rows={2}
                  value={formState.notas_rescate ?? ""}
                  onChange={(e) =>
                    setFormState((s) => ({ ...s, notas_rescate: e.target.value }))
                  }
                  placeholder="Ej. Segundo piso, acceso por escalera exterior, adulto mayor en cama."
                  className="mt-1 w-full rounded-xl border border-navy-200 bg-white p-2.5 text-xs text-navy-600"
                />
              </label>

              <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-navy-100 bg-[#f8f9fa] p-3 text-xs text-navy-600">
                <input
                  type="checkbox"
                  checked={formState.acepta_notificaciones}
                  onChange={(e) =>
                    setFormState((s) => ({
                      ...s,
                      acepta_notificaciones: e.target.checked,
                    }))
                  }
                  className="mt-0.5 h-4 w-4 accent-green-600"
                />
                <span>Autorizo recibir alertas tempranas preventivas en mi canal preferido.</span>
              </label>

              <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-navy-100 bg-[#f8f9fa] p-3 text-xs text-navy-600">
                <input
                  type="checkbox"
                  checked={habeasAccepted}
                  onChange={(e) => setHabeasAccepted(e.target.checked)}
                  className="mt-0.5 h-4 w-4 accent-green-600"
                />
                <span>
                  Acepto la política de protección de datos{" "}
                  <strong>Ley 1581 de 2012 (Habeas Data)</strong> para uso
                  exclusivo de gestión del riesgo y rescate.
                </span>
              </label>

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={authSubmitting}
                  className="btn-pulso btn-pulso-primary"
                >
                  <PulsoIcon name="checkCircle" className="h-4 w-4" />
                  {authSubmitting ? "Registrando hogar..." : "Registrar Hogar Nuevo"}
                </button>
              </div>
            </form>
          )}
        </div>
      )}

      {/* ESTADO CON SESIÓN ACTIVA */}
      {profile && (
        <div className="space-y-5">
          {/* Barra superior de identidad MIV */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-navy-100 bg-[#f8f9fa] p-4">
            <div className="flex flex-wrap items-center gap-2">
              <span className="badge-clean bg-navy-600 text-white">
                <PulsoIcon name="idCard" className="h-3.5 w-3.5 text-yellow-400" />
                Ficha: {profile.ficha_codigo}
              </span>
              <span className="badge-clean bg-green-100 text-green-800">
                <PulsoIcon name="mapPin" className="h-3.5 w-3.5" />
                {profile.id_zona} · {profile.barrio}
              </span>
              {profile.localidad && (
                <span className="badge-clean bg-white text-ink-soft ring-1 ring-navy-100">
                  {profile.localidad}
                </span>
              )}
              {profile.semaforo && (
                <span className="badge-clean bg-yellow-100 text-navy-700">
                  Semáforo {profile.semaforo}
                </span>
              )}
            </div>
            <span className="text-[11px] font-medium text-ink-soft">
              {profile.nombre_zona}
            </span>
          </div>

          {/* 3 BOTONES DE PÁNICO */}
          <div className="rounded-2xl border border-red-200 bg-red-50/40 p-4">
            <div className="flex items-start gap-3">
              <PulsoIconBadge
                icon="siren"
                tone="red"
                variant="solid"
                size="md"
              />
              <div>
                <h3 className="font-display text-base font-bold text-navy-600">
                  Botones de Pánico Prioritario del Hogar
                </h3>
                <p className="text-xs text-ink-soft">
                  Al confirmar una emergencia, enviamos tu perfil de rescate y
                  zona a bomberos y sala de crisis distrital.
                </p>
              </div>
            </div>

            <div className="mt-3 grid gap-3 sm:grid-cols-3">
              {PANIC_OPTIONS.map((opt) => (
                <button
                  key={opt.type}
                  type="button"
                  onClick={() => openPanicConfirmation(opt.type)}
                  className={`flex min-h-[76px] items-center gap-3 rounded-2xl border p-3.5 text-left transition active:scale-[0.98] ${opt.cardClass}`}
                >
                  <PulsoIconBadge
                    icon={opt.icon}
                    tone={opt.tone}
                    variant="solid"
                    size="md"
                  />
                  <div>
                    <span className="block font-display text-sm font-bold">
                      {opt.label}
                    </span>
                    <span className="block text-[11px] opacity-85">
                      {opt.subtitle}
                    </span>
                  </div>
                </button>
              ))}
            </div>

            {/* Resultado real del pánico */}
            {panicResult && (
              <div
                role="status"
                className="mt-4 space-y-3 rounded-2xl border border-green-300 bg-white p-4 shadow-sm"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <PulsoIconBadge
                      icon="checkCircle"
                      tone="green"
                      variant="solid"
                      size="sm"
                    />
                    <div>
                      <span className="block text-xs font-bold text-navy-600">
                        Alerta Prioritaria Registrada · Folio {panicResult.folio}
                      </span>
                      <span className="block text-[11px] text-ink-soft">
                        Zona {panicResult.id_zona}
                        {panicResult.barrio ? ` · ${panicResult.barrio}` : ""}
                      </span>
                    </div>
                  </div>

                  <span
                    className={`rounded-full border px-3 py-1 text-xs font-bold ${priorityBadgeClass(
                      panicResult.priority_level,
                    )}`}
                  >
                    Prioridad {panicResult.priority_level} (
                    {panicResult.priority_score}/100)
                  </span>
                </div>

                <div className="grid gap-2.5 text-xs sm:grid-cols-2">
                  <div className="rounded-xl border border-navy-100 bg-[#f8f9fa] p-3">
                    <span className="block text-[10px] font-semibold uppercase tracking-wide text-ink-muted">
                      Estación de Bomberos Más Cercana
                    </span>
                    <strong className="mt-0.5 block text-navy-600">
                      {panicResult.nearest_fire_station
                        ? `${panicResult.nearest_fire_station.nombre} (${panicResult.nearest_fire_station.distancia_km.toFixed(2)} km)`
                        : "Asignación pendiente por sala operativa"}
                    </strong>
                  </div>

                  <div className="rounded-xl border border-navy-100 bg-[#f8f9fa] p-3">
                    <span className="block text-[10px] font-semibold uppercase tracking-wide text-ink-muted">
                      Estado de Notificación
                    </span>
                    <strong className="mt-0.5 block text-navy-600">
                      {formatNotificationSummary(panicResult)}
                    </strong>
                  </div>
                </div>

                {panicResult.priority_factors.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {panicResult.priority_factors.map((factor) => (
                      <span
                        key={factor}
                        className="badge-clean bg-navy-50 text-navy-600"
                      >
                        {factor}
                      </span>
                    ))}
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <a
                    href="tel:119"
                    className="btn-pulso bg-red-600 text-white hover:bg-red-700"
                  >
                    <PulsoIcon name="phone" className="h-4 w-4" />
                    Llamar Bomberos 119
                  </a>
                  <a
                    href="tel:123"
                    className="btn-pulso btn-pulso-outline"
                  >
                    <PulsoIcon name="phone" className="h-4 w-4" />
                    Emergencias 123
                  </a>
                </div>
              </div>
            )}
          </div>

          {/* EDITOR DE COMPOSICIÓN FAMILIAR */}
          <form
            onSubmit={handleSaveProfile}
            className="space-y-4 rounded-2xl border border-navy-100 bg-white p-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-display text-base font-bold text-navy-600">
                  Composición Familiar y Necesidades de Rescate
                </h3>
                <p className="text-xs text-ink-soft">
                  Mantén actualizados estos datos para priorizar la evacuación
                  de tu hogar en caso de emergencia.
                </p>
              </div>
              <span className="badge-clean bg-green-50 text-green-700">
                PATCH /api/familia/me
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
              <CounterField
                label="Personas"
                min={1}
                value={formState.num_personas}
                onChange={(v) =>
                  setFormState((s) => ({ ...s, num_personas: v }))
                }
              />
              <CounterField
                label="Menores (<5)"
                value={formState.menores_5}
                onChange={(v) =>
                  setFormState((s) => ({ ...s, menores_5: v }))
                }
              />
              <CounterField
                label="Adultos mayores"
                value={formState.adultos_mayores}
                onChange={(v) =>
                  setFormState((s) => ({ ...s, adultos_mayores: v }))
                }
              />
              <CounterField
                label="Discapacidad"
                value={formState.personas_discapacidad}
                onChange={(v) =>
                  setFormState((s) => ({ ...s, personas_discapacidad: v }))
                }
              />
              <CounterField
                label="Mov. reducida"
                value={formState.movilidad_reducida}
                onChange={(v) =>
                  setFormState((s) => ({ ...s, movilidad_reducida: v }))
                }
              />
              <CounterField
                label="Mascotas"
                value={formState.mascotas}
                onChange={(v) => setFormState((s) => ({ ...s, mascotas: v }))}
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-navy-100 bg-[#f8f9fa] p-3 text-xs font-semibold text-navy-600">
                <input
                  type="checkbox"
                  checked={formState.requiere_apoyo_medico}
                  onChange={(e) =>
                    setFormState((s) => ({
                      ...s,
                      requiere_apoyo_medico: e.target.checked,
                    }))
                  }
                  className="h-4 w-4 accent-red-600"
                />
                Requiere apoyo médico / oxígeno
              </label>

              <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-navy-100 bg-[#f8f9fa] p-3 text-xs font-semibold text-navy-600">
                <input
                  type="checkbox"
                  checked={formState.acepta_notificaciones}
                  onChange={(e) =>
                    setFormState((s) => ({
                      ...s,
                      acepta_notificaciones: e.target.checked,
                    }))
                  }
                  className="h-4 w-4 accent-green-600"
                />
                Autorizo recibir alertas tempranas preventivas
              </label>
            </div>

            <div>
              <span className="block text-xs font-semibold text-navy-600">
                Canal de contacto preferido
              </span>
              <div
                role="radiogroup"
                aria-label="Canal de contacto preferido"
                className="mt-2 flex flex-wrap gap-2"
              >
                {CONTACT_CHANNELS.map((ch) => {
                  const selected = formState.canal_contacto_preferido === ch;
                  return (
                    <button
                      key={ch}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      onClick={() =>
                        setFormState((s) => ({
                          ...s,
                          canal_contacto_preferido: ch,
                        }))
                      }
                      className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-full border px-3 text-xs font-semibold transition ${
                        selected
                          ? "border-navy-600 bg-navy-600 text-white"
                          : "border-navy-100 bg-[#f8f9fa] text-navy-600 hover:bg-navy-50"
                      }`}
                    >
                      <PulsoIcon
                        name={CHANNEL_ICON[ch]}
                        className={`h-3.5 w-3.5 ${
                          selected ? "text-yellow-400" : "text-green-600"
                        }`}
                      />
                      {ch}
                    </button>
                  );
                })}
              </div>
            </div>

            <label className="block text-xs font-semibold text-navy-600">
              Notas de rescate (Ley 1581: no incluyas cédulas ni teléfonos)
              <textarea
                rows={2}
                value={formState.notas_rescate ?? ""}
                onChange={(e) =>
                  setFormState((s) => ({ ...s, notas_rescate: e.target.value }))
                }
                placeholder="Indicaciones de acceso, piso o condiciones de movilidad sin datos personales."
                className="mt-1 w-full rounded-xl border border-navy-200 bg-white p-2.5 text-xs text-navy-600"
              />
            </label>

            {saveSuccess && (
              <div
                role="status"
                className="flex items-center gap-2 rounded-xl border border-green-200 bg-green-50 p-3 text-xs font-semibold text-green-800"
              >
                <PulsoIcon name="checkCircle" className="h-4 w-4 shrink-0" />
                <span>{saveSuccess}</span>
              </div>
            )}

            {saveError && (
              <div
                role="alert"
                className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-xs font-semibold text-red-700"
              >
                <PulsoIcon name="alertTriangle" className="h-4 w-4 shrink-0" />
                <span>{saveError}</span>
              </div>
            )}

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={savingProfile}
                className="btn-pulso btn-pulso-tonal"
              >
                <PulsoIcon name="check" className="h-4 w-4" />
                {savingProfile ? "Guardando..." : "Guardar Perfil Familiar"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* DIÁLOGO OBLIGATORIO DE CONFIRMACIÓN EN 2 PASOS */}
      {confirmThreat && selectedPanicMeta && profile && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="familia-panic-dialog-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-navy-700/60 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-lg space-y-4 rounded-2xl border border-navy-100 bg-white p-5 shadow-xl">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <PulsoIconBadge
                  icon={selectedPanicMeta.icon}
                  tone={selectedPanicMeta.tone}
                  variant="solid"
                  size="md"
                />
                <div>
                  <span className="badge-clean bg-red-50 text-red-700">
                    Confirmación Obligatoria · Paso 2 de 2
                  </span>
                  <h3
                    id="familia-panic-dialog-title"
                    className="mt-1 font-display text-lg font-bold text-navy-600"
                  >
                    Confirmar Alerta de {selectedPanicMeta.label}
                  </h3>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setConfirmThreat(null)}
                aria-label="Cerrar confirmación"
                className="rounded-lg p-1.5 text-ink-soft hover:bg-navy-50"
              >
                <PulsoIcon name="x" className="h-4 w-4" />
              </button>
            </div>

            <div className="rounded-xl border border-navy-100 bg-[#f8f9fa] p-3 text-xs text-navy-600">
              <p className="font-bold">
                Perfil de rescate que se enviará ({profile.ficha_codigo} ·{" "}
                {profile.id_zona} {profile.barrio}):
              </p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                <span className="badge-clean bg-white text-navy-600 ring-1 ring-navy-100">
                  Personas: {formState.num_personas}
                </span>
                <span className="badge-clean bg-white text-navy-600 ring-1 ring-navy-100">
                  Menores &lt;5: {formState.menores_5}
                </span>
                <span className="badge-clean bg-white text-navy-600 ring-1 ring-navy-100">
                  Adultos mayores: {formState.adultos_mayores}
                </span>
                <span className="badge-clean bg-white text-navy-600 ring-1 ring-navy-100">
                  Mov. reducida: {formState.movilidad_reducida}
                </span>
                {formState.requiere_apoyo_medico && (
                  <span className="badge-clean bg-red-100 text-red-800">
                    Requiere apoyo médico / oxígeno
                  </span>
                )}
              </div>
              <p className="mt-2 text-[11px] text-ink-soft">
                {panicGpsLoading
                  ? "Verificando coordenadas GPS del dispositivo..."
                  : panicGps
                    ? `GPS adjunto: ${panicGps.lat}, ${panicGps.lon}`
                    : "Se usará la ubicación territorial de tu ficha familiar."}
              </p>
            </div>

            <label className="block text-xs font-semibold text-navy-600">
              Nota breve de la emergencia (opcional · sin cédulas ni teléfonos)
              <input
                type="text"
                maxLength={160}
                value={panicNote}
                onChange={(e) => setPanicNote(e.target.value)}
                placeholder="Ej. Nivel de agua subiendo en la entrada / humo denso"
                className="mt-1 min-h-[40px] w-full rounded-xl border border-navy-200 bg-white px-3 text-xs text-navy-600"
              />
            </label>

            {panicError && (
              <div
                role="alert"
                className="space-y-2 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700"
              >
                <p className="font-semibold">{panicError}</p>
                <div className="flex flex-wrap gap-2">
                  <a
                    href="tel:119"
                    className="font-bold underline"
                  >
                    Llamar Bomberos 119
                  </a>
                  <a
                    href="tel:123"
                    className="font-bold underline"
                  >
                    Llamar Emergencias 123
                  </a>
                </div>
              </div>
            )}

            <div className="flex flex-wrap justify-end gap-2">
              <button
                type="button"
                disabled={panicSubmitting}
                onClick={() => setConfirmThreat(null)}
                className="btn-pulso btn-pulso-outline"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={panicSubmitting}
                onClick={() => void handleConfirmPanic()}
                className="btn-pulso bg-red-600 text-white shadow-sm hover:bg-red-700"
              >
                <PulsoIcon name="siren" className="h-4 w-4" />
                {panicSubmitting
                  ? "Enviando Alerta..."
                  : "Confirmar Alerta Prioritaria"}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
