import { serve } from "@hono/node-server";
import { createApp } from "./app.js";
import { env, validateProductionEnv } from "./infrastructure/config/env.js";

const prodEnvCheck = validateProductionEnv();
if (!prodEnvCheck.ok) {
  console.error(
    `[pulsobq-api] Configuración de producción inválida: ${prodEnvCheck.errors.join("; ")}`,
  );
  process.exit(1);
}

const app = createApp();

serve(
  {
    fetch: app.fetch,
    port: env.port,
  },
  (info) => {
    console.log(
      `[pulsobq-api] corriendo en http://localhost:${info.port} (${env.nodeEnv})`,
    );
  },
);
