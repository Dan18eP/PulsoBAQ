import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { Sparkles } from "lucide-react";
import { useSession } from "../../../lib/auth-client";
import { extractUserRole } from "../../auth/authHelpers";
import { createPortal } from 'react-dom';
import type { TipoAmenaza } from "../../../components/map/types";
import { PulsoIcon } from "../../../components/ui/PulsoIcon";
import { PulsoIconBadge } from "../../../components/ui/PulsoIconBadge";
import {
  parseCitizenQuestion,
  queryBarrioRisk,
  queryOpenGuidance,
  queryPreventionGuide,
  queryZoneHistoricalAlerts,
  requestCitizenSpeechAudio,
  sanitizeTelegramBotUrl,
  sanitizeWhatsappUrl,
  type GuidePhase,
} from "../assistantApi";
import type { PublicZoneAggregate } from "../types";
import { PulsiGreeting } from '../../../components/mascot/PulsiGreeting';

interface AssistantDrawerProps {
  zones: readonly PublicZoneAggregate[];
  selectedZonaId: string;
  onSelectZona: (idZona: string) => void;
  onNavigate: (to: string) => void;
}

interface AssistantReply {
  title: string;
  badge: string;
  lines: string[];
  disclaimer: string;
  relatedZonaId?: string;
  showFichaCta?: boolean;
}

const LOCAL_GUIDE_FALLBACK: Record<TipoAmenaza, Record<GuidePhase, string[]>> = {
  inundacion: {
    antes: [
      "Acuerda con tu familia cómo salir y quién te ayudará si necesitas apoyo.",
      "Prepara documentos, medicamentos y agua en una bolsa impermeable.",
    ],
    durante: [
      "No cruces calles inundadas ni arroyos, ni caminando ni en vehículo.",
      "Sigue la evacuación indicada por las autoridades y aléjate de cables caídos.",
    ],
    despues: [
      "Regresa solo cuando las autoridades indiquen que es seguro.",
      "Pide revisión de la instalación eléctrica antes de usar equipos mojados.",
    ],
  },
  deslizamiento: {
    antes: [
      "Informa a las autoridades si aparecen grietas nuevas o postes inclinados.",
      "Acuerda una salida lateral segura y apoyo para adultos mayores.",
    ],
    durante: [
      "Aléjate del camino de tierra, piedras o lodo que se mueve.",
      "Evacúa de forma lateral siguiendo las indicaciones de Gestión del Riesgo.",
    ],
    despues: [
      "Permanece lejos del talud: puede volver a deslizarse.",
      "Solicita revisión técnica antes de reingresar a la vivienda.",
    ],
  },
  incendio_forestal: {
    antes: [
      "Evita quemas de basura o maleza seca cerca de viviendas.",
      "Mantén despejadas al menos dos rutas de salida.",
    ],
    durante: [
      "Si observas humo o fuego, aléjate en dirección contraria al viento y llama al 119.",
      "Cierra puertas y ventanas; cubre nariz y boca con un paño húmedo al salir.",
    ],
    despues: [
      "No regreses hasta que Bomberos confirme que el foco está extinguido.",
      "Reporta cualquier rebrote de humo a la Línea 119.",
    ],
  },
};

