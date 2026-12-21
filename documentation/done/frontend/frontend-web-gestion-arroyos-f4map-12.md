# Frontend — Integración de arroyos oficiales y escena urbana real de Barranquilla

**Rama:** `fix/web-gestion-arroyos-f4map`
**Épica:** HU-04 / HU-09 / HU-18 (contexto territorial abierto + gemelo digital 2.5D)
**Área:** `frontend`

## Objetivo

Integrar la capa oficial de arroyos de `data/open_data/arroyos.geojson` en el mapa 2.5D de
`/gestion` (conservando la escena volumétrica de la rama `feat/web-consulta-auth-shell`) y
eliminar la escena urbana sintética que contaminaba la lectura del mapa.

## Cambios

- Resuelto el conflicto de `Map25D.tsx` contra `origin/develop` conservando la escena 2.5D y
  portando el mecanismo `contextLayers`.
- Capas oficiales con carga perezosa, saneamiento previo a `addSource` y estado de
  carga/error visible en el mapa:
  - Se descartan las 3 features sin geometría de `arroyos.geojson`; la UI reporta
    **414 de 417 cauces**.
  - Arroyos con casing + línea cian, interpolación de ancho por zoom e inserción por debajo
    de labels y pines.
  - Popup con `nombre`, `estado`, `cuenca` y `objectid`; estaciones de bomberos con
    dirección, barrio y teléfonos.
  - Los 7 cauces sintéticos del modelo de amenaza se ocultan cuando la capa oficial está
    activa para evitar trazados duplicados.
- Eliminada la escena urbana inventada (`zona_comun`, piscinas, cercas, bancas, clínicas y
  estructuras ficticias). El arbolado 2.5D ahora se ancla a **parques reales de Barranquilla**
  verificados con OpenStreetMap/Nominatim (Surí Salcedo, Sagrado Corazón, Fundadores,
  Venezuela, Plaza de la Paz, Malecón, Jardín Botánico, Ciénaga de Mallorquín, etc.).
- Edificios OSM con paleta cálida por altura, aristas suaves y opacidad sólida para una
  lectura volumétrica tipo f4map.
- Zonas de amenaza atenuadas: relleno casi imperceptible a escala ciudad (0.06) y mayor
  presencia solo en la zona enfocada/seleccionada; se conservan contornos, línea crítica y
  pines.
- `arroyos.geojson` se importa con `?url`, por lo que `vite build` lo emite como asset
  (`dist/assets/arroyos-*.geojson`) y funciona igual en desarrollo y producción.
- Corregidas las extensiones de importación de `planApi.ts` para que la suite de pruebas
  pueda ejecutarse con `node --test`.

## Verificación

```bash
pnpm --filter @pulsobq/web typecheck
pnpm --filter @pulsobq/web build
node --test apps/web/tests/*.test.ts
```

Resultado: `typecheck` sin errores, `vite build` correcto con el GeoJSON de arroyos emitido y
`19/19` pruebas aprobadas (incluye culling del arbolado real y validación de capas).
