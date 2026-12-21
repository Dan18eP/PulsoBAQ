import { Hono } from 'hono';
import { openDataAnalysis } from '../../application/open-data/analysis.js';
export function createOpenDataRoutes(read = openDataAnalysis) {
  const app = new Hono();
  app.get('/api/public/open-data/analysis', async c => {
    c.header('Cache-Control', 'no-store');
    return c.json(await read());
  });
  return app;
}
