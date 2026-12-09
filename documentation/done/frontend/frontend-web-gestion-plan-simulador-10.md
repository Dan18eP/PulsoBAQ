# FRONTEND-WEB-GESTION-PLAN-SIMULADOR-10: Centro de Gestión (`/gestion`): Plan 14 Zonas, Simulador Antes/Después, Costeo COP y Alertas SMS

* **Área:** `frontend`
* **Tarea Notion (`Tareas del Sprint (48h)`) / GitHub Issue:** `[HU-10] Centro de Gestión (/gestion): Plan 14 Zonas, Simulador Antes/Después, Costeo COP y Alertas SMS` ([Issue #10](https://github.com/Dan18eP/PulsoBAQ/issues/10))
* **Responsable:** `Daniel Martinez (@ddamago0)`
* **Rama Git:** `feat/web-gestion-plan-simulador`
* **Fecha:** `2026-12-09`

---

## 1. Alcance y Criterios de Aceptación
* [x] Barra transversal de KPIs obligatorios (`components/VulnerableKpisBar.tsx`): inmuebles y personas por nivel de riesgo (`21 CRITICO`, `51 ALTO`, `364 MODERADO`, `474 BAJO`, `910` total, `1.220` hogares, `4.560` personas) + conteo crítico de `menores_5` (`42`), `adultos_mayores` (`20`) y `personas_discapacidad` (`4`), con actualización dinámica bajo simulación.
* [x] Vista de Plan de Prevención para las 14 zonas (`#1..#14` en `components/ZonePlanView.tsx`) con medida principal (`MITIGAR`, `REUBICAR`, `VIGILAR`, `COMUNICAR`), medidas complementarias, justificación explicable (`porque_explicable`), obras `2026` sin visita, hogares notificables Ley 1581 y comparativa COP **Mitigar vs. Reubicar**.
* [x] Simulador interactivo Antes vs. Después (`components/RiskSimulatorPanel.tsx`): soporta `baseline`, `fase_48h`, `fase_estructural` (`REUBICAR` aplica `factorE = 0.00`), `plan_completo` y `zonas_seleccionadas`, actualizando en vivo el Mapa 2.5D, la lista priorizada, los KPIs vulnerables y la meta de reducción (`cuántos críticos bajan de nivel`).
* [x] Tarjeta de comparativa financiera COP (`components/CostComparisonCard.tsx`) basada en los 8 rubros reales de `costos_referencia.csv` (consolidado 14 zonas o desglose por zona enfocada).
* [x] Consola de alertas tempranas de lluvia y mensajería Habeas Data (`components/RainAlertsConsole.tsx`): muestra las superaciones reales de `lluvia_horaria_sep2026.csv` frente a `umbral_lluvia_mm_h` y despacha campañas SMS/Telegram filtrando estrictamente `acepta_notificaciones === true` (`992 / 1.220` hogares) con bitácora auditable.

---

## 2. Archivos Creados o Modificados (Garantía de Cero Colisión)
* `apps/web/src/features/gestion/components/VulnerableKpisBar.tsx` — Barra de KPIs territoriales y poblaciones vulnerables en crítico.
* `apps/web/src/features/gestion/components/ZonePlanView.tsx` — Ranking `#1..#14` de zonas con medida, porqué explicable y costeo COP.
* `apps/web/src/features/gestion/components/RiskSimulatorPanel.tsx` — Simulador interactivo Antes vs. Después por fase o zonas seleccionadas.
* `apps/web/src/features/gestion/components/CostComparisonCard.tsx` — Comparativa visual COP Mitigar vs. Reubicar vs. Plan Recomendado + catálogo unitario.
* `apps/web/src/features/gestion/components/RainAlertsConsole.tsx` — Alertas de umbral de lluvia y campaña SMS/Telegram con bitácora Ley 1581.
* `apps/web/src/features/gestion/planTypes.ts` — Contratos TypeScript alineados con `docs/datos-contratos-y-flujo-demo.md` (§5.3).
* `apps/web/src/features/gestion/planApi.ts` — Cliente HTTP hacia `/api/gestion/zones/plan`, `/api/gestion/plan/simulate`, `/api/gestion/alerts/rain`, `/api/gestion/alerts/dispatch` y motor local calibrado con `data/clean/validation_summary.json`.
* `apps/web/src/features/gestion/GestionPage.tsx` — Integración limpia por pestañas mobile-first (`Mapa y Lista`, `Plan 14 Zonas y Costeo`, `Alertas Lluvia y SMS`).
* `documentation/done/frontend/frontend-web-gestion-plan-simulador-10.md` — Registro formal de entrega verificada.
* `documentation/changelog/09-12-2026-changelog.md` — Entrada en bitácora diaria.

Confirmación: No se modificaron archivos fuera de `apps/web/src/features/gestion/` ni archivos originales de `challenge/`.

---

## 3. Decisiones Técnicas y Contratos
* **Fidelidad 100 % al motor validado (`HU-03` + `HU-05`):** Todos los conteos basales, el orden `#1..#14` (`ZD-01` a `ZF-02`), las superaciones de lluvia (`EST-01..04`) y los conteos de `acepta_notificaciones = True` por zona coinciden exactamente con `data/clean/validation_summary.json`, `lluvia_horaria_sep2026.json`, `costos_referencia.json` y `hogares.json`.
* **Conexión lista para `HU-06` y `HU-07`:** `planApi.ts` invoca primero los endpoints REST oficiales con `credentials: "include"` y cae de forma transparente al cálculo determinista verificado si el servidor aún no los expone.

---

## 4. Verificación y Pruebas Ejecutadas
```bash
cd apps/web && npm run typecheck && npm run build
```
* **Resultado observado:**
  * `tsc --noEmit` → `0 errors`.
  * `tsc -b && vite build` → `✓ 30 modules transformed. dist/index.html 0.48 kB | dist/assets/index-uOo0ZvAE.css 42.46 kB | dist/assets/index-DnJP51q5.js 225.35 kB · ✓ built in 2.10s`.
