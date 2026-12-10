# BACKEND-CAMPO-ALERTAS-SMS-HU07-04: Persistencia de Visitas `/campo`, Alertas de Lluvia y SMS en Vivo (`acepta_notificaciones=True`)

* **Área:** `backend`
* **Tarea Notion / GitHub Issue:** `HU-07` — [#7](https://github.com/Dan18eP/PulsoBAQ/issues/7)
* **Responsable:** `Dan18eP`
* **Rama Git:** `feat/api-campo-alertas-sms`
* **Fecha:** `2026-12-09`

---

## 1. Alcance y Criterios de Aceptación
* [x] `GET /api/campo/visitas` lista construcciones prioritarias (`30` obras `2026` sin `fecha_ultima_visita` primero) protegido con `requireRole("funcionario_campo")`.
* [x] `POST /api/campo/visitas` persiste la visita en `visitas_campo`, actualiza `fecha_ultima_visita`, `sin_visita_tecnica` y `estado_estructural` en `inmuebles`, y recalcula en vivo puntajes Ley 1523 y `posicion_priorizacion` (`910` predios).
* [x] `GET /api/gestion/alerts/rain` cruza `lluvia_horaria` (`2.880` lecturas) × `estaciones_lluvia` × `zonas_amenaza.umbral_lluvia_mm_h`, retornando severidad (`ALERTA_ROJA` / `ALERTA_NARANJA`) y conteos de consentimiento Ley 1581.
* [ ] `POST /api/gestion/alerts/dispatch` filtra estrictamente `acepta_notificaciones = true` y registra la campaña. Solo envía SMS a `SMS_TEST_RECIPIENT` configurado en el servidor; ningún destino del request lo reemplaza. `hogares_elegibles` cuenta consentimientos y `sms_prueba_aceptados` reporta aceptación por el proveedor activo (`android-sms-gateway` por defecto, con Twilio desactivado y conservado en código), no entrega garantizada al operador. El envío real al número autorizado queda pendiente de prueba manual con el dispositivo Android en línea.

---

## 2. Archivos Creados o Modificados (Garantía de Cero Colisión)
* `.env.example`
* `apps/api/src/infrastructure/config/env.ts`
* `apps/api/src/infrastructure/messaging/smsAdapter.ts`
* `apps/api/src/application/campo/campo-service.ts`
* `apps/api/src/application/alerts/alerts-service.ts`
* `apps/api/src/interfaces/routes/campo.ts`
* `apps/api/src/interfaces/routes/alerts.ts`
* `apps/api/src/app.ts`
* `apps/api/tests/campo-alerts.test.ts`
* `apps/api/tests/campo-alerts.e2e.ts`
* `apps/web/src/features/gestion/components/RainAlertsConsole.tsx` *(excepción autorizada: ajuste solo de etiquetas visibles `"SMS Twilio"` → `"SMS Gateway"`, sin tocar lógica ni contratos)*

Confirmación: No se modificaron archivos de `scripts/`, `data/` ni `challenge/`.

---

## 3. Verificación y Pruebas Ejecutadas
```powershell
pnpm --filter @pulsobq/api typecheck
pnpm --filter @pulsobq/api test
pnpm --filter @pulsobq/api build
pnpm --filter @pulsobq/web typecheck
pnpm --filter @pulsobq/web build
pnpm --filter @pulsobq/api exec tsx --test ../web/tests/*.test.ts
```
* **Resultado observado:**
  * `@pulsobq/api` `typecheck`: código de salida `0`.
  * `@pulsobq/api` `test`: `23/23` pruebas unitarias/rutas aprobadas (incluye RBAC, `android_gateway` REST Basic Auth mockeado/simulado, selección de proveedor por defecto vs `twilio` opcional y cruce de lluvia vs umbral).
  * `@pulsobq/api` `build`: código de salida `0`.
  * `@pulsobq/web` `typecheck` y `build`: código de salida `0`; pruebas web (`../web/tests/*.test.ts`): `10/10` aprobadas.
  * Nota E2E (`campo-alerts.e2e.ts`): en la corrida local previa contra `pulsobq-postgres` obtuvo `1/1`; tras este cambio no pudo re-ejecutarse en este entorno por configuración local de `.env` (`SMS_TEST_RECIPIENT` definido) y desincronización de contraseña semilla de `campo@pulsobq.gov.co` (`401`).
