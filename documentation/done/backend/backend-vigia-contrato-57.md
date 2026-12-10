# Vigías · contrato, alta y RBAC

Seguimiento en [#57](https://github.com/Dan18eP/PulsoBAQ/issues/57).

Se verificaron el alta con aprobación, el login común, el aislamiento de titulares,
la firma Ed25519, el reenvío idempotente, el registro de la racha y la revocación.

- `pnpm --filter @pulsobq/api typecheck` terminó con código 0.
- `pnpm --filter @pulsobq/api exec tsx tests/vigia-postgres.integration.ts` pasó en PostgreSQL aislado.
- `pnpm test` pasó la suite de API.
- Las pruebas WDK pasaron con RPC local. La liquidación en Sepolia requiere una
  tesorería de prueba configurada y se sigue en la misma issue.
