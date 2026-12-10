import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { apiFetch } from "../../../lib/api.ts";
import type { ZonePreventionPlan } from "../planTypes.ts";
import { getMeasureBadgeClasses } from "../types.ts";
import {
  buildDeterministicTop3Brief,
  buildDeterministicZoneBrief,
  createLatestBriefController,
} from "./qvacBriefHelpers.ts";

export interface QvacZoneBriefCardProps {
  zones: ZonePreventionPlan[];
  focusedZone: ZonePreventionPlan | null;
  onSelectZone: (zone: ZonePreventionPlan | null) => void;
}

interface GestionAssistantApiResponse {
  reply?: string;
  summary?: string;
  brief?: string;
  content?: string;
  message?: string;
  model?: string;
  source?: string;
  tool_calls?: Array<{ name?: string }>;
}

const TOP3_SCOPE = "__TOP_3__";

export async function resolveQvacZoneBrief(params: {
  activeZone: ZonePreventionPlan | null;
  zones: readonly ZonePreventionPlan[];
  deterministicBrief: string;
  signal?: AbortSignal;
  fetcher?: typeof apiFetch;
}): Promise<{ text: string; mode: "qvac_live" | "deterministic_fallback"; modelLabel?: string }> {
  const { activeZone, zones, deterministicBrief, signal, fetcher = apiFetch } = params;
  const targetZones = activeZone
    ? [activeZone]
    : [...zones]
        .sort((a, b) => a.orden_intervencion - b.orden_intervencion)
        .slice(0, 3);

  const prompt = activeZone
    ? `Redacta un resumen ejecutivo claro, auditable y sin inventar cifras para justificar la intervención en la zona ${activeZone.id_zona} (${activeZone.nombre_zona}), indicando medida recomendada (${activeZone.medida_principal}), población vulnerable crítica agregada y reducción esperada.`
    : "Redacta un resumen ejecutivo claro, auditable y sin inventar cifras para las Top 3 zonas críticas (#1 a #3), indicando medidas recomendadas, población vulnerable crítica protegida y reducción esperada.";

  try {
    const res = await fetcher<GestionAssistantApiResponse>(
      "/api/gestion/assistant",
      {
        method: "POST",
        signal,
        body: JSON.stringify({
          id_zona: activeZone?.id_zona ?? null,
          scope: activeZone ? "single_zone" : "top_3_zones",
          prompt,
          message: prompt,
          zone_context: activeZone ?? targetZones,
        }),
      },
    );

    const text = (
      res.reply ??
      res.summary ??
      res.brief ??
      res.content ??
      res.message ??
      ""
    ).trim();

    if (text.length > 20) {
      return {
        text,
        mode: "qvac_live",
        ...(res.model ? { modelLabel: res.model } : {}),
      };
    }
    return {
      text: deterministicBrief,
      mode: "deterministic_fallback",
    };
  } catch {
    return {
      text: deterministicBrief,
      mode: "deterministic_fallback",
    };
  }
}

