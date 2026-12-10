# Revisión PR #80 — mapa sobre edificaciones OSM

Solicitud: revisar e integrar PR abiertos. Base de revisión: develop con Pulsi #81 integrado.
Rama de validación: codex/pr-integration-review; rama destino de corrección: feat/web-map-real-buildings-auras.

Se revisaron proyección de propiedades, escape HTML de popups, selección/deduplicación de edificios, consultas de teselas, limpieza de eventos y pruebas. El changelog conserva ambas entregas al combinar ramas.

Hallazgo corregido: el modelo gráfico inventaba lámina de inundación en metros y porcentajes físicos a partir de proximidad a focos sintéticos. Ahora leyenda y popup se identifican como simulación ilustrativa, intensidad gráfica y cruce con zonas sintéticas; se elimina la profundidad no medida. No se afirma una inundación en curso ni un diagnóstico predial.

Validación: `apps/api/node_modules/.bin/tsx.cmd --test apps/web/tests/*.test.ts apps/web/src/features/campo/tests/campo.test.cjs`: 52 PASS, 0 FAIL. `npm run build --prefix apps/web --workspaces=false`: exit 0, incluyendo tsc; advertencia preexistente de tamaño del bundle. La regresión comprueba el rótulo y ausencia de magnitudes físicas inventadas.

Sin cambios backend, datos o servicios externos. Las pruebas de geometría son deterministas; no certifican todas las combinaciones de GPU/teselas online. Se conserva el código de Pulsi ya validado.
