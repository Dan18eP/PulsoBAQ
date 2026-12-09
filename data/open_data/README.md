# Contexto territorial abierto (HU-04)

Datos reales independientes del sample sintético. No unirlos a sus 910 inmuebles
ni a sus 14 zonas, ni utilizarlos para cambiar sus indicadores de evaluación.
Las capas del mapa deben estar separadas y apagadas por defecto.

Ejecutar desde el repositorio:

```powershell
python scripts/fetch_open_data.py --self-test
python scripts/fetch_open_data.py
```

Se puede reintentar una fuente con `--source arroyos` (opción repetible).
No requiere tokens ni lee .env. Usa únicamente endpoints públicos oficiales.
Un fallo devuelve código 1 y queda en manifest.json; no crea una capa vacía ni
reemplaza una descarga buena anterior. Para saber si una copia está vigente,
consultar el estado y fecha de su última descarga en manifest y metadatos.

ArcGIS se pagina por IDs y solicita WGS84 (outSR=4326). Socrata se pagina por
:id y comprueba el conteo antes/después. Barrios se exporta como GeoJSON; planes
como tabla JSON porque sus rutas y puntos de encuentro son texto, no geometrías.
Se conserva :id como _source_row_id para controlar paginación; el id de negocio
puede repetirse en la fuente y no se usa para eliminar registros válidos.
Las longitudes/latitudes se validan; no se interpreta el texto como rutas seguras.

Cada fuente exitosa incluye .metadata.json con origen, URL de consulta/citación,
fecha UTC, conteo, licencia publicada, transformación y SHA-256 del archivo.
Los conteos de la HU son referencias, no una orden de recortar datos reales.
Las diferencias se registran como advertencias. Disponibilidad pública no
equivale automáticamente a licencia: revisar la atribución de cada fuente.

Fuentes: MiCiudad, Alcaldía de Barranquilla, y catálogo datos.gov.co.
No se usan proxies, cookies, API privadas ni se intenta eludir un HTTP 403.
Un 403 significa que esta descarga no pudo acceder, no que la capa esté vacía.
La caché parcial bajo .cache/ no es una capa publicada. Solo se reutiliza por
una hora con el mismo catálogo e IDs, y sus páginas se validan otra vez.