export function AssistantDrawer({
  zones,
  selectedZonaId,
  onSelectZona,
  onNavigate,
}: AssistantDrawerProps) {
  const { data: sessionData } = useSession();
  const userRole = extractUserRole(sessionData?.user);
  const assistantLabel =
    userRole === "gestor_riesgo" ? "Asistente Técnico" : "Asistente Ciudadano";
  const [open, setOpen] = useState(false);
  const [largeText, setLargeText] = useState(true);
  const [showBarrioPicker, setShowBarrioPicker] = useState(false);
  const [question, setQuestion] = useState("");
  const [phase, setPhase] = useState<GuidePhase>("durante");
  const [loading, setLoading] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [reply, setReply] = useState<AssistantReply>({
    title: "¿En qué te puedo ayudar hoy?",
    badge: "Lenguaje claro · Ley 1581",
    lines: [
      "Toca cualquiera de los botones grandes de abajo para consultar tu barrio o qué hacer ante lluvias, deslizamientos o incendios.",
      "No necesitas usar el mapa ni compartir datos personales.",
    ],
    disclaimer:
      "Información territorial agregada. Si necesitas consultar tu hogar, usa la pestaña Mi Ficha.",
  });

  const closeBtnRef = useRef<HTMLButtonElement>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioObjectUrlRef = useRef<string | null>(null);
  const speechAbortRef = useRef<AbortController | null>(null);
  const telegramUrl = useMemo(
    () => sanitizeTelegramBotUrl(import.meta.env.VITE_TELEGRAM_BOT_URL),
    [],
  );
  const whatsappBotUrl = useMemo(
    () => sanitizeWhatsappUrl(import.meta.env.VITE_WHATSAPP_BOT_URL),
    [],
  );
  const whatsappGroupUrl = useMemo(
    () => sanitizeWhatsappUrl(import.meta.env.VITE_WHATSAPP_GROUP_URL),
    [],
  );

  const uniqueBarrios = useMemo(() => {
    const set = new Set<string>();
    for (const z of zones) {
      for (const b of z.barrios) set.add(b);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, "es"));
  }, [zones]);

  useEffect(() => {
    if (!open) return;
    closeBtnRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const stopSpeech = () => {
    speechAbortRef.current?.abort();
    speechAbortRef.current = null;
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.src = "";
      audioRef.current = null;
    }
    if (audioObjectUrlRef.current) {
      URL.revokeObjectURL(audioObjectUrlRef.current);
      audioObjectUrlRef.current = null;
    }
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    setSpeaking(false);
  };

  useEffect(() => {
    return () => {
      stopSpeech();
    };
  }, []);

  const toggleSpeech = async () => {
    if (typeof window === "undefined") return;
    if (speaking) {
      stopSpeech();
      return;
    }
    const text = `${reply.title}. ${reply.lines.join(". ")}. ${reply.disclaimer}`;
    const controller = new AbortController();
    speechAbortRef.current = controller;
    setSpeaking(true);

    const wavBlob = await requestCitizenSpeechAudio(text, controller.signal);
    if (controller.signal.aborted) return;

    if (wavBlob) {
      const objectUrl = URL.createObjectURL(wavBlob);
      audioObjectUrlRef.current = objectUrl;
      const audio = new Audio(objectUrl);
      audioRef.current = audio;
      audio.onended = () => stopSpeech();
      audio.onerror = () => stopSpeech();
      try {
        await audio.play();
        return;
      } catch {
        stopSpeech();
      }
    }

    if (!("speechSynthesis" in window)) {
      setSpeaking(false);
      return;
    }
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = "es-CO";
    utter.rate = 0.92;
    utter.onend = () => setSpeaking(false);
    utter.onerror = () => setSpeaking(false);
    window.speechSynthesis.cancel();
    setSpeaking(true);
    window.speechSynthesis.speak(utter);
  };

  const handleSelectBarrio = async (barrio: string) => {
    stopSpeech();
    setShowBarrioPicker(false);
    setLoading(true);
    try {
      const matches = await queryBarrioRisk(barrio);
      if (!matches.length) {
        setReply({
          title: `Barrio ${barrio}`,
          badge: "Sin registros",
          lines: [
            "No encontramos ese barrio en la muestra oficial actual.",
            "Revisa la lista de barrios monitoreados o consulta en Mi Ficha.",
          ],
          disclaimer: "Consulta pública agregada bajo Ley 1581.",
        });
        return;
      }
      const first = matches[0];
      const crit = first.conteos_por_nivel.CRITICO;
      const alto = first.conteos_por_nivel.ALTO;
      setReply({
        title: `Riesgo agregado en ${first.barrio}`,
        badge: `${first.localidad} · ${first.zonas.join(", ")}`,
        lines: [
          `Viviendas evaluadas en la muestra del barrio: ${first.total_inmuebles}.`,
          `En prioridad crítica: ${crit} · En prioridad alta: ${alto}.`,
          `Zona asociada en el mapa: ${first.zonas[0] ?? selectedZonaId}.`,
        ],
        disclaimer:
          "Datos agregados del sector (no es una evaluación individual de tu vivienda).",
        relatedZonaId: first.zonas[0],
      });
    } catch {
      const localMatch = zones.find((z) =>
        z.barrios.some((b) => b.toLowerCase() === barrio.toLowerCase()),
      );
      if (localMatch) {
        setReply({
          title: `Riesgo agregado en ${barrio}`,
          badge: `${localMatch.localidad} · Respaldo local`,
          lines: [
            `Sector ${localMatch.id_zona} (${localMatch.nombre_zona}): ${localMatch.total_inmuebles} viviendas evaluadas en total en la zona.`,
            `En la zona hay ${localMatch.conteos_por_nivel.CRITICO} en crítico y ${localMatch.conteos_por_nivel.ALTO} en nivel alto.`,
          ],
          disclaimer:
            "Sin conexión al servidor en este momento; se muestran agregados locales verificados.",
          relatedZonaId: localMatch.id_zona,
        });
      } else {
        setReply({
          title: "Servicio temporalmente no disponible",
          badge: "Sin conexión",
          lines: ["No pudimos consultar `/api/public/assistant`. Intenta de nuevo en un momento."],
          disclaimer: "Para emergencias inmediatas llama gratis al 123 o Bomberos 119.",
        });
      }
    } finally {
      setLoading(false);
    }
  };

  const handleGuide = async (amenaza: TipoAmenaza, targetPhase: GuidePhase = phase) => {
    stopSpeech();
    setShowBarrioPicker(false);
    setLoading(true);
    const label =
      amenaza === "inundacion"
        ? "Inundación y Arroyos"
        : amenaza === "deslizamiento"
          ? "Deslizamiento en Ladera"
          : "Incendio de Cobertura Vegetal";
    const phaseLabel =
      targetPhase === "antes"
        ? "Antes"
        : targetPhase === "durante"
          ? "Durante"
          : "Después";
    try {
      const steps = await queryPreventionGuide(amenaza, targetPhase);
      setReply({
        title: `Qué hacer (${phaseLabel}): ${label}`,
        badge: "Guía Oficial Ley 1523",
        lines: steps,
        disclaimer:
          "Orientación preventiva general; sigue siempre las indicaciones de las autoridades locales.",
      });
    } catch {
      setReply({
        title: `Qué hacer (${phaseLabel}): ${label}`,
        badge: "Guía Local Verificada",
        lines: LOCAL_GUIDE_FALLBACK[amenaza][targetPhase],
        disclaimer:
          "Orientación preventiva general (modo local). Ante emergencia real llama al 123 o 119.",
      });
    } finally {
      setLoading(false);
    }
  };

  const handleZoneRainHistory = async (idZona: string) => {
    stopSpeech();
    setShowBarrioPicker(false);
    setLoading(true);
    try {
      const data = await queryZoneHistoricalAlerts(idZona);
      if (!data.alertas.length) {
        setReply({
          title: `Historial de lluvias en ${idZona}`,
          badge: "Registros históricos",
          lines: [
            `No encontramos superaciones históricas registradas en la muestra para ${idZona}.`,
            "Esto no confirma ni descarta alertas en tiempo real.",
          ],
          disclaimer: "Consulta el banner superior para alertas vigentes en tiempo real.",
          relatedZonaId: idZona,
        });
        return;
      }
      setReply({
        title: `Lluvias históricas registradas (${idZona})`,
        badge: "Archivo histórico (no en vivo)",
        lines: data.alertas.map(
          (a) =>
            `${a.fecha_hora}: ${a.lluvia_mm} mm/h (umbral ${a.umbral_lluvia_mm_h} mm/h · ${a.severidad.replace("_", " ")})`,
        ),
        disclaimer:
          "Registros históricos de calibración. No corresponden a alertas vigentes hoy.",
        relatedZonaId: idZona,
      });
    } catch {
      setReply({
        title: `Lluvias en ${idZona}`,
        badge: "Servicio no disponible",
        lines: [
          "No pudimos consultar el archivo histórico en `/api/public/assistant`.",
        ],
        disclaimer: "Revisa la pestaña Mapa 2.5D o llama al 123 ante lluvias intensas.",
        relatedZonaId: idZona,
      });
    } finally {
      setLoading(false);
    }
  };

  const handleOpenGuidance = async (rawQuery: string) => {
    stopSpeech();
    setShowBarrioPicker(false);
    setLoading(true);
    try {
      const res = await queryOpenGuidance(rawQuery);
      setReply({
        title: "Orientación preventiva",
        badge: res.rag_source === "qvac_embed" ? "Guía RAG Local" : "Orientación Preventiva",
        lines: res.lines,
        disclaimer: "Orientación agregada protegida bajo Ley 1581 de 2012. Ante emergencia real llama al 123 o 119.",
      });
    } catch {
      setReply({
        title: "Usa los botones rápidos",
        badge: "Ayuda",
        lines: [
          "Puedes preguntar cosas como: «¿Qué riesgo tiene San Isidro?» o «¿Qué hago si llueve fuerte?».",
          "También puedes tocar cualquiera de los botones grandes aquí abajo.",
        ],
        disclaimer: "Protegido bajo Ley 1581 de 2012.",
      });
    } finally {
      setLoading(false);
    }
  };

  const handleSubmitText = (e: FormEvent) => {
    e.preventDefault();
    const raw = question.trim();
    if (!raw) return;
    setQuestion("");

    const intent = parseCitizenQuestion(raw, uniqueBarrios, selectedZonaId);
    if (intent.kind === "redirect_ficha") {
      stopSpeech();
      setShowBarrioPicker(false);
      setReply({
        title: "Consulta protegida por Ley 1581",
        badge: "Privacidad",
        lines: [
          intent.reason === "pii"
            ? "Por tu seguridad, nunca escribas códigos de ficha, teléfonos ni cédulas en el chat."
            : "Para ver el estado de tu vivienda, usa la pestaña segura Mi Ficha.",
          "Pulsa el botón «Ir a Mi Ficha» aquí abajo para ingresar tu código de forma privada.",
        ],
        disclaimer: "El asistente público solo maneja información agregada por barrio o zona.",
        showFichaCta: true,
      });
      return;
    }
    if (intent.kind === "barrio") {
      void handleSelectBarrio(intent.barrio);
      return;
    }
    if (intent.kind === "ask_barrio") {
      setShowBarrioPicker(true);
      setReply({
        title: "Elige tu barrio con un toque",
        badge: "Sin escribir",
        lines: [
          "Selecciona el nombre de tu barrio en la lista de abajo para ver su resumen agregado.",
        ],
        disclaimer: "Solo se muestran conteos territoriales sin datos personales.",
      });
      return;
    }
    if (intent.kind === "alertas_zona") {
      void handleZoneRainHistory(intent.id_zona);
      return;
    }
    if (intent.kind === "guia") {
      setPhase(intent.fase);
      void handleGuide(intent.amenaza, intent.fase);
      return;
    }

    if (raw.length >= 5) {
      void handleOpenGuidance(raw);
      return;
    }

    setReply({
      title: "Usa los botones rápidos",
      badge: "Ayuda",
      lines: [
        "Puedes preguntar cosas como: «¿Qué riesgo tiene San Isidro?» o «¿Qué hago si llueve fuerte?».",
        "También puedes tocar cualquiera de los botones grandes aquí abajo.",
      ],
      disclaimer: "Protegido bajo Ley 1581 de 2012.",
    });
  };

  const textBodyCls = largeText ? "text-[16px] leading-relaxed" : "text-xs leading-relaxed";
  const textTitleCls = largeText ? "text-xl" : "text-base";

  return (
    <>
      {/* Botón flotante accesible en móvil y escritorio */}
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={`Abrir ${assistantLabel}`}
        className="no-print fixed bottom-24 right-8 z-40 inline-flex items-center gap-2 rounded-full bg-[#16A34A] px-4 py-2.5 text-xs font-semibold text-white shadow-xl ring-2 ring-white/80 transition-all hover:-translate-y-0.5 hover:bg-[#15803D] active:scale-95"
      >
        <Sparkles className="h-4 w-4 text-white" />
        <span>{assistantLabel}</span>
      </button>

      {open && createPortal(
        <div
          className="no-print fixed inset-0 z-50 flex items-end justify-end bg-navy-700/45 p-0 backdrop-blur-xs sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="citizen-assistant-title"
          onClick={() => {
            stopSpeech();
            setOpen(false);
          }}
        >
          <div
            className="animate-gentle-enter flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-3xl border border-navy-100 bg-white shadow-2xl sm:max-w-lg sm:rounded-3xl"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Cabecera Institucional Navy + Toggle Letra Grande AA+ */}
            <header className="flex items-start justify-between gap-3 bg-navy-600 p-4 text-white sm:p-5">
              <div className="flex items-start gap-3">
                <PulsoIconBadge icon="message" tone="yellow" variant="solid" size="md" />
                <div>
                  <h2 id="citizen-assistant-title" className="font-display text-lg font-bold">
                    Asistente Ciudadano PulsoBQ
                  </h2>
                  <p className="text-xs text-navy-100">
                    Lenguaje claro · Sin datos personales (Ley 1581)
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setLargeText((prev) => !prev)}
                  aria-pressed={largeText}
                  title="Cambiar tamaño de letra para mayor legibilidad"
                  className={`min-h-[44px] rounded-xl px-3 text-xs font-bold transition ${
                    largeText
                      ? "bg-yellow-400 text-navy-600"
                      : "bg-white/15 text-white hover:bg-white/25"
                  }`}
                >
                  AA+ {largeText ? "Grande" : "Normal"}
                </button>
                <button
                  ref={closeBtnRef}
                  type="button"
                  onClick={() => {
                    stopSpeech();
                    setOpen(false);
                  }}
                  aria-label="Cerrar asistente"
                  className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl bg-white/15 text-white transition hover:bg-white/25"
                >
                  <PulsoIcon name="x" className="h-5 w-5" />
                </button>
              </div>
            </header>

            <div className="flex-1 space-y-4 overflow-y-auto p-4 sm:p-5">
              <div className="flex items-center gap-3 rounded-2xl border border-green-200 bg-white p-3">
                <PulsiGreeting variant="chat" />
                <div className="min-w-0 text-navy-600">
                  <p className="text-sm font-bold">¡Hola! Soy Pulsi 💚</p>
                  <p className="mt-1 text-sm">¿En qué te puedo ayudar?</p>
                </div>
              </div>
              {/* Tarjeta Bot de Telegram y Canales WhatsApp */}
              <div className="space-y-2.5 rounded-2xl border border-green-200 bg-green-50/75 p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-bold text-green-700">
                      ¿Prefieres usarlo en Telegram o WhatsApp?
                    </p>
                    <p className="mt-0.5 text-[11px] text-navy-600">
                      Consulta tu barrio con voz o texto, y únete al grupo oficial de alertas sin exponer tu número.
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {telegramUrl && (
                      <a
                        href={telegramUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="btn-pulso min-h-[44px] bg-green-600 text-white shadow-sm hover:bg-green-700"
                      >
                        <PulsoIcon name="message" className="h-4 w-4" />
                        <span>Abrir Bot de Telegram</span>
                      </a>
                    )}
                    {whatsappBotUrl && (
                      <a
                        href={whatsappBotUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="btn-pulso btn-pulso-primary min-h-[44px]"
                      >
                        <PulsoIcon name="message" className="h-4 w-4 text-yellow-400" />
                        <span>Hablar por WhatsApp</span>
                      </a>
                    )}
                    {whatsappGroupUrl && (
                      <a
                        href={whatsappGroupUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="btn-pulso btn-pulso-outline min-h-[44px]"
                      >
                        <PulsoIcon name="bell" className="h-4 w-4 text-green-600" />
                        <span>Unirme al grupo de alertas</span>
                      </a>
                    )}
                    {!telegramUrl && !whatsappBotUrl && !whatsappGroupUrl && (
                      <span className="rounded-xl border border-green-200 bg-white px-3 py-2 text-[11px] font-semibold text-ink-soft">
                        Canales ciudadanos en modo de demostración local (configura <code>VITE_TELEGRAM_BOT_URL</code> o <code>VITE_WHATSAPP_BOT_URL</code> en <code>.env</code>).
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* Preguntas rápidas de un toque */}
              <div className="space-y-2">
                <p className="text-xs font-bold uppercase tracking-wider text-ink-soft">
                  Consultas rápidas (1 toque)
                </p>
                <div className="grid gap-2 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={() => setShowBarrioPicker((prev) => !prev)}
                    className="btn-pulso min-h-[48px] justify-start border border-navy-200 bg-white text-left text-navy-600 hover:border-green-500 hover:bg-green-50"
                  >
                    <PulsoIcon name="mapPin" className="h-4 w-4 text-green-600" />
                    <span>¿Qué riesgo tiene mi barrio?</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleGuide("inundacion", phase)}
                    className="btn-pulso min-h-[48px] justify-start border border-navy-200 bg-white text-left text-navy-600 hover:border-sky-500 hover:bg-sky-50"
                  >
                    <PulsoIcon name="droplets" className="h-4 w-4 text-sky-600" />
                    <span>¿Qué hago si llueve fuerte?</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleGuide("deslizamiento", phase)}
                    className="btn-pulso min-h-[48px] justify-start border border-navy-200 bg-white text-left text-navy-600 hover:border-amber-500 hover:bg-amber-50"
                  >
                    <PulsoIcon name="mountain" className="h-4 w-4 text-amber-600" />
                    <span>¿Qué hago ante grietas/ladera?</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleZoneRainHistory(selectedZonaId)}
                    className="btn-pulso min-h-[48px] justify-start border border-navy-200 bg-white text-left text-navy-600 hover:border-navy-400 hover:bg-navy-50"
                  >
                    <PulsoIcon name="clock" className="h-4 w-4 text-navy-600" />
                    <span>Lluvias en {selectedZonaId}</span>
                  </button>
                </div>
              </div>

              {/* Selector táctil de barrios sin obligar a escribir */}
              {showBarrioPicker && (
                <div className="animate-gentle-enter rounded-2xl border border-navy-100 bg-[#f8fafc] p-3">
                  <p className="mb-2 text-xs font-bold text-navy-600">
                    Toca tu barrio para ver el resumen agregado:
                  </p>
                  <div className="flex max-h-40 flex-wrap gap-1.5 overflow-y-auto">
                    {uniqueBarrios.map((barrio) => (
                      <button
                        key={barrio}
                        type="button"
                        onClick={() => void handleSelectBarrio(barrio)}
                        className="min-h-[42px] rounded-full border border-navy-200 bg-white px-3.5 py-1.5 text-xs font-semibold text-navy-600 transition hover:border-green-500 hover:bg-green-50"
                      >
                        {barrio}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Tarjeta de respuesta accesible */}
              <article
                aria-live="polite"
                className="rounded-2xl border border-navy-200 bg-[#f8fafc] p-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="badge-clean bg-navy-600 text-yellow-400">
                    {reply.badge}
                  </span>
                  <button
                    type="button"
                    onClick={toggleSpeech}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-navy-200 bg-white px-3 text-xs font-bold text-navy-600 transition hover:bg-navy-50"
                  >
                    <PulsoIcon name="bell" className="h-3.5 w-3.5 text-green-600" />
                    <span>{speaking ? "Detener voz" : "Escuchar"}</span>
                  </button>
                </div>

                <h3 className={`mt-2.5 font-display font-bold text-navy-600 ${textTitleCls}`}>
                  {loading ? "Consultando información pública…" : reply.title}
                </h3>

                <ul className={`mt-2 space-y-2 text-navy-600 ${textBodyCls}`}>
                  {reply.lines.map((line) => (
                    <li key={line} className="flex gap-2">
                      <PulsoIcon
                        name="check"
                        className="mt-1 h-4 w-4 shrink-0 text-green-600"
                      />
                      <span>{line}</span>
                    </li>
                  ))}
                </ul>

                <p className="mt-3 border-t border-navy-100 pt-2 text-xs text-ink-soft">
                  {reply.disclaimer}
                </p>

                <div className="mt-3 flex flex-wrap gap-2">
                  {reply.relatedZonaId && (
                    <button
                      type="button"
                      onClick={() => {
                        onSelectZona(reply.relatedZonaId!);
                        stopSpeech();
                        setOpen(false);
                      }}
                      className="btn-pulso btn-pulso-primary min-h-[44px]"
                    >
                      <PulsoIcon name="mapPin" className="h-4 w-4 text-yellow-400" />
                      <span>Ver {reply.relatedZonaId} en mapa</span>
                    </button>
                  )}
                  {reply.showFichaCta && (
                    <button
                      type="button"
                      onClick={() => {
                        stopSpeech();
                        setOpen(false);
                        onNavigate("/ficha");
                      }}
                      className="btn-pulso btn-pulso-tonal min-h-[44px]"
                    >
                      <PulsoIcon name="idCard" className="h-4 w-4" />
                      <span>Ir a Mi Ficha</span>
                    </button>
                  )}
                </div>
              </article>

              {/* Buscador / pregunta libre opcional */}
              <form onSubmit={handleSubmitText} className="flex gap-2">
                <input
                  type="text"
                  value={question}
                  onChange={(e) => setQuestion(e.target.value)}
                  aria-label="Escribe una pregunta ciudadana sin datos personales"
                  placeholder="Ej. ¿Qué riesgo tiene San Isidro?"
                  className="min-h-[48px] flex-1 rounded-xl border border-navy-200 bg-white px-3.5 text-sm text-navy-600 placeholder-ink-muted focus:border-green-500 focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={!question.trim() || loading}
                  className="btn-pulso btn-pulso-primary min-h-[48px] px-4"
                >
                  Consultar
                </button>
              </form>

              {/* Contactos de emergencia directos */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-navy-100 pt-3 text-xs font-bold">
                <span className="text-ink-soft">Líneas gratuitas de emergencia:</span>
                <div className="flex gap-2">
                  <a
                    href="tel:123"
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-green-50 px-3 text-green-700"
                  >
                    <PulsoIcon name="phone" className="h-3.5 w-3.5" />
                    123
                  </a>
                  <a
                    href="tel:119"
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-red-50 px-3 text-red-700"
                  >
                    <PulsoIcon name="flame" className="h-3.5 w-3.5" />
                    Bomberos 119
                  </a>
                </div>
              </div>
            </div>
          </div>
        </div>,
        document.body,
      )}
    </>
  );
}
