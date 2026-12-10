-- Aditiva e idempotente. Probar en PostgreSQL aislado antes de aplicar al despliegue.
BEGIN;
ALTER TABLE visitas_campo ADD COLUMN IF NOT EXISTS estado_anterior text;
CREATE TABLE IF NOT EXISTS public_incidents (
  id text PRIMARY KEY,
  report_id text NOT NULL UNIQUE REFERENCES vigia_reports(id),
  area jsonb NOT NULL,
  published_at timestamptz NOT NULL,
  expires_at timestamptz NOT NULL,
  resolved_at timestamptz,
  resolved_by text REFERENCES "user"(id),
  published_by text NOT NULL REFERENCES "user"(id),
  CONSTRAINT public_incidents_validity CHECK (expires_at > published_at AND expires_at <= published_at + interval '24 hours')
);
ALTER TABLE public_incidents ADD COLUMN IF NOT EXISTS resolved_by text REFERENCES "user"(id);
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'public_incidents_validity' AND conrelid = 'public_incidents'::regclass) THEN
    ALTER TABLE public_incidents ADD CONSTRAINT public_incidents_validity
      CHECK (expires_at > published_at AND expires_at <= published_at + interval '24 hours');
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS public_incidents_active_idx ON public_incidents(expires_at) WHERE resolved_at IS NULL;
COMMIT;
-- Reversión: conservar datos auditables; desactivar el feature y restaurar el código anterior.
-- No borrar publicaciones ni columnas automáticamente.
