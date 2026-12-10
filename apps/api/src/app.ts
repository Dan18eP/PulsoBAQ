import { createVigiaOperationsRoutes } from "./interfaces/routes/vigia-operations.js";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { serveStatic } from "@hono/node-server/serve-static";
import { Hono } from "hono";
import { cors } from "hono/cors";
import { auth } from "./infrastructure/auth/auth.js";
import { requireRole, type AppVariables } from "./infrastructure/auth/middleware.js";
import { env } from "./infrastructure/config/env.js";
import { checkDatabaseConnection } from "./infrastructure/db/index.js";
import { createAlertsRoutes } from "./interfaces/routes/alerts.js";
import { createAssistantRoutes } from "./interfaces/routes/assistant.js";
import { createCampoRoutes } from "./interfaces/routes/campo.js";
import { createGestionInmueblesRoutes } from "./interfaces/routes/gestion-inmuebles.js";
import { createGestionPlanRoutes } from "./interfaces/routes/gestion-plan.js";
import { createPublicRoutes } from "./interfaces/routes/public.js";

import { createVigiaRoutes } from './interfaces/routes/vigia.js';

export function createApp() {
  const app = new Hono<{ Variables: AppVariables }>();

  app.use(
    "/api/*",
    cors({
      origin: env.trustedOrigins,
      allowHeaders: ["Content-Type", "Authorization"],
      allowMethods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
      credentials: true,
    }),
  );

  app.get("/api/health", async (c) => {
    const dbConnected = await checkDatabaseConnection();
    return c.json({
      ok: true,
      service: "pulsobq-api",
      db: dbConnected ? "connected" : "disconnected",
      env: env.nodeEnv,
      timestamp: new Date().toISOString(),
    });
  });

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
  app.route("/", createPublicRoutes());

  // En producción (Railway), sirve el frontend compilado desde apps/web/dist
  const webDist = resolve(process.cwd(), "../web/dist");
  if (env.nodeEnv === "production" && existsSync(webDist)) {
    app.use("/*", serveStatic({ root: webDist }));
    app.get("*", serveStatic({ path: resolve(webDist, "index.html") }));
  }

  return app;
}
