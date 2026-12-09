---
name: team-concurrency-guard
description: >-
  Protocolo de concurrencia y no-colisión para el equipo de Pulso Barranquilla Previene (PulsoBQ).
  Rige la creación de ramas desde develop según las tareas de Notion y los contratos en docs/,
  el aislamiento estricto por áreas (backend, frontend, other), el mantenimiento de main lista para demo
  open-source y el registro obligatorio en documentation/done/[area]/[area]-[epica]-[tarea]-[numero].md.
---

# Team Concurrency Guard — Pulso Barranquilla Previene (`PulsoBQ`)

Este protocolo evita colisiones (*merge conflicts*) entre los desarrolladores y agentes que trabajan en paralelo sobre **`PulsoBAQ`** (Tether Caribe Hack 2026 — Reto *"Territorio Previene"*), manteniendo la rama `main` siempre ejecutable y lista para que los jurados la evalúen como repositorio **código abierto**.

---

## 1. Fuente de Verdad: Sprint Board + Contratos

1. **Cero trabajo huérfano:** Todo cambio de código debe responder a una tarea registrada en **Notion (`Tareas del Sprint (48h)`)** y cumplir los contratos definidos en [datos-contratos-y-flujo-demo.md](../../../docs/datos-contratos-y-flujo-demo.md).
2. **Ramas oficiales recomendadas por módulo:**
   * **GIS / ETL (`other`):** `feat/gis-clean-sample`
   * **Backend (`backend`):** `feat/api-risk-plan-costeo`, `feat/api-wdk-ledger`
   * **Frontend (`frontend`):** `feat/web-map-alcaldia`, `feat/web-consulta-ley1581`, `feat/vigia-field-pwa`
   * **Visión / Edge (`other`):** `feat/vision-worker-edge`
   * **Docs / Integración (`other`):** `docs/integracion-y-pitch`
3. **Cambios en contratos compartidos:** Si una tarea requiere modificar interfaces compartidas (`ZonePreventionPlan`, `MitigationSimulationResult`, propiedades GeoJSON o `PrioritizedInmuebleExport`), se actualiza primero [datos-contratos-y-flujo-demo.md](../../../docs/datos-contratos-y-flujo-demo.md) en `develop` antes de que otras ramas dependan de ella.

---

## 2. Protocolo de Aislamiento y No-Colisión

### Paso 1: Sincronizar desde `develop`
```powershell
git checkout develop
git pull origin develop
```

### Paso 2: Crear la rama de la tarea
```powershell
git checkout -b feat/<area>-<tarea>
# Ejemplo: git checkout -b feat/gis-clean-sample
```

### Paso 3: Propiedad estricta por área (*Single-Area Ownership*)
* **`backend` (`apps/api/`):** Solo crea o modifica archivos dentro de `apps/api/`. Nunca edita componentes React (`apps/web/`), scripts ETL (`scripts/`) ni `apps/vision/`.
* **`frontend` (`apps/web/`):** Solo crea o modifica archivos dentro de `apps/web/` (`/alcaldia`, `/consulta`, `/vigia`). Nunca edita endpoints de `apps/api/` ni lógica Python en `scripts/` o `apps/vision/`.
* **`other` — GIS / ETL (`scripts/` y `data/`):** Solo crea o modifica `scripts/` (`clean_sample.py`) y genera artefactos limpios en `data/`. **Nunca modifica ni borra los archivos originales dentro de `challenge/`.**
* **`other` — Visión / Edge (`apps/vision/`):** Solo modifica `apps/vision/` (`vision_worker.py`).
* **`other` — Documentación / Infra (`docs/`, `documentation/`, raíz):** Documentación técnica, `README.md` open-source, configuración de monorepo y archivos de cierre.

---

## 3. Estándar de Completitud: `documentation/done/`

Al terminar y verificar una tarea o módulo, se **debe** crear su registro de completitud usando [done-template.md](./resources/done-template.md):

```text
documentation/done/
├── backend/
│   └── backend-risk-engine-01.md
├── frontend/
│   └── frontend-alcaldia-map-01.md
└── other/
    ├── gis-sample-etl-01.md
    └── vision-edge-worker-01.md
```

### Formato obligatorio del nombre de archivo
`documentation/done/[area]/[area]-[nombre_epica]-[nombre_hu]-[numero].md`
* `[area]`: `backend`, `frontend` u `other`.
* `[nombre_epica]`: nombre corto del módulo/épica (ej. `gis`, `risk`, `alcaldia`, `consulta`, `vigia`, `wdk`, `vision`).
* `[nombre_hu]`: identificador corto de la tarea (ej. `etl`, `plan`, `map`, `ley1581`, `rain`, `ledger`).
* `[numero]`: consecutivo de dos dígitos (`01`, `02`, ...).

---

## 4. Ciclo de Cierre: Verificación, Changelog y Merge

1. **Verificación obligatoria antes de integrar:** Ejecutar pruebas, build o validación del área y pegar el comando y salida real en el documento de `documentation/done/`.
2. **Commit convencional:**
   `git commit -m "feat(<scope>): <descripción concisa>"`
3. **Bitácora diaria:**
   Registrar la entrega en `documentation/changelog/[DD]-[MM]-[YYYY]-changelog.md` con formato:
   `[Día]-[DD/MM/YYYY]-[HH:MM] - [Autor] : [Descripción del cambio]`
4. **Integración a `develop` y promoción a `main`:**
   * Subir la rama: `git push -u origin <rama>`
   * Integrar primero en `develop` verificando que el proyecto siga compilando y corriendo.
   * Promover de `develop` a `main` solo cuando el flujo quede verificado y funcional para demo y jurados.
