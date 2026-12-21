# OTHER-PANIC-FAMILIA-PREDICCION-VIGIAS-04: Cuenta Familia (Ficha+PIN), Botones de Pánico con Bomberos, Proyección `datos.gov.co` y Priorización de Vigías

* **Área:** `other`
* **Rama Git:** `feat/panic-familia-prediccion-vigias` (base `develop`)
* **Responsable:** `Equipo PulsoBQ / Antigravity`
* **Fecha:** `2026-12-10`

---

## 1. Alcance y Criterios de Aceptación Completados
* [x] **Cuenta Familia (`ficha + PIN`) + Habeas Data (Ley 1581):** alta/activación/login con cookie HttpOnly firmada y `PIN` cifrado (`scrypt` + `timingSafeEqual`), edición real de composición del hogar (`num_personas`, `menores_5`, `adultos_mayores`, `personas_discapacidad`, `movilidad_reducida`, `requiere_apoyo_medico`, `mascotas`, `notas_rescate` sin PII y preferencias de notificación) persistida en PostgreSQL (`familia_accounts`, `hogares`, `inmuebles`).
* [x] **Botones de Pánico diferenciados (`Incendio`, `Inundación`, `Deslizamiento`) + Triage Bomberos:** confirmación obligatoria en 2 pasos, cálculo de prioridad multi-incidente (`0–100`) con vulnerabilidad del hogar / proximidad espacial + corroboración, estación de bomberos más cercana (`data/open_data/bomberos.geojson`), notificación no bloqueante por WhatsApp FZAP/Telegram, acceso directo `tel:119`/`tel:123` y consola de despacho en `/gestion` (`5. Emergencias y Pánico`).
* [x] **Vista dedicada `/prediccion` (Zonas Comprometidas):** cruce espacial determinístico de capas `datos.gov.co` (`barrios_pot.geojson`, `planes_comunitarios.json`), MiCiudad (`arroyos.geojson`, `amenazas_1/2.geojson`, `bomberos.geojson`), base PostgreSQL y pronóstico horario Open-Meteo (6h) con UI MIV Alcaldía y `0` emojis.
* [x] **Vigías en Zonas Críticas + Contingencia Comercios + Incentivos en 2 Capas:** priorización de solicitudes según exposición crítica y disponibilidad continua (`vigia_applications`), escalado automático de reportes de incendio/borde corroborados de comercios hacia `emergency_incidents`, y desglose de compensación base por disponibilidad (`uptime/racha`) + bono por corroboración en `/vigia`.

---

## 2. Verificación Registrada
* `pnpm db:push` → esquema aplicado en PostgreSQL local (`familia_accounts`, `emergency_incidents`, columnas en `vigia_applications`).
* `pnpm --filter @pulsobq/api test` → exit `0` (todas las suites backend nuevas y existentes en verde: `familia-panic.test.ts` `8/8`, `compromised-zones-vigia.test.ts` `6/6`, `operational-phases.test.ts` `4/4`, `vigia-early-warning.test.ts` `3/3`, `fzap-whatsapp.test.ts` y núcleo).
* `npx tsx --test apps/web/tests/*.test.ts` → `53/53` pass (`familiaPanicPrediccion.test.ts` `5/5`, incluido test automatizado de `0` emojis).
* `npx tsx --test apps/web/src/features/campo/tests/campo.test.cjs` + `@pulsobq/web` `typecheck` + `vite build` → en verde.
* Nota `@pulsobq/api typecheck`: `0` errores fuera del módulo opcional `src/infrastructure/wdk/` sin `node_modules` locales.
