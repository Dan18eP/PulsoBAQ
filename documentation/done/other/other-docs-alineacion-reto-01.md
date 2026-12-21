# OTHER-DOCS-ALINEACION-RETO-01: Alineación quirúrgica de Notion y `docs/` al reto oficial "Territorio Previene"

* **Área:** `other`
* **Tarea Notion (`Tareas del Sprint (48h)`):** `Pitch de 5 min + Documento de Integración (máx. 3 págs.) + Exportable CSV` / Alineación transversal de especificaciones
* **Responsable:** Antigravity / Daniel Echeverría
* **Rama Git:** `feat/docs-alineacion-reto`
* **Fecha:** `2026-12-09`

---

## 1. Alcance y Criterios de Aceptación
* [x] Alinear `docs/` a la fórmula multiplicativa Ley 1523 de 2012 y explicar factores por inmueble.
* [x] Actualizar `MEASURE_RESIDUAL_FACTORS` para que `REUBICAR` lleve `Exposición` (`factorE`) a `0`.
* [x] Añadir la lista priorizada de inmuebles con filtros y precisar conteos reales del ZIP (`480` inundación, `340` deslizamiento, `90` incendio = `910` limpios; `41` obras `2026`, `30` sin visita).
* [x] Mover MiCiudad / Open-Meteo / Río Magdalena / `YOLOv8n` / Tether WDK fuera del núcleo obligatorio (hacia Documento de Integración o Bonus).
* [x] Sincronizar Notion (Home, Agenda de Kickoff, Docs `01`–`08` y prioridades `P0`/`P1`/`P2` en `Tareas del Sprint (48h)`).

---

## 2. Archivos Creados o Modificados (Garantía de Cero Colisión)
* [datos-contratos-y-flujo-demo.md](../../../docs/datos-contratos-y-flujo-demo.md) — Fórmula multiplicativa Ley 1523, `factores_explicativos`, `factorE = 0` en `REUBICAR`, conteos limpios exactos y reclasificación de Sección 7 como opcional/roadmap.
* [arquitectura-tether-caribe-hack-2026.md](../../../docs/arquitectura-tether-caribe-hack-2026.md) — Rebalanceo de tabla técnica, sección dedicada al modelo multiplicativo, lista priorizada con filtros, guion de pitch actualizado y etiquetado explícito de secciones 3, 4 y 6 como Bonus.
* [documento-integracion-institucional.md](../../../docs/documento-integracion-institucional.md) — Consolidación de escalamiento MiCiudad, Open-Meteo aguas arriba / Río Magdalena, `/vigia` y crecimiento a satélite/drones dentro del límite de 3 páginas.

Confirmación: No se modificaron archivos fuera de `docs/` y `documentation/`, ni archivos originales de `challenge/`.

---

## 3. Decisiones Técnicas y Contratos
* **Fórmula Multiplicativa Ley 1523:** `puntajeFinal = min(100, max(0, round(score_amenaza * (0.55 * vuln_fisica + 0.45 * vuln_social) * exposicion_factor * 100)))`.
* **Factores residuales:** `REUBICAR` fija `factorE = 0.00` (exposición a cero); `MITIGAR` actúa sobre `factorA` (`0.55`) y `factorVF` (`0.65`); `VIGILAR` y `COMUNICAR` actúan sobre `factorVS` y `factorE`.

---

## 4. Verificación y Pruebas Ejecutadas
```powershell
git diff --stat
```
* **Resultado observado:** Cambios verificados únicamente en `docs/` y `documentation/` sobre la rama `feat/docs-alineacion-reto`; páginas y base de datos `Tareas del Sprint (48h)` actualizadas en Notion sin advertencias.
