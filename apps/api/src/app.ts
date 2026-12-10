import { createVigiaRoutes } from './interfaces/routes/vigia.js';
import { createVigiaOperationsRoutes } from "./interfaces/routes/vigia-operations.js";
import { existsSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { serveStatic } from "@hono/node-server/serve-static";
import { Hono, type Context } from "hono";
import { cors } from "hono/cors";
import { auth } from "./infrastructure/auth/auth.js";
import { requireRole, type AppVariables } from "./infrastructure/auth/middleware.js";
import { env, validateProductionEnv } from "./infrastructure/config/env.js";
import { checkDatabaseConnection } from "./infrastructure/db/index.js";
import { createAlertsRoutes } from "./interfaces/routes/alerts.js";
import { createAssistantRoutes } from "./interfaces/routes/assistant.js";
import { createCampoRoutes } from "./interfaces/routes/campo.js";
import { createGestionInmueblesRoutes } from "./interfaces/routes/gestion-inmuebles.js";
import { createGestionPlanRoutes } from "./interfaces/routes/gestion-plan.js";
import { createPublicRoutes } from "./interfaces/routes/public.js";
import { createOpenDataRoutes } from './interfaces/routes/open-data.js';
import { createVisitHistoryRoutes } from './interfaces/routes/visit-history.js';
import { createIncidentRoutes } from './interfaces/routes/incidents.js';
import { createFamiliaRoutes } from "./interfaces/routes/familia.js";
import { createEmergencyRoutes } from "./interfaces/routes/emergency.js";
import { createCompromisedZonesRoutes } from "./interfaces/routes/compromised-zones.js";
import { createFzapWebhookRoutes } from "./interfaces/routes/webhooks-fzap.js";

const __dirname = dirname(fileURLToPath(import.meta.url));

export function resolveWebDist(extraCandidates: string[] = []): string | null {
  const candidates = [
    ...extraCandidates,
    resolve(__dirname, "../../web/dist"),
    resolve(process.cwd(), "apps/web/dist"),
    resolve(process.cwd(), "../web/dist"),
  ];
  for (const dir of candidates) {
    if (existsSync(resolve(dir, "index.html"))) {
      return dir;
    }
  }
  return null;
}

export interface CreateAppOptions {
  checkDb?: () => Promise<boolean>;
  validateEnv?: () => { ok: boolean; errors: string[] };
  webDistDir?: string | null;
  isProduction?: boolean;
}

export function createApp(options: CreateAppOptions = {}) {
  const app = new Hono<{ Variables: AppVariables }>();
  const checkDb = options.checkDb ?? checkDatabaseConnection;
  const validateEnv = options.validateEnv ?? (() => validateProductionEnv());
  const isProduction = options.isProduction ?? env.nodeEnv === "production";

  app.use(
    "/api/*",
    cors({
      origin: env.trustedOrigins,
      allowHeaders: ["Content-Type", "Authorization"],
      allowMethods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
      credentials: true,
    }),
  );

  // Liveness: confirma que el proceso HTTP responde sin depender de BD externa
  app.get("/api/health/live", (c) => {
    return c.json({
      ok: true,
      status: "live",
      service: "pulsobq-api",
      env: env.nodeEnv,
      timestamp: new Date().toISOString(),
    });
  });

  // Readiness: exige dependencias indispensables (PostgreSQL y config obligatoria de producción)
  const readinessHandler = async (c: Context<{ Variables: AppVariables }>) => {
    const dbConnected = await checkDb();
    const envCheck = validateEnv();
    const ready = dbConnected && envCheck.ok;

    return c.json(
      {
        ok: ready,
        status: ready ? "ready" : "not_ready",
        service: "pulsobq-api",
        db: dbConnected ? "connected" : "disconnected",
        ...(envCheck.ok ? {} : { config_errors: envCheck.errors }),
        env: env.nodeEnv,
        timestamp: new Date().toISOString(),
      },
      ready ? 200 : 503,
    );
  };

  app.get("/api/health/ready", readinessHandler);
  app.get("/api/health", readinessHandler);

  // Endpoints reales de autenticación (better-auth)
  app.on(["POST", "GET"], "/api/auth/*", (c) => auth.handler(c.req.raw));

  // Endpoints base protegidos por RBAC (verificación de roles)
  app.get("/api/gestion/me", requireRole("gestor_riesgo"), (c) => {
    return c.json({ user: c.get("user") });
  });

  app.get(
    "/api/campo/me",
    requireRole("funcionario_campo", "gestor_riesgo"),
    (c) => {
      return c.json({ user: c.get("user") });
    },
  );

  // Rutas de gestión del riesgo (HU-05, HU-06, HU-07), campo y portal público
  app.route("/", createGestionInmueblesRoutes());
  app.route("/", createGestionPlanRoutes());
  app.route("/", createCampoRoutes());
  app.route("/", createAlertsRoutes());
  app.route("/", createVigiaRoutes());
  app.route("/", createVigiaOperationsRoutes());
  app.route("/", createAssistantRoutes());
  app.route("/", createFzapWebhookRoutes());
  app.route("/", createPublicRoutes());
  app.route('/', createOpenDataRoutes());
  app.route('/', createVisitHistoryRoutes());
  app.route('/', createIncidentRoutes());
  app.route("/", createFamiliaRoutes());
  app.route("/", createEmergencyRoutes());
  app.route("/", createCompromisedZonesRoutes());

  app.all("/api/*", (c) => c.json({ error: "Ruta API no encontrada" }, 404));

  // En producción (Railway/Docker), sirve el frontend compilado desde apps/web/dist
  const webDist =
    options.webDistDir !== undefined ? options.webDistDir : resolveWebDist();
  if (isProduction && webDist && existsSync(resolve(webDist, "index.html"))) {
    app.use("/*", serveStatic({ root: webDist }));
    app.get("*", serveStatic({ path: resolve(webDist, "index.html") }));
  }

  return app;
}
