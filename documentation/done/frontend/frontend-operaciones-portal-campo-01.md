# frontend-operaciones-portal-campo-01: Mejoras operativas

- Área: frontend
- Solicitud: implementación del MD en este chat (sin nueva tarea Notion).
- Responsable de implementación: Codex.
- Rama: codex/operational-plan-phases.
- Fecha: 2026-12-10.

## Alcance y estado

Acceso público, carga diferida institucional, procedencia y abstención, historial Campo/Gestión, publicación de reportes y proximidad consentida local. Correcciones de simulación y supresión de agregados para no presentar ceros ficticios.

Archivos: apps/web/src/App.tsx, components/map/Map25D.tsx, features/{campo,consulta,gestion,vigia} y tests/{operational.browser.cjs,gestionSimulationConsistency.test.ts,qvacBrief.test.ts}.

Resultados: 39 pruebas PASS / 0 FAIL; tipos y build aprobados. Chrome comprobó recorrido público, consentimiento y lectura del historial; no completó Campo ni escritorio (selector corregido; repetición rechazada). Formulario gestor pendiente de QA visual.

Código implementado; puerta de liberación pendiente de QA visual final, revisión y despliegue.

## Decisiones y contratos

Alcance completo autorizado por el usuario para implementar docs/planificacion-gsd-mejoras-operativas.md. Trabajo inline sobre develop 02f547c; no se presume una asignación nueva de Notion. Contrato aditivo en docs/contratos-mejoras-operativas.md. La tarea cubre varias áreas por autorización explícita. No se alteraron challenge/ ni los datos oficiales limpios.

## Verificación

Evidencia detallada y límites: [.planning/VERIFICATION.md](../../../.planning/VERIFICATION.md). Comandos exactos, resultados y operación: [guía](../../../docs/operacion-mejoras-gsd.md). Sin inferencia, pagos o envíos reales. No representa un despliegue ni un merge.
