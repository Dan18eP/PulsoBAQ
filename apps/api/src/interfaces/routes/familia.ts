import { Hono } from "hono";
import {
  emergencyService,
  EmergencyServiceError,
  type ActivateFichaInput,
  type EmergencyService,
  type FamiliaProfilePatch,
  type RegisterNewFamiliaInput,
} from "../../application/emergency/emergency-service.js";
import {
  clearFamiliaSessionCookie,
  getFamiliaSessionCookie,
  setFamiliaSessionCookie,
} from "../../infrastructure/auth/familiaSession.js";
import type { AppVariables } from "../../infrastructure/auth/middleware.js";

function handleServiceError(err: unknown) {
  if (err instanceof EmergencyServiceError) {
    return { status: err.status, body: { error: err.message } };
  }
  return null;
}

export function createFamiliaRoutes(
  service: EmergencyService = emergencyService,
) {
  const router = new Hono<{ Variables: AppVariables }>();

  router.post("/api/familia/activate", async (c) => {
    c.header("Cache-Control", "no-store");
    const body = await c.req.json().catch(() => null);
    if (!body || typeof body !== "object") {
      return c.json({ error: "Payload JSON invalido." }, 400);
    }

    try {
      const profile = await service.activateExistingFicha(
        body as ActivateFichaInput,
      );
      setFamiliaSessionCookie(c, profile.ficha_codigo, profile.id_hogar);
      return c.json({ familia: profile }, 201);
    } catch (err) {
      const mapped = handleServiceError(err);
      if (mapped) return c.json(mapped.body, mapped.status);
      return c.json({ error: "No se pudo activar la ficha familiar." }, 503);
    }
  });

  router.post("/api/familia/register", async (c) => {
    c.header("Cache-Control", "no-store");
    const body = await c.req.json().catch(() => null);
    if (!body || typeof body !== "object") {
      return c.json({ error: "Payload JSON invalido." }, 400);
    }

    try {
      const profile = await service.registerNewFamilia(
        body as RegisterNewFamiliaInput,
      );
      setFamiliaSessionCookie(c, profile.ficha_codigo, profile.id_hogar);
      return c.json({ familia: profile }, 201);
    } catch (err) {
      const mapped = handleServiceError(err);
      if (mapped) return c.json(mapped.body, mapped.status);
      return c.json({ error: "No se pudo registrar el hogar familiar." }, 503);
    }
  });

  router.post("/api/familia/login", async (c) => {
    c.header("Cache-Control", "no-store");
    const body = await c.req.json().catch(() => null);
    if (!body || typeof body !== "object") {
      return c.json({ error: "Payload JSON invalido." }, 400);
    }

    const fichaCodigo =
      typeof (body as { ficha_codigo?: unknown }).ficha_codigo === "string"
        ? (body as { ficha_codigo: string }).ficha_codigo
        : "";
    const pin =
      typeof (body as { pin?: unknown }).pin === "string"
        ? (body as { pin: string }).pin
        : "";

    try {
      const profile = await service.loginFamilia(fichaCodigo, pin);
      setFamiliaSessionCookie(c, profile.ficha_codigo, profile.id_hogar);
      return c.json({ familia: profile }, 200);
    } catch (err) {
      const mapped = handleServiceError(err);
      if (mapped) return c.json(mapped.body, mapped.status);
      return c.json({ error: "No se pudo iniciar sesion familiar." }, 503);
    }
  });

  router.post("/api/familia/logout", (c) => {
    c.header("Cache-Control", "no-store");
    clearFamiliaSessionCookie(c);
    return c.json({ ok: true }, 200);
  });

  router.get("/api/familia/me", async (c) => {
    c.header("Cache-Control", "no-store");
    const session = getFamiliaSessionCookie(c);
    if (!session) {
      return c.json({ error: "No autenticado en modulo Familia." }, 401);
    }

    try {
      const profile = await service.getFamiliaProfile(session.ficha_codigo);
      if (!profile) {
        return c.json({ error: "Perfil familiar no encontrado." }, 404);
      }
      return c.json({ familia: profile }, 200);
    } catch (err) {
      const mapped = handleServiceError(err);
      if (mapped) return c.json(mapped.body, mapped.status);
      return c.json({ error: "No se pudo consultar el perfil familiar." }, 503);
    }
  });

  router.patch("/api/familia/me", async (c) => {
    c.header("Cache-Control", "no-store");
    const session = getFamiliaSessionCookie(c);
    if (!session) {
      return c.json({ error: "No autenticado en modulo Familia." }, 401);
    }

    const body = await c.req.json().catch(() => null);
    if (!body || typeof body !== "object") {
      return c.json({ error: "Payload JSON invalido." }, 400);
    }

    try {
      const profile = await service.updateFamiliaProfile(
        session.ficha_codigo,
        body as FamiliaProfilePatch,
      );
      return c.json({ familia: profile }, 200);
    } catch (err) {
      const mapped = handleServiceError(err);
      if (mapped) return c.json(mapped.body, mapped.status);
      return c.json({ error: "No se pudo actualizar el perfil familiar." }, 503);
    }
  });

  return router;
}
