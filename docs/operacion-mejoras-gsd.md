# Entrega de mejoras operativas

Implementación local del plan solicitado el 10/12/2026, sobre `origin/develop` `02f547c`, en `codex/operational-plan-phases`.

## Qué cambia

- Portal, guía, zonas y ficha accesibles sin iniciar sesión. Las pantallas institucionales se cargan después del control de rol; el mapa público no usa predios de ejemplo.
- Catálogo de seis fuentes abiertas con SHA-256, conteos, procedencia, fecha de descarga, licencia disponible y advertencia de antigüedad. Namespace `open:*` separado de `sample-oficial`.
- Historial privado de visitas en Campo y detalle de Gestión: fecha Bogotá, autor, observación y comparación del estado anterior/nuevo. Los registros antiguos conservan anterior desconocido.
- Reenvíos de visitas con clave estable; conflicto si se reutiliza para otra observación/actor. El recálculo completo se serializa para evitar carreras entre visitas.
- Panel descriptivo externo. No hay modelo temporal validado: la UI explica que la predicción no está disponible, como permite el plan. No publica probabilidades inventadas ni consume inferencia.
- Se conserva el circuito manual y Edge firmado de vigías. Gestión confirma/descarta y mantiene la asignación de verificación a Campo.
- Publicación ciudadana independiente para un reporte confirmado: área explícita, radio técnico permitido 25..10000 m, vigencia elegida de hasta 24 horas, resolución auditada y feed mínimo. Esos límites son de validación técnica, no radios de evacuación ni aval de una autoridad.
- Suscripción temporal en la app abierta: zona manual o GPS autorizado en memoria por 5 minutos. La precisión se considera; ubicación ambigua o vencida no se presenta como cercanía confirmada. Retirar autorización elimina filtros y cancela futuras consultas. Actualización cada 30 segundos; no equivale a push en segundo plano.
- Gestión deja de inventar una línea base de 910 para datos vacíos; la simulación local opera por predio y conserva medidas mixtas. Errores de autorización se propagan. Los resúmenes mantienen la supresión por privacidad.

## Probar las pantallas

1. Abrir `/guia`, `/zonas`, `/consulta` o `/ficha` sin sesión. Al final aparecen fuentes abiertas y avisos por proximidad.
2. Iniciar sesión como `funcionario_campo`, abrir `/campo`, registrar una visita y consultar el historial. También se puede buscar un inmueble por su código.
3. Como `gestor_riesgo`, abrir el detalle del inmueble en `/gestion`: el historial está antes de la descarga de CSV.
4. Como `colaborador_vigia`, reportar un incidente en `/vigia`, usando zona manual si no se autoriza GPS.
5. Como gestor, confirmar el reporte. En su operación aparece «Publicación y área de afectación», incluso si no está disponible la consulta de pronóstico existente. Escribir el área pública y su caducidad; nunca copiar silenciosamente la ubicación privada del reportante.
6. En el portal público, activar la consulta de avisos y elegir zona o ubicación actual. Los reportes pendientes/descartados no aparecen. Resolver la publicación o esperar su caducidad la retira del feed. La UI sincroniza la resolución en la siguiente consulta, hasta unos 30 segundos más el tiempo de respuesta.

Demo usa `VIGIA_ENVIRONMENT=demo` y rotula SIMULACIÓN. Las publicaciones operativas y de demo se consultan por separado.

## Migración antes de desplegar

Archivo: `apps/api/migrations/operational-phases.sql`.

Aplicar con el mecanismo de migraciones del despliegue, sobre una copia respaldada y con la conexión del entorno objetivo. No se ejecutó en la base operativa del usuario. Es aditiva e idempotente: agrega `visitas_campo.estado_anterior` y `public_incidents`, sus referencias, auditoría e índice de vigencia. Se probó dos veces consecutivas en PostgreSQL desechable.

El esquema Drizzle refleja las mismas columnas, restricción de vigencia e índice. No sustituir una migración revisada por un `db:push` sin comprobar el destino.

Orden de liberación: respaldo → migración → desplegar API/web del mismo commit → comprobar roles e historial → confirmar/publicar/resolver un incidente de prueba autorizado → verificar el portal sin sesión.

Reversión: volver al código anterior y deshabilitar los paneles nuevos; conservar las tablas/columnas y registros auditables. No se eliminan datos automáticamente.

Docker incluye ahora todo `data/open_data/` para que el catálogo pueda verificar las seis fuentes en runtime. Se corrigió el lockfile que omitía `lucide-react`. No se construyó ni desplegó una imagen nueva como parte de esta entrega.

## Verificación y límites

- API: 48 pruebas aprobadas, 0 fallidas, 1 integración opt-in omitida en el runner unitario.
- Web y cliente Campo: 39 pruebas aprobadas, 0 fallidas.
- API/web: comprobaciones de tipos y compilación aprobadas. Vite conserva la advertencia de tamaño del bundle principal.
- ETL: 8 pruebas aprobadas; evaluador QVAC `--self-test` aprobado, sin `--live`.
- PostgreSQL desechable: historial, reenvío concurrente, rollback, roles, CSV inalterado, seis fuentes, reporte → revisión → publicación → resolución/caducidad aprobados. Circuito Edge existente también aprobado.
- Chrome con APIs simuladas: entrada pública sin datos/módulos privados, fuentes, consentimiento, zona manual, GPS, resolución, revocación e historial privado comprobados. La prueba se detuvo en el radio oculto de Campo; se ajustó el selector a su etiqueta. La repetición fue rechazada, por lo que POST visual final, formulario gestor y QA escritorio siguen pendientes.
- La última mejora de lectura de historial usa una transacción de sólo lectura con instantánea repetible; compila. Su repetición en PostgreSQL también fue rechazada después de los circuitos aprobados anteriores.
- El runner integral inicial detectó fallos de Gestión que luego fueron corregidos y verificados directamente. Se interrumpió durante módulos opcionales; no se declara que el runner completo pasó.

No se enviaron SMS/Telegram, no se consumió inferencia, no se hicieron pagos, no se probó hardware real y no se modificaron `.env`, `challenge/` o los datos oficiales limpios. El canal nuevo es in-app. Los adaptadores y estados existentes de SMS/Telegram permanecen separados; no se atribuye entrega real a una visualización local.

Evidencia detallada: `.planning/VERIFICATION.md`. No equivale a certificación del despliegue actual ni a merge en `develop`.
