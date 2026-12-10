import { Hono, type MiddlewareHandler } from "hono";
import {
  campoVisitasService,
  VisitConflictError,
  VALID_ESTADOS_ESTRUCTURALES,
  type CampoVisitasService,
  type EstadoEstructural,
} from "../../application/campo/campo-service.js";
import {
  createQvacLocalBridge,
  type QvacLocalBridge,
} from "../../infrastructure/ai/qvacLocalBridge.js";
import {
  createVisionBridge,
  type VisionBridge,
} from "../../infrastructure/ai/visionBridge.js";
import {
  requireRole,
  type AppVariables,
} from "../../infrastructure/auth/middleware.js";

function parsePositiveInt(
  value: string | undefined,
  fallback: number,
): number {
  if (!value) return fallback;
  const parsed = Number.parseInt(value, 10);
  if (Number.isNaN(parsed) || parsed < 1) return fallback;
  return parsed;
}

function parseBool(value: string | undefined): boolean {
  if (!value) return false;
  const norm = value.trim().toLowerCase();
  return norm === "true" || norm === "1" || norm === "si";
}

export function createCampoRoutes(
  service: CampoVisitasService = campoVisitasService,
  localBridge: QvacLocalBridge = createQvacLocalBridge(),
  visionBridge: VisionBridge = createVisionBridge(),
  campoAuthMiddleware: MiddlewareHandler<{ Variables: AppVariables }> = requireRole("funcionario_campo"),
) {
  const router = new Hono<{ Variables: AppVariables }>();

  router.use("/api/campo/visitas", campoAuthMiddleware);
  router.use("/api/campo/visitas/*", campoAuthMiddleware);
  router.use("/api/campo/transcribe", campoAuthMiddleware);
  router.use("/api/campo/vision-analyze", campoAuthMiddleware);

  router.post("/api/campo/vision-analyze", async (c) => {
    const contentLength = Number(c.req.header("content-length"));
    if (Number.isFinite(contentLength) && contentLength > 8 * 1024 * 1024) {
      return c.json({ error: "Imagen excede el límite permitido (4 MB)." }, 413);
    }
    const body = await c.req.json().catch(() => null);
    const imageBase64 =
      typeof body?.image_base64 === "string" ? body.image_base64.trim() : "";
    const zoneId =
      typeof body?.id_zona === "string" && body.id_zona.trim()
        ? body.id_zona.trim().slice(0, 64)
        : "CAMPO-ON-DEMAND";

    if (!imageBase64 || imageBase64.length > 5_500_000) {
      return c.json({ error: "Imagen inválida o supera el límite permitido (4 MB)." }, 400);
    }

    if (!visionBridge.isEnabled()) {
      return c.json(
        { error: "Worker local de Visión Edge (YOLO) no habilitado." },
        503,
      );
    }

    const user = c.get("user");
    const analysis = await visionBridge.analyzeImage(
      imageBase64,
      zoneId,
      user?.id ? `campo-${user.id}` : "campo-tablet",
    );
    if (!analysis) {
      return c.json(
        { error: "Worker local de Visión Edge (YOLO) no disponible en este momento." },
        503,
      );
    }

    return c.json({
      ...analysis,
      source: "yolo_edge",
    });
  });

  router.post("/api/campo/transcribe", async (c) => {
    const contentLength = Number(c.req.header("content-length"));
    if (Number.isFinite(contentLength) && contentLength > 8 * 1024 * 1024) {
      return c.json({ error: "Audio excede el límite permitido (5 MB)." }, 413);
    }
    const body = await c.req.json().catch(() => null);
    const audioBase64 =
      typeof body?.audio_base64 === "string" ? body.audio_base64.trim() : "";
    const mimeType =
      typeof body?.mime_type === "string" ? body.mime_type.trim() : "audio/webm";
    if (!audioBase64 || audioBase64.length > 7_000_000) {
      return c.json({ error: "Audio inválido o demasiado grande." }, 400);
    }
    const bytes = Buffer.from(audioBase64, "base64");
    if (bytes.byteLength === 0 || bytes.byteLength > 5 * 1024 * 1024) {
      return c.json({ error: "Audio inválido o supera 5 MB." }, 400);
    }
    const text = await localBridge.transcribeAudio(bytes, mimeType);
    if (!text) {
      return c.json(
        { error: "Transcripción local QVAC Whisper no disponible." },
        503,
      );
    }
    return c.json({ text, source: "qvac_whisper" });
  });

  router.get("/api/campo/visitas", async (c) => {
    const idZona = c.req.query("id_zona")?.trim() || undefined;
    const soloSinVisita = parseBool(c.req.query("solo_sin_visita"));
    const page = parsePositiveInt(c.req.query("page"), 1);
    const pageSize = parsePositiveInt(c.req.query("pageSize"), 50);

    const result = await service.listPriorityCampoInmuebles({
      idZona,
      soloSinVisita,
      page,
      pageSize,
    });

    return c.json(result);
  });

  router.post("/api/campo/visitas", async (c) => {
    let body: {
      id_inmueble?: unknown;
      estado_estructural_reportado?: unknown;
      es_obra_nueva_2026?: unknown;
      observaciones?: unknown;
      latitud_campo?: unknown;
      longitud_campo?: unknown;
      idempotency_key?: unknown;
    };

    try {
      body = await c.req.json();
    } catch {
      return c.json({ error: "Payload JSON inválido" }, 400);
    }
    if (!body || typeof body !== 'object' || Array.isArray(body)) return c.json({ error: 'Objeto JSON requerido.' }, 400);
    if ((body.es_obra_nueva_2026 !== undefined && typeof body.es_obra_nueva_2026 !== 'boolean') ||
        (body.observaciones !== undefined && (typeof body.observaciones !== 'string' || body.observaciones.length > 2000)) ||
        (body.idempotency_key !== undefined && (typeof body.idempotency_key !== 'string' || body.idempotency_key.length > 128))) return c.json({ error: 'Campos de visita inválidos.' }, 400);
    if ((body.latitud_campo !== undefined || body.longitud_campo !== undefined) &&
        (typeof body.latitud_campo !== 'number' || !Number.isFinite(body.latitud_campo) || Math.abs(body.latitud_campo) > 90 ||
         typeof body.longitud_campo !== 'number' || !Number.isFinite(body.longitud_campo) || Math.abs(body.longitud_campo) > 180)) return c.json({ error: 'Coordenadas inválidas.' }, 400);

    const idInmueble =
      typeof body.id_inmueble === "string" ? body.id_inmueble.trim() : "";
    const estado =
      typeof body.estado_estructural_reportado === "string"
        ? (body.estado_estructural_reportado.trim() as EstadoEstructural)
        : undefined;

    if (!/^[\w-]{1,100}$/.test(idInmueble)) {
      return c.json({ error: "id_inmueble es obligatorio" }, 400);
    }
    if (!estado || !VALID_ESTADOS_ESTRUCTURALES.has(estado)) {
      return c.json(
        {
          error:
            "estado_estructural_reportado inválido. Usa: Bueno, Regular o Malo.",
        },
        400,
      );
    }

    const idempotencyKey =
      c.req.header("x-idempotency-key")?.trim() ||
      (typeof body.idempotency_key === "string"
        ? body.idempotency_key.trim()
        : undefined);

    const user = c.get("user");
    if (idempotencyKey && idempotencyKey.length > 128) return c.json({ error: 'Clave inválida.' }, 400);
    try {
    const result = await service.registerCampoVisita(
      {
        id_inmueble: idInmueble,
        estado_estructural_reportado: estado,
        es_obra_nueva_2026: Boolean(body.es_obra_nueva_2026),
        observaciones:
          typeof body.observaciones === "string" ? body.observaciones : undefined,
        latitud_campo:
          typeof body.latitud_campo === "number"
            ? body.latitud_campo
            : undefined,
        longitud_campo:
          typeof body.longitud_campo === "number"
            ? body.longitud_campo
            : undefined,
        idempotency_key: idempotencyKey,
      },
      user.id,
    );

    if (!result) {
      return c.json({ error: "Inmueble no encontrado" }, 404);
    }

    return c.json(result, result.deduplicado ? 200 : 201);
    } catch (error) {
      if (error instanceof VisitConflictError) return c.json({ error: error.message }, 409);
      return c.json({ error: 'No se confirmó el registro. Consulta el historial antes de reenviar.' }, 503);
    }
  });

  return router;
}
