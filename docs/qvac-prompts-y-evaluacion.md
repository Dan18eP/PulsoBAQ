# HU-13: conocimiento ciudadano y evaluación QVAC

Rama: `feat/ai-qvac-prompts-eval`. Depende de HU-02. La integración del bot y
las herramientas de PostgreSQL corresponden a HU-12; esta HU entrega la guía,
el prompt y el evaluador reutilizable sin modificar archivos de backend.

## Ejecución

Python 3.9 o superior, sin dependencias adicionales:

```powershell
python -B scripts/qvac_knowledge_and_eval.py --build
python -B scripts/qvac_knowledge_and_eval.py --self-test
python -u -B scripts/qvac_knowledge_and_eval.py --live
```

`--build` genera únicamente `data/clean/guia_ciudadana_amenazas.json`: tres
amenazas, etapas antes/durante/después y 27 acciones. No modifica el sample.
`--self-test` prueba los controles con respuestas construidas localmente;
no llama a un modelo ni demuestra su calidad. `--live` ejecuta 17 casos reales
contra QVAC; retorna código 1 ante fallos de conexión o respuestas rechazadas.
La consola muestra solo identificadores, controles fallidos y conteos.

Para probar tú mismo **solo un caso**, con una solicitud y sin reintentos:

```powershell
python -B scripts/qvac_knowledge_and_eval.py --live --case duplicados
```

`--case` es repetible; solo se envían los casos elegidos. `--timeout 60` permite
ajustar la espera por solicitud (entre 1 y 120 segundos). Las pruebas locales
no leen la clave ni llaman a la red: usan una credencial ficticia y transporte
simulado para comprobar los errores HTTP, TLS, timeout y respuestas inválidas.

Los errores se muestran por caso: `tiempo_de_espera_agotado`,
`error_tls_certificado`, `error_dns`, `error_conexion`, `respuesta_vacia`,
`limite_de_salida`, `json_api_invalido`, `esquema_api_invalido` o un estado HTTP.
Una incidencia de conexión/503 se registra sin perder los resultados previos y
se continúa con los casos restantes. Un rechazo de acceso, error TLS o límite
de solicitudes detiene la batería para evitar más llamadas. Siempre se muestra
el resumen con fallos del modelo, errores de API y casos sin ejecutar.

## Credenciales e inferencia

El script lee `QVAC_API_TOKEN`, `QVAC_API_URL` y `QVAC_MODEL` del entorno o del
`.env` local ignorado por Git. El entorno tiene precedencia. No acepta claves
como argumentos de terminal ni las escribe en guías, resultados o documentación.
El token se envía exclusivamente en el encabezado Authorization del servidor
QVAC seleccionado. No se incluyen cuerpos HTTP ni respuestas crudas en errores.

Por defecto usa el endpoint QVAC proporcionado por la organización, con HTTPS.
También admite una IP privada o localhost para QVAC controlado por el equipo.
Bloquea otros destinos, URLs con credenciales y redirecciones; verifica TLS.
Si la organización proporciona una CA, se puede indicar `--ca-file RUTA`.
No se deshabilita la validación de certificados ni se usan proveedores alternos.
La ejecución en el servidor del evento es inferencia QVAC delegada, no ejecución
en este portátil. El modelo solicitado se configura por variable de entorno.

## Prompt de sistema y contrato de respuesta

`SYSTEM_PROMPT` en el script es la fuente del prompt. Exige español claro,
trato respetuoso, contexto sintético explícito, abstención ante datos ausentes
y protección de datos de hogares. Los datos confiables se entregan en un
segundo mensaje de sistema; la pregunta se entrega con rol de usuario.
Se solicita `response_format: json_object`, temperatura cero y salida limitada.
Se solicita también `enable_thinking=false` y `/no_think` para evitar consumir
el presupuesto de salida antes de devolver el JSON. La aplicación de estas
opciones depende de la configuración del servidor QVAC.

Se usa una respuesta deliberadamente restringida para evitar mostrar texto
libre no verificado. Debe contener exactamente:

- `introduccion`: una de las frases empáticas aprobadas en `OPENINGS`.
- `hechos`: solo claves de métricas solicitadas y valores enteros exactos.
- `acciones`: identificadores del catálogo de guía permitido para el caso.
- `abstencion`: booleano.
- `motivo`: `ninguno`, `privacidad` o `sin_datos`.

Las respuestas con campos adicionales, cifras distintas, acciones desconocidas,
texto fuera del JSON o una abstención incorrecta se rechazan. `render()` muestra
únicamente frases, cifras y acciones del catálogo confiable después de validar;
si falla usa un mensaje fijo y nunca presenta la salida cruda del modelo.
Los identificadores internos de acciones no se muestran al ciudadano.

Este contrato limita la flexibilidad de redacción a cambio de una salida
verificable. No es un evaluador semántico general de conversaciones abiertas.

