# Planificación GSD Core: visitas, datos, predicción, reportes y alertas

**Proyecto:** Pulso Barranquilla Previene.  
**Fecha:** 10 de diciembre de 2026, America/Bogota.  
**Estado:** planificación; no autoriza ejecutar cambios de aplicación, migraciones, pagos o notificaciones.  
**Base revisada:** referencia remota `origin/develop`, commit `02f547c`, consultada el 10/12/2026. La rama local estaba atrasada; la revisión usó archivos remotos con `git show` sin sobrescribir el trabajo local.

## 1. Objetivo y origen

Convertir lo reportado por Daniel en seis cambios independientes, con revisión del estado actual antes de implementar. Cada cambio tendrá su propia fase GSD y se dividirá en planes por área cuando intervengan backend, frontend o datos.

Solicitudes recibidas en las capturas:

1. Registrar visitas y ampliar la información del estado de la vivienda en la última visita.
2. Separar los datos sintéticos del reto de los datos abiertos usados para análisis o predicciones.
3. Incorporar en frontend la consulta de análisis/predicciones sobre datos abiertos.
4. Alertar a usuarios que, con autorización, estén cerca de incidentes relevantes.
5. Permitir reportar incidentes y aprovechar colaboradores con cámaras o dispositivos.
6. Separar correctamente lo que ve el público de la información operativa de inmuebles.

Daniel también reporta que probó la wallet WDK y funcionó. Esto se conserva como **evidencia comunicada por el equipo**, no como verificación independiente de una transferencia, su red o su integración en este documento. No se planifica reconstruir la wallet.

## 2. Revisar primero: qué existe y qué falta demostrar

Las capturas son insumos de necesidades, no prueba de que cada función esté ausente.

- **Visitas:** existen `/campo`, `campoApi.ts` y el servicio de visitas. En la versión remota revisada ya aparecen idempotencia, transacción y fecha de Bogotá. Hay que ampliar ficha/historial sólo donde falte y verificar su conexión con el frontend.
- **Datos abiertos:** ya existe `data/open_data/`, con manifiesto y metadatos. Hay que comprobar separación en consultas, almacenamiento, indicadores, mapas y contexto del modelo; una carpeta distinta no basta.
- **Público:** `Map25D.tsx` ya evita cargar predios en modo `consulta`. Es necesario verificar todas las rutas y respuestas públicas; no se debe afirmar que el mapa público sigue exponiendo viviendas sin reproducirlo.
- **Vigías:** ya existen vistas, alta de colaboradores, reportes manuales, eventos Edge firmados y operaciones de revisión. Se deben completar o conectar estas piezas, no crear otro circuito paralelo.
- **Alertas de vigías:** hay operaciones de publicación de demo y consulta por zona. Esto no demuestra que exista una suscripción geográfica ciudadana completa.
- **Predicción:** en el inventario preliminar no se identificó una funcionalidad completa y validada de predicción sobre datos abiertos. Es una brecha por confirmar, no una conclusión de auditoría exhaustiva.
- **WDK:** preservar el ledger y el flujo existente. Solicitar al responsable la evidencia de la prueba cuando corresponda verificarla, sin pedir semillas ni claves.

Esta revisión fue de código y alcance. **No es una nueva validación E2E del despliegue ni de PostgreSQL, GPS, QVAC, SMS o pagos.**

### Referencias del proyecto

