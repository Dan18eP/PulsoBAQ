# other-entrega-pitch-hu17-01

**HU:** HU-17 (#17) · **Rama:** feat/docs-entrega-pitch · **Autor:** xclipsy

## Entrega
- `README.md`: actualizado arranque reproducible (`docker compose up -d`, `python3 scripts/clean_sample.py`, `pnpm db:push`, `python3 scripts/seed_postgres.py`, `pnpm db:seed-users`, `pnpm dev`) y comandos de QA.
- `docs/guion-pitch-5min.md`: creado guion cronometrado de 5 minutos (5 bloques) + banco Q&A de 5 minutos.
- `docs/documento-integracion-institucional.md`: validada extensión (`70` líneas, `1.198` palabras, <= 3 páginas).

## Verificación (QA End-to-End)
```
pnpm --filter @pulsobq/api test       -> 30 pass, 0 fail
pnpm --filter @pulsobq/web typecheck  -> OK (0 errores)
pnpm --filter @pulsobq/web build      -> ✓ 269 modules built in 5.24s
node --test apps/web/tests/*.test.ts  -> 19 pass, 0 fail
```