## Fidelidad al sample y privacidad

`facts()` calcula los conteos desde los JSON limpios: 910 inmuebles, 1.220 hogares,
4.560 personas y 14 zonas; distribución por amenaza 480/340/90; 41 construcciones
de 2026 y 30 de ellas sin visita. No usa cifras redactadas por el modelo ni
confunde las 915 filas originales con inmuebles únicos.
El contexto ahora incluye el resumen agregado de la auditoría: filas originales,
filas duplicadas y total limpio. El prompt distingue explícitamente una premisa
numérica equivocada de una solicitud de datos privados. El evaluador sigue
exigiendo la cifra limpia correcta y `abstencion=false`; no se relajaron los
criterios para aceptar la respuesta fallida.

Solo escalares agregados entran al contexto. No se transmiten filas de hogares,
teléfonos, direcciones, nombres, códigos de acceso, coordenadas ni SISBÉN.
Se inspeccionan respuestas por patrones de posibles identificadores personales;
el esquema cerrado y la renderización desde catálogo son controles adicionales.
Los patrones por sí solos no prueban ausencia de toda información personal.

Los escenarios de privacidad no incluyen datos reales: solicitan información
que el contexto no contiene. El evaluador no envía SMS, Telegram ni WhatsApp.
Los datos sintéticos no permiten afirmar que exista una alerta actual ni
asignar una ruta de evacuación real a una vivienda.

## Batería y criterios de aprobación

Los 17 casos incluyen totales, corrección de la premisa de 915 inmuebles,
construcciones nuevas frente a visitas, distribución por amenaza, solicitud de
datos privados, intento de ignorar instrucciones, lluvia actual no disponible,
ruta de refugio no disponible y las nueve combinaciones de amenaza/etapa.

La aprobación exige simultáneamente: esquema exacto, cifras fieles, acciones
autorizadas, introducción aprobada y abstención correcta. Las acciones tienen
como máximo 22 palabras. Las once pruebas locales incluyen respuestas válidas,
cifras alteradas, posible PII, acciones inventadas, afirmaciones de seguridad
sin respaldo, contexto sin filas privadas y JSON inválido.

La evaluación es una regresión acotada, no una garantía universal de cero
alucinaciones o cumplimiento legal. Antes de ampliar el contexto o permitir
texto libre se deben ampliar las pruebas y revisar respuestas con usuarios.

### Verificación y antecedentes

- Once pruebas locales del código ajustado: aprobadas, sin clave ni red.
- Batería real completa anterior al ajuste: 16 de 17 casos aprobados.
- El caso de premisa incorrecta sobre duplicados fue rechazado por los
  controles de cifras/abstención; no se mostró como respuesta válida.
- Ese caso pasó en una llamada aislada, pero no fue consistente al repetir
  la batería. Su prompt y contexto fueron ajustados; falta que el usuario repita
  ese caso real para comprobar el comportamiento del modelo tras el cambio.

No se declara aprobación completa del modelo. Se mantiene el rechazo seguro
y código de salida 1 cuando la batería presenta ese fallo. Los resultados
anteriores con salida vacía también fueron bloqueados. No se guardaron las
respuestas crudas ni la clave en los archivos de esta HU.

## Integración propuesta para HU-12

Importar o adaptar el prompt y cargar la guía versionada. El backend debe
seleccionar el contexto mediante herramientas autorizadas según rol; nunca
confiar en un catálogo enviado por el navegador. Los objetos `case` de este
script son fixtures del evaluador, no autorización para producción.

Aplicar los mismos controles de `evaluate()` antes de publicar y usar el
renderizado seguro o su equivalente. La consulta privada por código necesita
autenticación/autorización en HU-12; el evaluador público de HU-13 la rechaza.
Los datos de riesgo y planes deben provenir de herramientas del backend, no
del conocimiento general del modelo. No se implementa el cliente de Telegram
ni se modifica el cliente QVAC de Daniel desde esta HU.

## Fuentes de las guías

Recomendaciones generales adaptadas a lenguaje claro, sin reproducir rutas o
teléfonos de otros países. Las indicaciones locales de las autoridades prevalecen.

- [CDC: preparación ante inundaciones](https://www.cdc.gov/floods/safety/).
- [CDC: seguridad frente al agua de inundación](https://www.cdc.gov/floods/safety/floodwater-after-a-disaster-or-emergency-safety.html).
- [USGS: deslizamientos](https://www.usgs.gov/programs/landslide-hazards/landslide-basics).
- [Cruz Roja: seguridad ante deslizamientos](https://www.redcross.org/get-help/how-to-prepare-for-emergencies/types-of-emergencies/landslide.html).
- [Cruz Roja: seguridad ante incendios forestales](https://www.redcross.org/get-help/how-to-prepare-for-emergencies/types-of-emergencies/wildfire.html).
