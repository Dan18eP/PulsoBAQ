# backend-wdk-ledger-20: Incentivos opcionales USD₮

- Historia: [HU-20, issue #21](https://github.com/Dan18eP/PulsoBAQ/issues/21).
- Rama: `feat/api-wdk-ledger`, desde `origin/develop` (`011c85f`).
- Fecha de implementación: 2026-12-09, America/Bogota.
- Propiedad: exclusivamente `apps/api/src/infrastructure/wdk/**`.
- Registro conservado dentro del módulo para respetar el alcance exclusivo de la HU.

## Criterios implementados

- [x] Interfaces `VigilanteNode` y `RiskEvent` compatibles con §5.1 del contrato.
- [x] Deduplicación por UUID/amenaza a <50 m y <5 min, sin créditos adicionales.
- [x] Consenso con dos UUID distintos, misma zona/amenaza/ventana y confianza mínima.
- [x] Crédito fijo y cap por UUID/hora con aritmética entera; confianza mínima.
- [x] Plugin real `@tetherto/wdk-policies` adjuntado antes de recuperar la cuenta;
      valida cap, confianza, token, red, receptor, cantidad, calldata y límite de fee.
- [x] Corte de horas UTC cerradas, una transferencia ERC20 por UUID/hora.
- [x] Firma WDK real, persistencia previa al envío y reintento de la misma transacción.
- [x] `PAID` sólo con recibo exitoso y transferencia ERC20 confirmada/verificada;
      `HELD`/`RETRY` ante fallos. Hash en lote, evento y nodo.
- [x] Persistencia atómica, exclusión de escritores y recuperación tras reinicio.
- [x] CLI de registro/reporte/estado/corte/worker y guía con configuración testnet.
- [ ] Evidencia de transferencia en Sepolia pública: requiere RPC, token desplegado,
      tesorería de prueba financiada y receptor controlado. No ejecutada en esta entrega.

## Archivos

`types.ts`, `ledger.ts`, `store.ts`, `policies.ts`, `gateway.ts`, `worker.ts`,
`tests/ledger.test.ts`, `tests/policies.test.ts`, `tests/gateway.test.ts`,
`package.json`, `package-lock.json`, `tsconfig.json`, `.gitignore`, `README.md`
y este registro. No se cambian API institucional, frontend, esquemas de BD,
`challenge/`, `.env`, dependencias raíz ni trabajo de otros autores.

## Verificación real

```powershell
npm run typecheck --prefix apps/api/src/infrastructure/wdk --workspaces=false
npm test --prefix apps/api/src/infrastructure/wdk --workspaces=false
npm start --prefix apps/api/src/infrastructure/wdk --workspaces=false -- status
npm run typecheck --prefix apps/api --workspaces=false
npm test --prefix apps/api --workspaces=false
git diff --check
```

Resultados: typecheck del módulo y backend sin errores; **14/14 pruebas del módulo**,
**24/24 pruebas existentes del backend**; `status` devuelve cero nodos/eventos/lotes
en el ledger nuevo. `git diff --check` sin errores. Las pruebas RPC locales requieren
acceso a sockets localhost en entornos restringidos.

Las pruebas incluyen firma EVM WDK y plugin de políticas reales, y servidor RPC
local simulado. No se difundieron transacciones a redes públicas, no se usaron
semillas personales, QVAC ni servicios SMS. El hash sintético/local no se presenta
como evidencia verificable en un explorador público.

## Límite de integración

El módulo ofrece `consensusEvents()` al adaptador futuro. No altera el riesgo en
`/gestion`: la integración de ese efecto exige cambios fuera del área de HU-20.
La CLI es de operador; registro de UUID y reportes deben entrar por un adaptador
autenticado en una integración posterior. El archivo durable es de un único
escritor por ruta; no se declara soporte multiinstancia ni resistencia Sybil.
