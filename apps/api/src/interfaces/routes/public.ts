import { Hono } from "hono";
import {
  publicPortalService,
  type PublicPortalService,
} from "../../application/plan/public-service.js";
import type { AppVariables } from "../../infrastructure/auth/middleware.js";

export function createPublicRoutes(
  service: PublicPortalService = publicPortalService,
) {
  const router = new Hono<{ Variables: AppVariables }>();

  router.get("/api/public/summary", async (c) => {
    const summary = await service.getPublicSummary();
    return c.json(summary);
  });

  router.get("/api/public/ficha/:codigo", async (c) => {
    const codigo = c.req.param("codigo");
    const ficha = await service.getPublicFichaByCodigo(codigo);

    if (!ficha) {
      return c.json(
        { error: "Código de ficha no encontrado." },
        404,
      );
    }

    return c.json(ficha);
  });

  return router;
}
