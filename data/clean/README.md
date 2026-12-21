# Datos limpios del sample oficial (HU-02)

Generados automáticamente; no editar los JSON manualmente.

Desde la raíz del repositorio, con Python 3.9 o superior (sin dependencias):

```powershell
python scripts/clean_sample.py
python -B -m unittest discover -s scripts/tests -v
```

También se admiten `--zip RUTA` y `--output-dir RUTA`. Las rutas por defecto
se resuelven respecto al script, independientemente del directorio de ejecución.
El ZIP se abre solo para lectura. El Excel duplica las tablas CSV y no se usa
como una segunda fuente. El diccionario se exporta como JSON y el README
original se conserva en `README_sample.md`.

`data_quality_report.json` incluye SHA-256 del ZIP, conteos, IDs duplicados
eliminados, correcciones antes/después y donantes/grupo/moda de cada imputación.
Las modas usan valores observados, sin incorporar imputaciones anteriores.
La quinta cascarita identifica construcciones de 2026; no cambia su año:
`construccion_nueva_2026` y `sin_visita_tecnica` son indicadores independientes.

`inmuebles.geojson` contiene polígonos cuadrados aproximados en WGS84:
huella = área construida total / pisos; altura = pisos × 3.2 metros.
Son geometrías sintéticas para visualización, no límites catastrales reales.
El cálculo de riesgo pertenece a otra HU y no se inventa en el ETL.

Todos los datos son sintéticos. Estos archivos son insumos internos para la
API; las vistas públicas deben consumir únicamente agregados autorizados.
