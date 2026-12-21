"""HU-02: ETL reproducible del ZIP oficial, sin modificar challenge/.

Uso: python scripts/clean_sample.py [--zip RUTA] [--output-dir RUTA]
Las huellas 2.5D son aproximaciones cuadradas, no geometrías catastrales.
La moda se calcula solo con valores observados: zona/ocupación, zona,
ocupación y global, en ese orden. Empates: orden alfabético Unicode.
Los JSON son insumos internos para la API, no archivos para publicar en web.
"""

import argparse
from collections import Counter
import csv
import hashlib
import io
import json
import math
from pathlib import Path
import zipfile

ROOT = Path(__file__).resolve().parents[1]
DEFAULT_ZIP = ROOT / 'challenge' / 'sample_datos_reto_prevencion (1).zip'
DEFAULT_OUTPUT = ROOT / 'data' / 'clean'
INT_FIELDS = set('estrato num_pisos anio_construccion_aprox area_construida_m2 eventos_previos num_hogares num_personas menores_5 adultos_mayores personas_discapacidad viviendas_afectadas viviendas_destruidas personas_afectadas personas_heridas costo_referencia_cop'.split())
FLOAT_FIELDS = set('latitud longitud distancia_cauce_m distancia_vegetacion_m pendiente_terreno_pct avaluo_catastral_cop lluvia_mm_24h lluvia_mm'.split())
BOOL_FIELDS = {'tiene_alcantarillado', 'tiene_muro_contencion', 'acepta_notificaciones'}
OUTPUT_GUIDE = """# Datos limpios del sample oficial (HU-02)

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
"""


def typed_row(row):
    result = {}
    for key, value in row.items():
        if key is None or value is None:
            raise ValueError('Fila CSV con cantidad incorrecta de columnas')
        value = value.strip()
        if not value:
            result[key] = None
        elif key in BOOL_FIELDS:
            if value not in ('True', 'False'):
                raise ValueError(f'Booleano inválido: {key}={value}')
            result[key] = value == 'True'
        elif key in INT_FIELDS:
            result[key] = int(value)
        elif key in FLOAT_FIELDS:
            result[key] = float(value)
            if not math.isfinite(result[key]):
                raise ValueError(f'Número no finito: {key}')
        else:
            result[key] = value
    return result


def clean_inmuebles(raw):
    rows, seen, changes, duplicates = [], {}, [], []
    for row in raw:
        identifier = row['id_inmueble']
        if not identifier:
            raise ValueError('Inmueble sin identificador')
        if identifier in seen:
            if row != seen[identifier]:
                raise ValueError(f'ID repetido con datos diferentes: {identifier}')
            duplicates.append(identifier)
            continue
        seen[identifier] = row.copy()
        rows.append(row.copy())
    rows.sort(key=lambda row: row['id_inmueble'])
    swapped, normalized = [], 0
    for row in rows:
        lat, lon = row['latitud'], row['longitud']
        if lat is None or lon is None:
            raise ValueError(f"Coordenadas vacías: {row['id_inmueble']}")
        if -75 < lat < -74 and 10 < lon < 12:
            row['latitud'], row['longitud'] = lon, lat
            swapped.append(row['id_inmueble'])
            changes.append({'id_inmueble': row['id_inmueble'], 'campo': 'coordenadas', 'antes': [lat, lon], 'despues': [lon, lat]})
        if not (10 < row['latitud'] < 12 and -75 < row['longitud'] < -74):
            raise ValueError(f"Coordenadas fuera del territorio: {row['id_inmueble']}")
        barrio = row['barrio']
        if barrio and barrio.isupper():
            row['barrio'] = barrio.title()
            normalized += 1
            changes.append({'id_inmueble': row['id_inmueble'], 'campo': 'barrio', 'antes': barrio, 'despues': row['barrio']})
        row['construccion_nueva_2026'] = row['anio_construccion_aprox'] == 2026
        row['sin_visita_tecnica'] = row['fecha_ultima_visita'] is None

    imputed = {}
    for field in ('material_predominante', 'estado_estructural'):
        observed = [row for row in rows if row[field] is not None]
        imputed[field] = 0
        for row in rows:
            if row[field] is not None:
                continue
            for keys in (('id_zona', 'tipo_ocupacion'), ('id_zona',), ('tipo_ocupacion',), ()):
                donors = [donor[field] for donor in observed if all(donor[key] == row[key] for key in keys)]
                if donors:
                    counts = Counter(donors)
                    value = min(counts, key=lambda candidate: (-counts[candidate], candidate))
                    row[field] = value
                    imputed[field] += 1
                    changes.append({'id_inmueble': row['id_inmueble'], 'campo': field, 'antes': None, 'despues': value, 'metodo': 'moda', 'grupo': {key: row[key] for key in keys}, 'donantes': len(donors), 'frecuencia': counts[value], 'empate': sum(n == counts[value] for n in counts.values()) > 1})
                    break
            else:
                raise ValueError(f'No hay valores observados para imputar {field}')
    report = {
        'total_raw_inmuebles': len(raw), 'clean_inmuebles': len(rows),
        'duplicados_eliminados': duplicates,
        'coordenadas_invertidas_corregidas': swapped,
        'barrios_normalizados': normalized,
        'vacios_imputados': {'material': imputed['material_predominante'], 'estado_estructural': imputed['estado_estructural']},
        'construcciones_2026': sum(row['construccion_nueva_2026'] for row in rows),
        'construcciones_2026_sin_visita': sum(row['construccion_nueva_2026'] and row['sin_visita_tecnica'] for row in rows),
        'inmuebles_por_amenaza': dict(sorted(Counter(row['tipo_amenaza'] for row in rows).items())),
        'cambios': changes,
        'politica_imputacion': 'Moda observada: zona/ocupacion > zona > ocupacion > global; empate alfabetico Unicode; sin donantes imputados.',
    }
    return rows, report