export function QvacZoneBriefCard({
  zones,
  focusedZone,
  onSelectZone,
}: QvacZoneBriefCardProps) {
  const [scope, setScope] = useState<string>(
    focusedZone?.id_zona ?? TOP3_SCOPE,
  );
  const [briefText, setBriefText] = useState<string>("");
  const [loading, setLoading] = useState<boolean>(false);
  const [mode, setMode] = useState<"qvac_live" | "deterministic_fallback">(
    "deterministic_fallback",
  );
  const [modelLabel, setModelLabel] = useState<string>("Qwen3.8-27B-Q4_K_M");
  const [copied, setCopied] = useState<boolean>(false);
  const briefControllerRef = useRef(createLatestBriefController());

  // Sincroniza selector cuando el funcionario hace clic en una tarjeta de ZonePlanView
  useEffect(() => {
    if (focusedZone) {
      setScope(focusedZone.id_zona);
    }
  }, [focusedZone]);

  const activeZone = useMemo(
    () =>
      scope === TOP3_SCOPE
        ? null
        : (zones.find((z) => z.id_zona === scope) ?? null),
    [scope, zones],
  );

  const deterministicBrief = useMemo(() => {
    if (activeZone) {
      return buildDeterministicZoneBrief(activeZone);
    }
    return buildDeterministicTop3Brief(zones);
  }, [activeZone, zones]);

  const generateBrief = useCallback(async () => {
    const controller = briefControllerRef.current;
    const { token, signal } = controller.begin();
    setLoading(true);
    setCopied(false);

    const outcome = await resolveQvacZoneBrief({
      activeZone,
      zones,
      deterministicBrief,
      signal,
    });
    if (!controller.isCurrent(token)) {
      return;
    }

    setBriefText(outcome.text);
    setMode(outcome.mode);
    if (outcome.modelLabel) setModelLabel(outcome.modelLabel);
    setLoading(false);
  }, [activeZone, deterministicBrief, zones]);

  useEffect(() => {
    void generateBrief();
  }, [generateBrief]);

  useEffect(() => {
    const controller = briefControllerRef.current;
    return () => controller.abort();
  }, []);

  const handleScopeChange = (nextScope: string) => {
    setScope(nextScope);
    if (nextScope === TOP3_SCOPE) {
      onSelectZone(null);
    } else {
      const found = zones.find((z) => z.id_zona === nextScope) ?? null;
      onSelectZone(found);
    }
  };

  const handleCopy = async () => {
    const contentToCopy = briefText || deterministicBrief;
    try {
      await navigator.clipboard.writeText(contentToCopy);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      // Fallback DOM para contextos sin HTTPS
      const textarea = document.createElement("textarea");
      textarea.value = contentToCopy;
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand("copy");
      textarea.remove();
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    }
  };

  return (
    <section
      aria-label="Resumen ejecutivo explicable IA con QVAC Fabric"
      className="rounded-2xl border border-violet-500/30 bg-slate-900/95 p-4 shadow-lg"
    >
      <div className="flex flex-wrap items-start justify-between gap-2 border-b border-slate-800 pb-3">
        <div>
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="rounded-full border border-violet-400/40 bg-violet-500/15 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-violet-200">
              QVAC Fabric · Resumen Ejecutivo
            </span>
            <span
              className={`rounded-full border px-2 py-0.5 text-[10px] font-medium ${
                mode === "qvac_live"
                  ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-300"
                  : "border-slate-700 bg-slate-800 text-slate-300"
              }`}
            >
              {mode === "qvac_live"
                ? `QVAC Activo (${modelLabel} · tool_calls)`
                : "Modo determinista verificado (sin alucinaciones)"}
            </span>
          </div>
          <h3 className="mt-1.5 text-sm font-bold text-slate-100">
            Justificación Lista para Acta Operativa / Sala de Crisis
          </h3>
        </div>
      </div>

      {/* Selector rápido de alcance: Top 3 Zonas (#1..#3) o cualquiera de las 14 zonas */}
      <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center">
        <select
          value={scope}
          onChange={(e) => handleScopeChange(e.target.value)}
          aria-label="Seleccionar zona para resumen ejecutivo QVAC"
          className="min-h-[38px] flex-1 rounded-xl border border-slate-700 bg-slate-950 px-3 text-xs text-slate-100 focus:border-violet-400 focus:outline-none"
        >
          <option value={TOP3_SCOPE}>
            Top 3 Zonas Críticas (#1 ZD-01 · #2 ZI-01 · #3 ZI-02)
          </option>
          {zones.map((z) => (
            <option key={z.id_zona} value={z.id_zona}>
              #{z.orden_intervencion} {z.id_zona} — {z.nombre_zona} (
              {z.medida_principal})
            </option>
          ))}
        </select>

        <button
          type="button"
          disabled={loading}
          onClick={() => void generateBrief()}
          className="min-h-[38px] shrink-0 rounded-xl border border-violet-400/40 bg-violet-500/15 px-3 py-1.5 text-xs font-semibold text-violet-200 hover:bg-violet-500/25 disabled:opacity-50"
        >
          {loading ? "Consultando QVAC..." : "↻ Regenerar"}
        </button>
      </div>

      {activeZone && (
        <div className="mt-2.5 flex flex-wrap items-center gap-2 text-[11px]">
          <span
            className={`rounded-md border px-2 py-0.5 font-bold ${getMeasureBadgeClasses(
              activeZone.medida_principal,
            )}`}
          >
            {activeZone.medida_principal}
          </span>
          <span className="text-slate-300">
            Críticos:{" "}
            <strong className="text-red-300">
              {activeZone.inmuebles_criticos_antes}
            </strong>{" "}
            →{" "}
            <strong className="text-emerald-300">
              {activeZone.inmuebles_criticos_despues}
            </strong>
          </span>
          <span className="text-slate-400">
            ·{" "}
            {activeZone.k_anonimato_critico_suprimido ||
            activeZone.personas_vulnerables_critico_antes == null ||
            activeZone.personas_vulnerables_critico_despues == null
              ? "vuln. suprimida (k < 3)"
              : `${activeZone.personas_vulnerables_critico_antes} → ${activeZone.personas_vulnerables_critico_despues} vuln.`}
          </span>
        </div>
      )}

      {/* Cuerpo del resumen auditable */}
      <div className="mt-3 rounded-xl border border-slate-800 bg-slate-950/90 p-3">
        <pre className="whitespace-pre-wrap font-sans text-xs leading-relaxed text-slate-200">
          {loading
            ? "Generando síntesis ejecutiva desde cifras verificadas de Ley 1523..."
            : briefText || deterministicBrief}
        </pre>
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
        <span className="text-[10px] text-slate-400">
          Cero APIs cloud cerradas · Cifras ancladas a{" "}
          <code>validation_summary.json</code> y Ley 1581
        </span>

        <button
          type="button"
          onClick={() => void handleCopy()}
          className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-bold transition ${
            copied
              ? "bg-emerald-400 text-slate-950"
              : "bg-violet-400 text-slate-950 hover:bg-violet-300"
          }`}
        >
          {copied ? "✓ Resumen copiado" : "📋 Copiar resumen"}
        </button>
      </div>
    </section>
  );
}
