import { Hono } from "hono";
import { analyzeCompromisedZones } from "../../application/open-data/compromised-zones.js";

export function createCompromisedZonesRoutes(
  reader: () => ReturnType<typeof analyzeCompromisedZones> = () => analyzeCompromisedZones(),
) {
  const app = new Hono();
  app.get("/api/public/compromised-zones", async (c) => {
    c.header("Cache-Control", "no-store");
    try {
      return c.json(await reader());
    } catch (error) {
      console.error("[compromised-zones]", (error as Error).name);
      return c.json({ error: "No se pudo calcular el analisis territorial." }, 500);
    }
  });
  return app;
}
