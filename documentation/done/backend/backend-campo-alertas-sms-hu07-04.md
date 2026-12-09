# BACKEND-CAMPO-ALERTAS-SMS-HU07-04: Persistencia de Visitas `/campo`, Alertas de Lluvia y SMS en Vivo (`acepta_notificaciones=True`)

* **Área:** `backend`
* **Tarea Notion / GitHub Issue:** `HU-07` — [#7](https://github.com/Dan18eP/PulsoBAQ/issues/7)
* **Responsable:** `Dan18eP`
* **Rama Git:** `feat/api-campo-alertas-sms`
* **Fecha:** `2026-12-09`

---

## 1. Alcance y Criterios de Aceptación
* [x] `GET /api/campo/visitas` lista construcciones prioritarias (`30` obras `2026` sin `fecha_ultima_visita` primero) protegido con `requireRole("funcionario_campo", "gestor_riesgo")`.
* [x] `POST /api/campo/visitas` persiste la visita en `visitas_campo`, actualiza `fecha_ultima_visita`, `sin_visita_tecnica` y `estado_estructural` en `inmuebles`, y recalcula en vivo puntajes Ley 1523 y `posicion_priorizacion` (`910` predios).
* [x] `GET /api/gestion/alerts/rain` cruza `lluvia_horaria` (`2.880` lecturas) × `estaciones_lluvia` × `zonas_amenaza.umbral_lluvia_mm_h`, retornando severidad (`ALERTA_ROJA` / `ALERTA_NARANJA`) y conteos de consentimiento Ley 1581.
* [x] `POST /api/gestion/alerts/dispatch` filtra estrictamente `acepta_notificaciones = true` (`992/1.220` ciudad), registra bitácora auditable en `notificaciones_log` y dispara SMS en tiempo real vía Twilio REST API (`TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_FROM_NUMBER`) hacia el número de prueba del equipo (con fallback `SIMULADO_AUDITADO` en entornos sin credenciales o con máscara).

---

## 2. Archivos Creados o Modificados (Garantía de Cero Colisión)
* `apps/api/src/infrastructure/config/env.ts`
* `apps/api/src/infrastructure/messaging/smsAdapter.ts`
* `apps/api/src/application/campo/campo-service.ts`
* `apps/api/src/application/alerts/alerts-service.ts`
* `apps/api/src/interfaces/routes/campo.ts`
* `apps/api/src/interfaces/routes/alerts.ts`
* `apps/api/src/app.ts`
* `apps/api/tests/campo-alerts.test.ts`
* `apps/api/tests/campo-alerts.e2e.ts`

Confirmación: No se modificaron archivos de `apps/web/`, `scripts/`, `data/` ni `challenge/`.

---

## 3. Verificación y Pruebas Ejecutadas
```powershell
pnpm --filter @pulsobq/api typecheck
pnpm --filter @pulsobq/api test
pnpm --filter @pulsobq/api build
pnpm --filter @pulsobq/api exec tsx --test tests/campo-alerts.e2e.ts
```
* **Resultado observado:**
  * `typecheck`: código de salida `0`.
  * `test`: `19/19` pruebas unitarias/rutas aprobadas (incluye RBAC, Twilio REST mockeado/simulado y cruce de lluvia vs umbral).
  * `build`: código de salida `0`.
  * `campo-alerts.e2e.ts` contra `pulsobq-postgres`: `1/1` aprobada (`30` obras `2026` sin visita primero, `POST /api/campo/visitas` recalculando los `910` inmuebles, `403` RBAC para `funcionario_campo` en `/alerts`, cruce `2.880` lecturas vs umbral, `992/1.220` `acepta_notificaciones=true` y registro en `notificaciones_log`).
