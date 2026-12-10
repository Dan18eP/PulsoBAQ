import { Hono } from 'hono';
import { PublicationError, publicationService } from '../../application/incidents/publication.js';
import { requireRole, type AppVariables } from '../../infrastructure/auth/middleware.js';
export function createIncidentRoutes(service = publicationService) {
  const app = new Hono<{ Variables: AppVariables }>();
  app.get('/api/public/incidents', async c => {
    c.header('Cache-Control', 'no-store');
    try { return c.json(await service.feed()); } catch { return c.json({ error: 'No se pudo verificar la vigencia de incidentes.' }, 503); }
  });
  const path = '/api/gestion/vigias/reportes/:id/alerta-publica';
  app.get(path, requireRole('gestor_riesgo'), async c => {
    c.header('Cache-Control', 'no-store');
    try { return c.json(await service.get(c.req.param('id') ?? '')); }
    catch { return c.json({ error: 'Publicación no disponible.' }, 503); }
  });
  app.post(path, requireRole('gestor_riesgo'), async c => {
    c.header('Cache-Control', 'no-store');
    try {
      const result = await service.publish(c.req.param('id') ?? '', await c.req.json().catch(() => null), c.get('user').id);
      return c.json(result, result.repeated ? 200 : 201);
    } catch (error) { if (error instanceof PublicationError) return c.json({ error: error.message }, error.status); return c.json({ error: 'No se pudo confirmar la publicación.' }, 503); }
  });
  app.patch(path, requireRole('gestor_riesgo'), async c => {
    c.header('Cache-Control', 'no-store');
    const body = await c.req.json().catch(() => null);
    if (body?.action !== 'resolve') return c.json({ error: 'Acción inválida.' }, 400);
    try { return c.json(await service.resolve(c.req.param('id') ?? '', c.get('user').id)); }
    catch (error) { if (error instanceof PublicationError) return c.json({ error: error.message }, error.status); return c.json({ error: 'No se pudo confirmar la resolución.' }, 503); }
  });
  return app;
}
