# OTHER-DOCS-PRODUCTO-UX-02: Casos de Uso, Rutas Definitivas, RBAC (`better-auth`), Separación del Sample y Mobile-First

* **Área:** `other`
* **Tarea Notion (`Tareas del Sprint (48h)`):** `09 · Producto, Casos de Uso, RBAC (better-auth) y UX Mobile-First` / Alineación UX y Producto
* **Responsable:** Antigravity / Daniel Echeverría
* **Rama Git:** `feat/docs-producto-ux-mobile-first`
* **Fecha:** `2026-12-09`

---

## 1. Alcance y Criterios de Aceptación
* [x] Definir diagramas de casos de uso para los 3 roles oficiales (`/`, `/gestion`, `/campo`).
* [x] Eliminar restricciones y referencias heredadas a `/alcaldia` y `/vigia`.
* [x] Documentar autenticación real con `better-auth` (RBAC), persistencia real de visitas en `/campo` con recálculo en `/gestion` y bitácora auditable de notificaciones (`acepta_notificaciones = True`).
* [x] Documentar separación estricta entre el sample oficial del reto y los datos abiertos reales (`MiCiudad` / `datos.gov.co`).
* [x] Establecer el estándar transversal responsive **Mobile-First** en `docs/` y en Notion (`Doc 09` nuevo + actualización de `Home`, `Kickoff`, `01`, `02`, `03`, `04`, `05`, `06`, `07`, `08` y `Tareas del Sprint`).

---

## 2. Archivos Creados o Modificados (Garantía de Cero Colisión)
* [producto-casos-de-uso-y-ux.md](../../../docs/producto-casos-de-uso-y-ux.md) — Especificación nueva con los 3 diagramas de casos de uso Mermaid, RBAC (`better-auth`), persistencia real, separación de datos abiertos y guía responsive mobile-first.
* [arquitectura-tether-caribe-hack-2026.md](../../../docs/arquitectura-tether-caribe-hack-2026.md) — Actualización a `/`, `/consulta`, `/gestion`, `/campo`, `better-auth`, mobile-first y separación del sample.
* [datos-contratos-y-flujo-demo.md](../../../docs/datos-contratos-y-flujo-demo.md) — Actualización de roles, rutas, persistencia de visitas y separación estricta de fuentes abiertas.
* [documento-integracion-institucional.md](../../../docs/documento-integracion-institucional.md) — Actualización de rutas institucionales y RBAC (`better-auth`).

Confirmación: No se modificaron archivos fuera de `docs/` y `documentation/`, ni archivos originales de `challenge/`.

---

## 3. Verificación y Pruebas Ejecutadas
```powershell
Select-String -Path docs\*.md -Pattern "/alcaldia|/vigia"
```
* **Resultado observado:** Cero ocurrencias heredadas de `/alcaldia` o `/vigia` en `docs/*.md`. Páginas `01`–`09`, Home, Kickoff y tareas en Notion sincronizadas.
