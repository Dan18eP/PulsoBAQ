# Contratos aditivos de mejoras operativas

Implementación de la planificación autorizada el 10/12/2026. Los contratos del sample y su ranking no cambian.

- `GET /api/public/open-data/analysis`: catálogo de fuentes externas verificadas. Incluye dataset_id, URL,
  fecha, integridad SHA-256, registros y estado de vigencia. Nunca hogares ni filas de inmuebles.
  `prediction.status=unavailable` mientras no haya series, objetivo y evaluación temporal suficientes.
  La explicación descriptiva no se presenta como inferencia QVAC ni pronóstico de incidentes.
- `GET /api/campo/inmuebles/:id/visitas` y `GET /api/gestion/inmuebles/:id/visitas`:
  historial privado paginado (id de visita, fecha, estado observado/anterior, nota y autor institucional).
  Sólo funcionario_campo y gestor_riesgo, respectivamente. Registros antiguos pueden carecer de estado anterior.
- `POST /api/gestion/vigias/reportes/:id/alerta-publica`: gestor publica un reporte confirmado, con
  `area` circular explícita (`latitude`, `longitude`, `radius_m`), mensaje público sin datos de hogares
  y `expires_at`. Intervalo técnico de radio 25..10000 m, no recomendación de seguridad.
  El TTL máximo técnico es 24h; el gestor elige vigencia. Primera publicación inmutable e idempotente.
- `PATCH /api/gestion/vigias/reportes/:id/alerta-publica`: resuelve una publicación activa.
- `GET /api/public/incidents`: feed únicamente de publicaciones confirmadas, vigentes, no resueltas
  del entorno vigente. Proyección mínima sin ubicación original del reporte, propietarios, notas, sensores o claves.
  `source=vigias-demo` para demo; `source=vigias-operacion` en operación. El área publicada es pública por decisión
  expresa del gestor. Nunca se deduce silenciosamente del punto privado de un reportante.

Suscripción in-app: filtros de zona manual o punto efímero con autorización del navegador. No se transmite ni
persiste GPS del receptor. Su precisión se considera para no afirmar proximidad cuando el punto es ambiguo.
Avisos sólo con la aplicación abierta, sin envío automático SMS/Telegram ni push. La selección de zona y el
GPS se mantienen sólo en memoria; revocación elimina filtros y avisos. No se prometen nuevos pagos.
