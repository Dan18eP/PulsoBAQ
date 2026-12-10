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
  processing?: "local" | "remote";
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
}): Promise<{ text: string; mode: "qvac_live" | "deterministic_fallback"; modelLabel?: string; processing?: "local" | "remote" }> {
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
        processing: res.processing ?? "remote",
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
  const [outcome, setOutcome] = useState<Awaited<ReturnType<typeof resolveQvacZoneBrief>> | null>(null);
  const [briefText, setBriefText] = useState<string>("");
  const [loading, setLoading] = useState<boolean>(false);
  const [copied, setCopied] = useState<boolean>(false);
  const briefControllerRef = useRef(createLatestBriefController());

  // Sincroniza selector cuando el funcionario hace clic en una tarjeta de ZonePlanView
  useEffect(() => {
    setScope(focusedZone?.id_zona ?? TOP3_SCOPE);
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
    setOutcome(outcome);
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
      aria-label="Síntesis ejecutiva para toma de decisiones"
      className="rounded-2xl border border-slate-200/80 bg-white/95 shadow-sm p-4"
    >
      <div className="space-y-2 border-b border-slate-200 pb-3">
        <h3 className="text-sm font-bold text-slate-900">Síntesis ejecutiva para toma de decisiones</h3>
        <span className="inline-flex rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-800">
          {outcome?.mode !== "qvac_live"
            ? "Resumen determinista · Ley 1581"
            : outcome.processing === "local"
              ? "QVAC local · Ley 1581"
              : "Resumen asistido · Ley 1581"}
          {outcome?.modelLabel && ` · ${outcome.modelLabel}`}
        </span>
      </div>

      {/* Selector rápido de alcance: Top 3 Zonas (#1..#3) o cualquiera de las 14 zonas */}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <select
          value={scope}
          onChange={(e) => handleScopeChange(e.target.value)}
          aria-label="Seleccionar zona para la síntesis ejecutiva"
          className="min-h-[38px] min-w-0 flex-1 rounded-xl border border-slate-300 bg-slate-50 px-3 text-xs text-slate-900 focus-visible:outline-2 focus-visible:outline-green-700"
        >
          <option value={TOP3_SCOPE}>
            Tres zonas prioritarias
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
          className="min-h-[38px] shrink-0 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-50"
        >
          {loading ? "Generando…" : "Regenerar"}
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
          <span className="text-slate-700">
            Críticos:{" "}
            <strong className="text-red-800">
              {activeZone.inmuebles_criticos_antes}
            </strong>{" "}
            →{" "}
            <strong className="text-emerald-800">
              {activeZone.inmuebles_criticos_despues}
            </strong>
          </span>
          <span className="text-slate-600">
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
      <div className="mt-3 max-h-56 overflow-y-auto rounded-xl border border-slate-200 bg-slate-50 p-3">
        {loading ? (
          <p role="status" className="text-sm text-slate-600">Preparando la síntesis…</p>
        ) : (
          <BriefContent text={briefText || deterministicBrief} />
        )}
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
        <span className="text-[10px] text-slate-600">
          Indicadores de población agregados conforme a la Ley 1581
        </span>

        <button
          type="button"
          onClick={() => void handleCopy()}
          className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-bold transition ${
            copied
              ? "bg-emerald-50 text-emerald-800"
              : "bg-slate-900 text-white hover:bg-slate-800"
          }`}
        >
          {copied ? "✓ Resumen copiado" : "Copiar resumen"}
        </button>
      </div>
    </section>
  );
}


function BriefContent({ text }: { text: string }) {
  const blocks: { type: "heading" | "paragraph" | "list"; lines: string[] }[] = [];
  for (const source of text.split("\n")) {
    const line = source.trim();
    if (!line) continue;

    const bullet = /^(?:[•*+-]\s+|\d+[.)]\s+)/.test(line);
    const heading = /^#{1,6}\s+/.test(line) || /^RESUMEN EJECUTIVO/.test(line);
    const clean = line.replace(/^(?:[•*+-]\s+|\d+[.)]\s+|#{1,6}\s+)/, "")
      .replace(/[*`]/g, "")
      .replace(/suprimida por k-anonimato \(k < 3\)|dato suprimido por k-anonimato|k<3/g, "dato suprimido por k-anonimato");
    const previous = blocks.at(-1);
    if (bullet && previous?.type === "list") {
      previous.lines.push(clean);
    } else {
      blocks.push({ type: bullet ? "list" : heading ? "heading" : "paragraph", lines: [clean] });
    }
  }

  return (
    <div className="space-y-2 text-sm leading-relaxed text-slate-700">
      {blocks.map(({ type, lines }, index) => {
        if (type === "list") {
          return <ul key={index} className="list-disc space-y-1.5 pl-4">{lines.map((line, item) => <li key={item}>{line}</li>)}</ul>;
        }
        if (type === "heading") return <h4 key={index} className="font-semibold text-slate-900">{lines[0]}</h4>;
        return <p key={index}>{lines[0]}</p>;
      })}
    </div>
  );
}
