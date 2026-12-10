# Circuito de vigías urbanos

QVAC Edge y Tether WDK son criterios de entrega del circuito. El primer ensayo usa un PC y videos sintéticos reproducibles. La conexión de una cámara USB física se verifica cuando haya equipo disponible.

## Producto y permisos

- La landing pública /vigia/unete invita a ciudadanos, conductores y comercios. Tras dejar el correo muestra «Recibimos tu solicitud. Te estaremos contactando».
- Gestión decide en su bandeja y copia un enlace de alta de un solo uso ligado al correo aprobado. La demo simula el contacto y utiliza el login común de Better Auth.
- El backend asigna colaborador_vigia en PostgreSQL tras el alta. El rol de sesión determina la ruta. La modalidad ciudadana, de conductor o de comercio solo describe la participación.
- /vigia reutiliza la UI institucional. Muestra reportes propios, equipos activos, última alerta publicada para la zona, calendario de aportes y recompensa pendiente o liquidada. Cada fecha de Bogotá cuenta una vez si hay un aporte validado.
- Un colaborador puede reportar sin cámara. Puede gestionar sus equipos y previsualizar sus fuentes locales. Gestión revisa, asigna verificación de campo, decide mitigación y autoriza la alerta. Campo ve las verificaciones asignadas.

## Contrato de eventos

- Todo evento tiene versión, ID estable, origen manual o Edge, amenaza, momento, zona o ubicación y estado de revisión. El manual se atribuye a una sesión y admite descripción breve.
- El equipo obtiene su identidad por vinculación temporal y firma señales con su clave privada local. El servidor vincula la firma al dispositivo, titular y zona registrados. Pausar o revocar deshabilita la recepción.
- Las señales Edge incluyen confianza, versión de modelo, conteos disponibles y hash. Los fotogramas quedan en el nodo. El servidor asigna el entorno. Un reintento de la misma señal conserva su ID y el receptor deduplica.
- La racha se basa en validación operativa y la elegibilidad económica sigue las políticas WDK. El panel presenta estados y comprobantes registrados por el backend.

## Guion y criterios de QA

1. Aprobar una solicitud y completar el alta. Revisar el panel en PC y móvil y verificar que dos cuentas no pueden ver ni operar equipos ajenos.
2. Ejecutar QVAC multimodal sobre clips sintéticos de vía seca y arroyo en formación sin internet. Reconectar y comprobar que la señal llega una sola vez. Rotular la reproducción como Simulación.
3. Registrar desde el móvil el reporte de un conductor detenido. Comparar la señal de cámara y el reporte de su zona con el pronóstico y la regla de mitigación. Verificar vía seca, falta de pronóstico y reporte aislado. Gestión confirma la acción y emite una sola alerta de prueba.
4. Corroborar dos identidades Edge usando clips desde dos perspectivas si solo hay un PC. Confirmar una única transferencia WDK de un activo de prueba en Sepolia y su comprobante en el portal, incluso después de un reintento. Mantener la demo aislada de alertas y fondos de producción.


## Seguimiento

El trabajo se sigue en la [issue #57](https://github.com/Dan18eP/PulsoBAQ/issues/57), que reúne los ocho ítems del circuito. La issue #21 documenta el ledger WDK existente.

## Verificación local

- API: `pnpm test` ejecuta las pruebas unitarias y de rutas. El caso de integración `pnpm --filter @pulsobq/api exec tsx tests/vigia-postgres.integration.ts` requiere una base desechable llamada `vigia_qa` con el esquema aplicado y `VIGIA_ENVIRONMENT=demo`.
- Despacho: `VIGIA_DEMO_TELEGRAM_CHAT_ID` designa exclusivamente el chat autorizado para esta demo. Sin ese ajuste se audita la publicación como simulada. Un resultado incierto necesita revisión del operador antes de cualquier reenvío.
- Los [clips](../apps/vision/demo/README.md), el [worker QVAC](../apps/vision/README.md) y el [ledger WDK](../apps/api/src/infrastructure/wdk/README.md) describen la ejecución. El comprobante Sepolia se registra después de confirmarse en cadena.

Evidencia local: alta y reporte móvil y revisión en escritorio en Chrome, asignación a Campo y revocación en PostgreSQL, y un reporte QVAC firmado entregado una sola vez desde SQLite. WDK se verificó con RPC local. Quedan pendientes el despacho externo de prueba y el recibo Sepolia.