def make_geojson(rows):
    features = []
    for index, row in enumerate(rows, 1):
        area, floors = row['area_construida_m2'], row['num_pisos']
        if area is None or floors is None or area <= 0 or floors <= 0:
            raise ValueError(f"Área/pisos inválidos: {row['id_inmueble']}")
        lat, lon = row['latitud'], row['longitud']
        # Aproximación local WGS84: área construida total / número de pisos.
        half_side = math.sqrt(area / floors) / 2
        dy = math.degrees(half_side / 6378137)
        dx = dy / math.cos(math.radians(lat))
        ring = [[lon-dx, lat-dy], [lon+dx, lat-dy], [lon+dx, lat+dy], [lon-dx, lat+dy], [lon-dx, lat-dy]]
        properties = {key: value for key, value in row.items() if key not in ('codigo_predial', 'direccion_aprox', 'avaluo_catastral_cop')}
        properties['altura'] = round(floors * 3.2, 2)
        features.append({'type': 'Feature', 'id': index, 'properties': properties, 'geometry': {'type': 'Polygon', 'coordinates': [ring]}})
    return {'type': 'FeatureCollection', 'features': features}


def run(source=DEFAULT_ZIP, output=DEFAULT_OUTPUT):
    source, output = Path(source).resolve(), Path(output).resolve()
    challenge = (ROOT / 'challenge').resolve()
    if output == challenge or challenge in output.parents or source == output or output in source.parents:
        raise ValueError('La salida debe estar separada de challenge/ y del ZIP original')
    payload = source.read_bytes()
    datasets = {}
    with zipfile.ZipFile(io.BytesIO(payload)) as archive:
        for name in archive.namelist():
            if name.endswith('.csv'):
                text = archive.read(name).decode('utf-8-sig')
                datasets[Path(name).stem] = [typed_row(row) for row in csv.DictReader(io.StringIO(text))]
        zones = json.loads(archive.read('zonas_amenaza.geojson'))
        # El Excel es una copia de las tablas; README/diccionario describen el sample.
        readme = archive.read('README.md').decode('utf-8-sig')
    rows, report = clean_inmuebles(datasets['inmuebles'])
    datasets['inmuebles'] = rows
    identifiers = {row['id_inmueble'] for row in rows}
    zone_ids = {feature['properties']['id_zona'] for feature in zones['features']}
    if any(row['id_inmueble'] not in identifiers for row in datasets['hogares']):
        raise ValueError('Hogar sin inmueble asociado')
    if any(row['id_zona'] not in zone_ids for row in rows):
        raise ValueError('Inmueble sin zona asociada')
    report['fuente'] = {'archivo': source.name, 'sha256': hashlib.sha256(payload).hexdigest(), 'datos_sinteticos': True}
    report['geometria'] = 'Huella cuadrada aproximada: area_construida_m2 / num_pisos; altura = num_pisos * 3.2 m. No catastral. Uso interno.'
    outputs = {f'{name}.json': data for name, data in datasets.items()}
    outputs.update({'data_quality_report.json': report, 'inmuebles.geojson': make_geojson(rows), 'zonas_amenaza.geojson': zones})
    # Serializar y validar todo antes de empezar a escribir.
    serialized = {name: json.dumps(data, ensure_ascii=False, indent=2, allow_nan=False) + '\n' for name, data in outputs.items()}
    output.mkdir(parents=True, exist_ok=True)
    for name, text in serialized.items():
        (output / name).write_text(text, encoding='utf-8')
    (output / 'README_sample.md').write_text(readme, encoding='utf-8')
    (output / 'README.md').write_text(OUTPUT_GUIDE, encoding='utf-8')
    return report


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--zip', type=Path, default=DEFAULT_ZIP)
    parser.add_argument('--output-dir', type=Path, default=DEFAULT_OUTPUT)
    args = parser.parse_args()
    try:
        report = run(args.zip, args.output_dir)
    except (OSError, ValueError, KeyError, zipfile.BadZipFile) as error:
        parser.exit(1, f'ETL falló: {error}\n')
    print(f"ETL completado: {report['total_raw_inmuebles']} -> {report['clean_inmuebles']} inmuebles. Salida: {args.output_dir}")


if __name__ == '__main__':
    main()
