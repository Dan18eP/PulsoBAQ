# BACKEND-E2E-P2P-VERIFICATION-10: Escenario P2P reproducible y circuito integral aislado en PostgreSQL (HU-16 / HU-17)

* **Área:** `backend`
* **Tarea Notion (`Tareas del Sprint (48h)`):** `HU-16 · Módulo P2P Pear/Holesail` & `HU-17 · QA End-to-End` (Issues `#16`, `#17`, `#21`)
* **Responsable:** `Antigravity`
* **Rama Git:** `feat/api-e2e-p2p-verification`
* **Fecha:** `2026-12-10`

---

## 1. Alcance y Criterios de Aceptación
* [x] Escenario reproducible de réplica P2P entre dos nodos (`apps/api/src/infrastructure/p2p/demo-two-peers.cjs`), claramente rotulado como prueba (`PRUEBA-P2P-SIMULADA-ZI01`) sin modificar fechas del sample oficial ni filtrar campos privados.
* [x] Prueba de integración aislada (`apps/api/tests/e2e-full-circuit.integration.ts`) ejecutada contra un contenedor PostgreSQL efímero (`pulsobq-e2e-isolated`): `drizzle-kit push`, `seed_postgres.py` (910 inmuebles, 1.220 hogares, 14 zonas), `seed-users.ts`, login real `better-auth`, cola `/api/campo/visitas` (30 pendientes), `POST /api/campo/visitas` + recálculo en vivo de 910 inmuebles, verificación en `/api/gestion/inmuebles/:id` y CSV (`911` líneas), `GET /api/gestion/alerts/rain`, despacho simulado `POST /api/gestion/alerts/dispatch` (`SIMULADO_AUDITADO`) y bitácora `/api/gestion/alerts/log`.
* [x] Revisado PR `#58` (`feat/vigia-circuito`) y verificado en `wdk/ledger.ts` que ningún pago Sepolia pasa a `PAID` sin recibo y `Transfer` hash verificable (permanece `HELD`/`RETRY`).

---

## 2. Archivos Creados o Modificados (Garantía de Cero Colisión)
* `apps/api/src/infrastructure/p2p/demo-two-peers.cjs` — Demostración reproducible de réplica P2P entre 2 pares con alerta de prueba.
* `apps/api/tests/e2e-full-circuit.integration.ts` — Circuito completo aislado API + PostgreSQL + recálculo + alerta simulada.
* `documentation/done/backend/backend-e2e-p2p-verification-hu16-10.md` — Registro de entrega.
* `documentation/changelog/10-12-2026-changelog.md` — Bitácora diaria.

Confirmación: No se modificaron archivos fuera del área `backend` ni archivos originales de `challenge/`.

---

## 3. Verificación y Pruebas Ejecutadas
```powershell
node apps/api/src/infrastructure/p2p/demo-two-peers.cjs
# + Contenedor efimero PostgreSQL 16 (puerto 25432):
./apps/api/node_modules/.bin/tsx --test apps/api/tests/e2e-full-circuit.integration.ts
```
* **Resultado observado:** Réplica P2P de 2 nodos verificada (`recibido_en_b` contiene `PRUEBA-P2P-SIMULADA-ZI01` sin campos privados); circuito E2E aislado en PostgreSQL `1/1` aprobado (`910` inmuebles recalculados, `911` líneas CSV, notificación `SIMULADO_AUDITADO` en bitácora).
