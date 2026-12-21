# FRONTEND-WEB-GESTION-QVAC-BRIEF-15: Panel Explicativo IA con QVAC en `/gestion` (Resumen Ejecutivo de Zona y Plan)

* **Área:** `frontend`
* **Tarea Notion (`Tareas del Sprint (48h)`) / GitHub Issue:** `[HU-15] Panel Explicativo IA con QVAC en /gestion (Resumen Ejecutivo de Zona y Plan)` ([Issue #15](https://github.com/Dan18eP/PulsoBAQ/issues/15))
* **Responsable:** `Daniel Martinez (@ddamago0)`
* **Rama Git:** `feat/web-gestion-qvac-brief`
* **Fecha:** `2026-12-09`

---

## 1. Alcance y Criterios de Aceptación
* [x] Componente `apps/web/src/features/gestion/components/QvacZoneBriefCard.tsx` integrado en `/gestion` (`GestionPage.tsx`), sincronizado bidireccionalmente con la selección de zona de `ZonePlanView` y con selector rápido entre **Top 3 Zonas Críticas (`#1 ZD-01`, `#2 ZI-01`, `#3 ZI-02`)** o cualquiera de las 14 zonas (`#1..#14`).
* [x] Consulta `POST /api/gestion/assistant` (`credentials: "include"`) enviando los datos calculados de la zona seleccionada (`id_zona`, `scope`, `prompt`, `zone_context`) para redacción mediante **QVAC Fabric** (`Qwen3.8-27B-Q4_K_M` con `tool_calls`, cero APIs cloud cerradas).
* [x] Fallback determinista limpio y sin alucinaciones cuando `/api/gestion/assistant` o el token QVAC aún no están activos, redactando el resumen ejecutivo exacto con las cifras verificadas de `planApi.ts` / `validation_summary.json` (medida recomendada, `menores_5`, `adultos_mayores`, `personas_discapacidad`, reducción de críticos, obras 2026 sin visita, hogares con `acepta_notificaciones = True` y comparativa COP).
* [x] Botón **"Copiar resumen"** al portapapeles (con fallback DOM) para actas operativas o canales institucionales y botón **"Regenerar"**.

---

## 2. Archivos Creados o Modificados (Garantía de Cero Colisión)
* `apps/web/src/features/gestion/components/QvacZoneBriefCard.tsx` — Tarjeta de resumen ejecutivo IA QVAC + fallback determinista y copiado rápido.
* `apps/web/src/features/gestion/GestionPage.tsx` — Montaje limpio de `<QvacZoneBriefCard />` en la columna lateral de la pestaña *Plan 14 Zonas, Simulador y Costeo COP*.
* `documentation/done/frontend/frontend-web-gestion-qvac-brief-15.md` — Registro formal de entrega verificada.
* `documentation/changelog/09-12-2026-changelog.md` — Entrada en bitácora diaria.

Confirmación: No se modificaron archivos fuera de `apps/web/src/features/gestion/` ni archivos originales de `challenge/`.

---

## 3. Decisiones Técnicas y Contratos
* **Contrato `POST /api/gestion/assistant` (`HU-12`):** Soporta payloads flexibles de respuesta (`reply`, `summary`, `brief`, `content`, `message`, `model`) para acoplarse sin fricción al endpoint de `apps/api/src/interfaces/routes/assistant.ts` cuando aterrice `HU-12`, indicando discretamente en un badge si la síntesis provino de `QVAC Activo` o del `Modo determinista verificado`.

---

## 4. Verificación y Pruebas Ejecutadas
```bash
cd apps/web && npm run typecheck && npm run build
```
* **Resultado observado:**
  * `tsc --noEmit` → `0 errors`.
  * `tsc -b && vite build` → `✓ 30 modules transformed. dist/index.html 0.48 kB | dist/assets/index-DWBpSN1N.css 43.77 kB | dist/assets/index-S9ONL-jT.js 225.35 kB · ✓ built in 1.67s`.