- [Repositorio](https://github.com/Dan18eP/PulsoBAQ).
- [Develop](https://github.com/Dan18eP/PulsoBAQ/tree/develop).
- [HU-04: datos abiertos](https://github.com/Dan18eP/PulsoBAQ/issues/4).
- [HU-07: visitas y notificaciones](https://github.com/Dan18eP/PulsoBAQ/issues/7).
- [HU-08: portal y roles](https://github.com/Dan18eP/PulsoBAQ/issues/8).
- [HU-11: campo y ficha](https://github.com/Dan18eP/PulsoBAQ/issues/11).
- [HU-13: conocimiento y evaluación](https://github.com/Dan18eP/PulsoBAQ/issues/13).
- [HU-14: asistente ciudadano](https://github.com/Dan18eP/PulsoBAQ/issues/14).
- [HU-15: explicación IA](https://github.com/Dan18eP/PulsoBAQ/issues/15).
- [HU-17: QA y entrega](https://github.com/Dan18eP/PulsoBAQ/issues/17).
- [Circuito de vigías](https://github.com/Dan18eP/PulsoBAQ/issues/57).
- [PR #76: mapa, convivencia de vistas y notificaciones](https://github.com/Dan18eP/PulsoBAQ/pull/76): estaba abierto al consultar. Revisar antes de tocar esos archivos.
- [PR #73: promoción develop → main](https://github.com/Dan18eP/PulsoBAQ/pull/73): estaba abierto al consultar. No confundir código en develop con versión desplegada.
- [Contratos del proyecto](./datos-contratos-y-flujo-demo.md).
- [Responsabilidades y HU](./historias-de-usuario.md).

El estado de ramas y PR puede cambiar: actualizar este inventario antes de iniciar cada fase.

## 3. Uso de GSD Core

Se instaló **`@opengsd/gsd-core` 1.24.0** con el instalador oficial para Codex, a nivel de usuario. La CLI `gsd-tools.cjs` y las skills se verificaron. No se añadieron dependencias al proyecto.

Este archivo es el **brief de planificación para el equipo y Antigravity**. No afirma que se haya ejecutado onboarding, un plan-checker ni un ciclo de ejecución GSD. La integración instalada es para Codex; no se instaló ni se verificó aquí la integración de Antigravity.

Durante la preparación formal, usar las skills GSD de la integración disponible para:

1. Incorporar el proyecto existente y su inventario sin recrearlo.
2. Capturar las decisiones pendientes de cada fase.
3. Elaborar sus planes y verificarlos antes de ejecutar.
4. Implementar sólo cuando el equipo autorice esa etapa.
5. Comprobar el comportamiento y conservar evidencia antes de declarar completada la fase.

Artefactos propuestos para esa preparación posterior:

```text
.planning/
  PROJECT.md
  REQUIREMENTS.md
  ROADMAP.md
  STATE.md
  phases/
    01-privacidad-publica/
    02-separacion-datos/
    03-visitas-e-historial/
    04-analisis-y-prediccion/
    05-reportes-y-colaboradores/
    06-alertas-de-proximidad/
```

Cada fase tendrá contexto, investigación cuando sea necesaria, estrategia de validación y planes `NN-PP-PLAN.md`. El esquema instalado contempla `requirements`, `depends_on`, `files_modified`, `wave`, `must_haves` y tareas con `read_first`, `action`, `verify` y criterios comprobables. Los archivos concretos deben fijarse después de inspeccionar las interfaces vigentes.

Fuentes: [GSD Core oficial](https://github.com/open-gsd/gsd-core), [planificación de una fase](https://github.com/open-gsd/gsd-core/blob/next/docs/how-to/plan-a-phase.md). Las plantillas instaladas de la versión 1.24.0 prevalecen frente a ejemplos de otra versión.

## 4. Preparación previa: inventario y decisiones

**Prioridad:** P0. **Salida:** mapa de brechas aprobado; no implica implementación.

- Identificar commit de develop, commit desplegado y PR pendientes.
- Comprobar qué endpoints usan realmente las pantallas actuales.
- Clasificar cada solicitud: ya disponible, falta conexión, requiere ampliación o no existe.
- Revisar contratos, migraciones y pruebas existentes antes de proponer otros.
- Acordar visibilidad por rol y qué significa «predicción» en este proyecto.
- Confirmar datos temporales disponibles y su licencia, cobertura y frecuencia.
- Registrar alcance y responsables provisionales en las tareas del equipo.

**Criterio de salida:** ninguna tarea se justifica sólo por una captura; cada brecha tiene una ruta, archivo, reproducción o necesidad de producto documentada.

## 5. Fase 1 — Separación de la experiencia pública e institucional

**Requisitos:** PUB-01, PUB-02, PUB-03.  
**Prioridad:** P0. **Depende de:** inventario previo.  
**HU relacionadas:** HU-08, HU-09, HU-14.

**Objetivo:** el público recibe información territorial agregada y alertas publicadas; los funcionarios acceden a inmuebles según sus permisos.

**Planes propuestos:**

- `01-01` Backend: inventariar y probar respuestas públicas, privadas y autorizaciones.
- `01-02` Frontend: revisar todas las entradas públicas y reforzar la selección de capas y fichas.

**Trabajo:** mantener la protección ya existente de `mode="consulta"`; verificar APIs, fuentes GeoJSON, popups, buscadores y exportaciones. Ocultar una capa no basta si sus datos privados se descargan igualmente. Diferenciar ciudadano, colaborador vigía, funcionario de campo y gestor usando los roles efectivos del proyecto.

**Aceptación:**

- PUB-01: sesión pública no recibe IDs de inmuebles, coordenadas prediales, hogares, notas de visitas ni contactos.
- PUB-02: una petición directa a un recurso operativo sin autorización devuelve 401/403.
- PUB-03: cambiar entre mapa, guía, ficha y alertas no incorpora capas privadas a la experiencia pública.

**Verificación:** pruebas de payloads y RBAC más inspección de red del navegador con sesión pública y cada rol institucional. Si la protección ya funciona, conservarla y añadir sólo los casos ausentes.

## 6. Fase 2 — Separación comprobable de datos sintéticos y abiertos

**Requisitos:** DAT-01, DAT-02, DAT-03.  
**Prioridad:** P0. **Depende de:** inventario; el frontend respeta fase 1.  
**HU relacionadas:** HU-02, HU-03, HU-04, HU-06.

**Objetivo:** conservar los resultados oficiales del sample y permitir análisis externos sin mezclarlos implícitamente.

**Planes propuestos:**

- `02-01` Datos: revisar manifiestos y añadir trazabilidad faltante.
- `02-02` Backend: separar consultas, namespaces o tablas según el diseño actual.
- `02-03` Frontend: rotular origen, fecha, cobertura y función de cada capa.

**Trabajo:** identificar `dataset_id`, origen, fecha de consulta, vigencia, licencia y versión. Registrar las transformaciones y vínculos espaciales como productos derivados explícitos. No asumir que un barrio sintético del reto representa un barrio real con igual nombre.

**Aceptación:**

- DAT-01: activar o importar una capa abierta no cambia los KPIs, ranking o CSV del sample.
- DAT-02: cada respuesta/capa externa permite identificar su fuente y fecha; un dato vencido se señala.
- DAT-03: cualquier combinación espacial se puede reproducir y no sobrescribe archivos del sample ni `challenge/`.

**Verificación:** snapshot de conteos y ranking antes/después de cargar datos externos; pruebas de consultas y representación del origen.

## 7. Fase 3 — Última visita e historial del estado de la vivienda

**Requisitos:** VIS-01, VIS-02, VIS-03, VIS-04.  
**Prioridad:** P0. **Depende de:** inventario y contrato de visibilidad de fase 1.  
**HU relacionadas:** HU-07, HU-11, HU-09.

**Objetivo:** ampliar la consulta operativa para entender qué se observó, qué cambió y cuándo, reutilizando el registro existente.

**Planes propuestos:**

- `03-01` Backend: exponer historial paginado y detalle de última visita, si no están disponibles.
- `03-02` Campo: mostrar estado anterior, observación nueva y confirmación del registro.
- `03-03` Gestión: integrar última visita, comparación e historial con refresco de riesgo.

**Trabajo:** conservar fecha/hora, autor autorizado, estado observado y nota; acordar campos estructurados adicionales con el equipo. Separar el registro histórico del estado vigente. Reutilizar la idempotencia y transacción ya incorporadas. Evidencia fotográfica queda fuera del mínimo hasta definir autorización, almacenamiento y retención.

**Aceptación:**

- VIS-01: dos visitas se conservan en orden temporal y la última se identifica correctamente.
- VIS-02: el detalle institucional muestra fecha de Bogotá, estado y observaciones con permisos adecuados.
- VIS-03: repetir el mismo envío no duplica la visita; un fallo no deja visita y riesgo contradictorios.
- VIS-04: guardar una visita actualiza pendiente, estado y riesgo en Campo y Gestión; los datos no llegan al portal público.

**Verificación:** E2E contra PostgreSQL de pruebas, comparación antes/después, reenvío de la misma clave y fallo controlado. No crear visitas ficticias en una base operativa.

## 8. Fase 4 — Análisis y predicción explicable con datos abiertos

**Requisitos:** PRE-01, PRE-02, PRE-03, PRE-04.  
**Prioridad:** P1; su factibilidad se decide antes de prometer resultados. **Depende de:** fase 2 y límites públicos de fase 1.  
**HU relacionadas:** HU-04, HU-13, HU-14, HU-15; registrar ampliación de alcance si hace falta.

**Objetivo:** mostrar análisis útil sobre datos reales, distinguiendo explicación, estimación y predicción validada.

**Decisiones pendientes:** variable objetivo, zona geográfica, horizonte temporal, disponibilidad de series históricas y umbral de calidad. La presencia de datos en datos.gov.co no demuestra que permitan predecir incidentes.

**Planes propuestos:**

- `04-01` Datos: evaluar calidad y viabilidad de las fuentes seleccionadas.
- `04-02` Backend/modelo: implementar baseline y evaluación temporal si hay datos suficientes.
- `04-03` Frontend: panel con origen, fecha, horizonte, resultado, incertidumbre y explicación QVAC.

**Trabajo:** QVAC explica hechos o resultados autorizados; no convierte por sí solo un texto en pronóstico validado. Separar entrenamiento y evaluación temporal y comparar contra una referencia sencilla. Si faltan datos, entregar análisis descriptivo o «estimación no disponible», sin inventar probabilidades.

**Aceptación:**

- PRE-01: el usuario distingue muestra sintética, observación histórica y estimación externa.
- PRE-02: toda predicción publicada identifica modelo/versión, objetivo, horizonte y evaluación fuera de muestra.
- PRE-03: la UI explica límites y abstiene resultados cuando no se cumplen condiciones de calidad/vigencia.
- PRE-04: no cambia el ranking oficial del reto y QVAC no añade cifras sin fuente.

**Verificación:** prueba temporal reproducible, comparación con baseline, casos sin datos/vencidos y revisión de fidelidad de la explicación. No ejecutar inferencia real ni consumir claves personales durante la planificación.

## 9. Fase 5 — Reportes de incidentes y colaboradores con dispositivos

**Requisitos:** REP-01, REP-02, REP-03, REP-04.  
**Prioridad:** P1. **Depende de:** fase 1 y trazabilidad de fase 2.  
**HU relacionadas:** HU-19, HU-20 y circuito de vigías #57.

**Objetivo:** completar el recorrido ya existente de reporte manual/cámara y su validación institucional.

**Planes propuestos:**

- `05-01` Backend: revisar recepción, permisos, firma, deduplicación y estados de reportes actuales.
- `05-02` Colaborador: conectar o mejorar creación y seguimiento de reportes.
- `05-03` Gestión/Campo: integrar revisión, confirmación, descarte y verificación presencial.

**Trabajo:** formulario con tipo de incidente, hora, ubicación autorizada y descripción breve. Permitir ubicación manual si se niega GPS. Reutilizar la vinculación de dispositivos, su revocación y los eventos firmados. Mostrar señal de cámara como detección candidata, no como incidente oficialmente confirmado. No transmitir video crudo por defecto.

**Aceptación:**

- REP-01: el colaborador crea un reporte y consulta su estado; no puede leer reportes privados de otros.
- REP-02: el mismo evento repetido no genera dos incidentes ni dos incentivos.
- REP-03: un gestor confirma/descarta con trazabilidad; un reporte pendiente no se publica como alerta oficial.
- REP-04: dispositivo revocado o firma inválida se rechazan y los medios privados no aparecen en respuestas públicas.

**Verificación:** casos manual y Edge, reenvío, firma inválida, revocación, roles cruzados y revisión institucional. Conservar la wallet existente; verificar integración y comprobantes sin solicitar semillas.

## 10. Fase 6 — Alertas por proximidad a incidentes publicados

**Requisitos:** ALE-01, ALE-02, ALE-03, ALE-04, ALE-05.  
**Prioridad:** P1. **Depende de:** fase 5 y reglas de visibilidad de fase 1.  
**HU relacionadas:** HU-07, HU-10, HU-12, HU-14 y operaciones de vigías.

**Objetivo:** avisar a personas suscritas sobre incidentes vigentes próximos, sin transformar cada reporte en una alarma pública.

**Decisiones pendientes:** radio o polígono de afectación por amenaza, quién publica, TTL, canal permitido y ubicación necesaria. El equipo de riesgo define estos parámetros; no se inventa una distancia universal para inundación, incendio y deslizamiento.

**Planes propuestos:**

- `06-01` Backend: contrato público de incidente confirmado, vigencia y suscripciones geográficas.
- `06-02` Frontend: consentimiento y aviso en app por proximidad; alternativa de zona elegida manualmente.
- `06-03` Mensajería: integrar outbox y estados de entrega existentes con canales autorizados.

**Trabajo:** separar alerta interna, publicación ciudadana y mensaje a un destinatario. Ubicación precisa sólo con autorización y mínima retención. Para ubicación actual, comprobar antigüedad de la lectura; una suscripción a zona elegida no equivale a seguimiento en tiempo real. Push requiere permiso y soporte del navegador; una web abierta no garantiza avisos en segundo plano.

**Aceptación:**

- ALE-01: incidente pendiente o descartado no dispara alerta ciudadana.
- ALE-02: una ubicación dentro/fuera del área produce el resultado esperado y una ubicación vencida no aparenta ser actual.
- ALE-03: retirar consentimiento cancela futuros avisos de esa suscripción.
- ALE-04: caducidad, resolución y deduplicación impiden avisos repetidos o vencidos.
- ALE-05: UI y bitácora distinguen pendiente, aceptado, entregado cuando exista confirmación, error y simulación; no exponen ubicación del receptor ni detalles privados del reportante.

**Verificación:** fixtures dentro/fuera del área, GPS negado/vencido, suscripción manual, evento vencido/resuelto y canal caído. Los envíos reales a números o chats de prueba requieren autorización expresa; no forman parte de esta planificación.

## 11. Orden y responsabilidades

Orden recomendado: inventario → fases 1 y 2 → fase 3 → fases 4 y 5 → fase 6 → QA integrado. Las fases 4 y 5 son independientes entre sí después de satisfacer sus dependencias; el equipo puede distribuirlas sin editar los mismos archivos.

Responsables sugeridos, sujetos a la matriz vigente y confirmación del equipo:

- **Backend/contratos:** Dan18eP.
- **Datos/evaluación:** Yisus0708.
- **Portal, Campo y colaboradores:** xclipsy.
- **Gestión, plan y explicaciones:** ddamago0.
- **QA y revisión de integración:** todo el equipo, con un responsable concreto por fase.

No asignar unilateralmente nuevos archivos compartidos. Los contratos se acuerdan antes de que frontend y backend avancen con versiones incompatibles. PR pequeños por área; el cierre de una fase puede requerir varios PR dependientes.

## 12. Puertas de salida y entrega

- [ ] Inventario actualizado contra develop y versión desplegada.
- [ ] Decisiones pendientes discutidas y registradas antes de ejecutar cada fase.
- [ ] Requisitos de cada fase cubiertos por planes y pruebas identificables.
- [ ] Contratos/versiones y propiedad de archivos acordados.
- [ ] Migraciones probadas en una base aislada, con estrategia de reversión cuando correspondan.
- [ ] Pruebas negativas de autorización, origen de datos y reenvíos.
- [ ] QA móvil/escritorio y red desconectada.
- [ ] E2E: reporte → revisión → publicación → aviso autorizado.
- [ ] E2E: visita → historial → estado vigente → recálculo → vista de Gestión.
- [ ] Inferencia, notificaciones y pagos reales diferenciados de pruebas simuladas.
- [ ] SUMMARY/VERIFICATION de GSD y registro `documentation/done/` según la skill del equipo al completar implementación.
- [ ] Enlaces a commits/PR y resultados reales de los comandos, sin declarar completada una fase sólo por compilar.

Este documento entrega la planificación solicitada. La implementación, la promoción a main y las pruebas con efectos externos quedan para una etapa posterior autorizada.
