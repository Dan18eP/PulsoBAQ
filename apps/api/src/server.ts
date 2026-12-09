import { serve } from "@hono/node-server";
import { createApp } from "./app.js";
import { env } from "./infrastructure/config/env.js";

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
