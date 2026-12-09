# OTHER-DOCS-INTEGRACION-INSTITUCIONAL-17: Documento de Integración Institucional (Entregable Oficial #4 · ≤ 3 págs.)

* **Área:** `other`
* **Tarea Notion (`Tareas del Sprint (48h)`) / GitHub Issue:** `Part of [HU-17] Documento de Integración (máx. 3 págs.), QA End-to-End, README Open-Source y Pitch 5 min` ([Issue #17](https://github.com/Dan18eP/PulsoBAQ/issues/17))
* **Responsable:** `Daniel Martinez (@ddamago0)`
* **Rama Git:** `feat/docs-integracion-institucional`
* **Fecha:** `2026-12-09`

---

## 1. Alcance y Criterios de Aceptación
* [x] Especificación técnica y operativa en `docs/documento-integracion-institucional.md` dimensionada a `<= 3 páginas` PDF (`1,198` palabras · ~2.5 páginas A4/Carta).
* [x] Conexión detallada con sistemas institucionales: Catastro Multipropósito / GIS Distrital (`MiCiudad MapServer/310` y `MapServer/1`, `codigo_predial`, `avaluo_catastral_cop`), SISBÉN IV (`hogares`: `grupo_sisben`, grupos vulnerables), POT/UNGRD (`qui6-qeux`, `2343-nuqp`, `rgre-6ak4`) y Emergencias/Bomberos (`9hmq-wa9y`, pluviometría).
* [x] Estándares abiertos e interoperabilidad real con el código implementado: GeoJSON `RFC 7946` (`EPSG:4326`), esquema PostgreSQL 16 + Drizzle ORM (`10` tablas de dominio + RBAC), fórmula multiplicativa Ley 1523 y contratos REST/CSV.
* [x] Flujo de actualización en 3 ciclos: batch auditado (`scripts/clean_sample.py`), terreno `/campo` + hidrología horaria (`Open-Meteo` + remanso Río Magdalena) y percepción en borde en memoria RAM (`apps/vision/` FastAPI `:8090` + `YOLOv8n`, cero video en nube) + roadmap satélite/drones.
* [x] Cumplimiento estricto Ley 1581 de 2012 (Habeas Data): RBAC real `better-auth` (`/` y `/consulta` solo agregados sin PII vs. `/gestion` y `/campo`), filtro obligatorio `acepta_notificaciones === true`, SMS, Bot Telegram sobre **QVAC Fabric** (cero APIs cloud cerradas), Ficha Familiar Imprimible y viabilidad financiera open-source (`MIT`).

---

## 2. Archivos Creados o Modificados (Garantía de Cero Colisión)
* `docs/documento-integracion-institucional.md` — Documento oficial Entregable #4 alineado con `HU-01`, `HU-02`, `HU-05` y `HU-19`.
* `documentation/done/other/other-docs-integracion-institucional-17.md` — Registro formal de entrega verificada.
* `documentation/changelog/09-12-2026-changelog.md` — Entrada en bitácora diaria.

Confirmación: No se modificaron archivos fuera del área asignada ni archivos originales de `challenge/`.

---

## 3. Decisiones Técnicas y Contratos
* Alineado 1:1 con `apps/api/src/infrastructure/db/schema.ts`, `apps/api/src/domain/risk/ley1523-engine.ts`, `scripts/clean_sample.py`, `apps/vision/vision_worker.py` y `docs/datos-contratos-y-flujo-demo.md`.

---

## 4. Verificación y Pruebas Ejecutadas
```bash
wc -l -w -c docs/documento-integracion-institucional.md
```
* **Resultado observado:** `70 líneas · 1,198 palabras · 10,008 bytes` (~2.5 páginas exportadas a PDF, cumpliendo el máximo de 3 páginas del jurado).
