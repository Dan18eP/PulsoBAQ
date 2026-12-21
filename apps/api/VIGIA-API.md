# API de vigías v1

JSON con camelCase. Las rutas de usuario usan la cookie de Better Auth. Los errores incluyen `error`. Las listas devuelven `{ items }`.

- POST /api/vigia/solicitudes — { email, participation } con participation ciudadano, conductor o comercio_cctv. Devuelve 202.
- GET /api/gestion/vigias/solicitudes — bandeja de solicitudes. PATCH /api/gestion/vigias/solicitudes/:id — { decision: "approved" | "rejected" }. La aprobación devuelve { token, expiresAt }; compartir el enlace /vigia/alta#token=TOKEN. Repetir aprobación pendiente de canje regenera el token.
- POST /api/vigia/alta — { token, name, password }. Devuelve 201. El usuario entra mediante el login común.
- GET /api/vigia/dashboard — { devices, reports, activeCameras, streak, contributionDays, lastAlert, rewards }. GET /api/vigia/dispositivos y GET /api/vigia/reportes devuelven { items }.
- POST /api/vigia/dispositivos — { name, zoneId }. Devuelve { device, code, expiresAt }. POST /api/vigia/dispositivos/vincular — { code, publicKey }, clave pública Ed25519 SPKI DER base64url. Devuelve { deviceId }.
- PATCH /api/vigia/dispositivos/:id — { status: "active" | "paused" | "revoked" }. POST /api/vigia/dispositivos/:id/codigo rota la clave mediante un nuevo código. Revocar es definitivo.
- POST /api/vigia/reportes — { eventId, version: 1, threatType, zoneId, latitude?, longitude?, description? }. UUID para eventId. threatType admite inundacion, deslizamiento o incendio.
- POST /api/vigia/edge/heartbeat — {}. POST /api/vigia/edge/eventos — { eventId, version: 1, threatType, occurredAt, latitude?, longitude?, confidence, modelVersion, sensorHash, exposureCount? }. occurredAt ISO UTC, confidence entre 0 y 1, sensorHash SHA-256 hexadecimal, exposureCount { pedestrians, vehicles }. La zona y entorno los asigna el servidor. Las respuestas de eventos contienen { report }; reenvíos equivalentes devuelven el mismo resultado.
- Edge envía X-Device-Id, X-Device-Timestamp (epoch ms decimal, ventana de 5 min), X-Device-Signature (base64url). Mensaje firmado: UTF-8 de `POST\\n<ruta absoluta sin host>\\n<device id>\\n<timestamp>\\n` seguido por los bytes exactos del cuerpo. Los eventos en cola se vuelven a firmar al reenviar; conservan el ID y hora de captura.
- GET /api/gestion/vigias/reportes — cola global. PATCH /api/gestion/vigias/reportes/:id — { status: "confirmed" | "dismissed" }. Actor y fecha se guardan en el reporte.
- VIGIA_ENVIRONMENT=demo separa los datos operativos de la demo; production es el valor predeterminado. Configurar antes de arrancar el API.


## Cola demo WDK

En el worktree de demo, inicia el consumidor con
`pnpm --filter @pulsobq/api exec tsx src/application/vigia/wdk-outbox.ts --watch`.
Requiere `VIGIA_ENVIRONMENT=demo`, `PULSO_WDK_VIGIA_DEMO=1` y
`VIGIA_DEMO_WALLETS` como objeto JSON que asocia UUIDs de equipos provisionados a
direcciones Sepolia distintas bajo control del operador. El receptor registra
los eventos firmados y la cola en una misma escritura. El consumidor reintenta
durante la ventana de cinco minutos del ledger. Usa el worker de WDK para
liquidar y el panel para consultar los comprobantes confirmados.
