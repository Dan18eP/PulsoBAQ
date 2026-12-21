"""HU-04: ingesta pública aislada, sin credenciales ni dependencias adicionales.

python scripts/fetch_open_data.py --self-test
python scripts/fetch_open_data.py
python scripts/fetch_open_data.py --source barrios_pot --source planes_comunitarios

Escribe exclusivamente en data/open_data/. Nunca une estas capas al sample.
Una fuente fallida no produce archivos vacíos ni reemplaza la última copia buena.
"""

import argparse
from datetime import datetime, timezone
import hashlib
import json
import math
from pathlib import Path
import time
import unittest
from urllib.error import HTTPError, URLError
from urllib.parse import urlencode
from urllib.request import Request, urlopen

ROOT = Path(__file__).resolve().parents[1]
OUTPUT = ROOT / 'data' / 'open_data'
GIS = 'https://miciudad.barranquilla.gov.co/gis/rest/services/'
SOURCES = {
    'arroyos': {'kind': 'arcgis', 'url': GIS + 'ambiente/hidrografia/MapServer/3', 'expected': 417, 'geometry': ('LineString', 'MultiLineString')},
    'bomberos': {'kind': 'arcgis', 'url': GIS + 'riesgos/atencionemergencias/MapServer/1', 'expected': 5, 'geometry': ('Point', 'MultiPoint')},
    'amenazas_1': {'kind': 'arcgis', 'url': GIS + 'riesgos/amenazas/MapServer/1', 'expected': 2301, 'geometry': ('Polygon', 'MultiPolygon')},
    'amenazas_2': {'kind': 'arcgis', 'url': GIS + 'riesgos/amenazas/MapServer/2', 'expected': 10474, 'geometry': ('Polygon', 'MultiPolygon'), 'batch_size': 200, 'interval_seconds': 1, 'post_query': True},
    'barrios_pot': {'kind': 'socrata', 'dataset': 'qui6-qeux', 'url': 'https://www.datos.gov.co/resource/qui6-qeux.json', 'geometry_field': 'the_geom'},
    'planes_comunitarios': {'kind': 'socrata', 'dataset': '9hmq-wa9y', 'url': 'https://www.datos.gov.co/resource/9hmq-wa9y.json'},
}


def require(condition, message):
    if not condition:
        raise ValueError(message)


def request_json(url, params=None):
    body = None
    if params:
        params = dict(params)
        if params.pop('_post', False):
            body = urlencode(params).encode('utf-8')
        else:
            url += '?' + urlencode(params)
    for attempt in range(3):
        try:
            request = Request(url, data=body, headers={'User-Agent': 'PulsoBAQ-HU04/1.0 (public-data-ingestion)', 'Accept': 'application/json', 'Content-Type': 'application/x-www-form-urlencoded'})
            with urlopen(request, timeout=30) as response:
                data = json.load(response)
            if isinstance(data, dict) and data.get('error'):
                raise ValueError('La fuente devolvió un error de servicio')
            return data
        except HTTPError as error:
            if error.code in (429, 500, 502, 503, 504) and attempt < 2:
                time.sleep(attempt + 1)
                continue
            raise RuntimeError(f'HTTP {error.code}') from None
        except (URLError, TimeoutError) as error:
            if attempt < 2:
                time.sleep(attempt + 1)
                continue
            raise RuntimeError(f'Conexión no disponible ({type(error).__name__})') from None


def validate_geometry(geometry):
    require(isinstance(geometry, dict), 'Geometría inválida')
    kind = geometry.get('type')
    depths = {'Point': 0, 'MultiPoint': 1, 'LineString': 1, 'MultiLineString': 2, 'Polygon': 2, 'MultiPolygon': 3}
    require(kind in depths, 'Tipo de geometría no admitido')

    def walk(coordinates, depth):
        require(isinstance(coordinates, list) and coordinates, 'Coordenadas vacías')
        if depth:
            for part in coordinates:
                walk(part, depth - 1)
        else:
            require(len(coordinates) >= 2, 'Posición sin longitud/latitud')
            lon, lat = coordinates[:2]
            require(all(type(v) in (int, float) and math.isfinite(v) for v in (lon, lat)), 'Coordenadas no numéricas')
            require(-180 <= lon <= 180 and -90 <= lat <= 90, 'Coordenadas fuera de WGS84')
    walk(geometry.get('coordinates'), depths[kind])
    if kind in ('Polygon', 'MultiPolygon'):
        polygons = [geometry['coordinates']] if kind == 'Polygon' else geometry['coordinates']
        for polygon in polygons:
            for ring in polygon:
                require(len(ring) >= 4 and ring[0] == ring[-1], 'Anillo de polígono sin cerrar')


def feature_collection(features, name):
    for feature in features:
        require(feature.get('type') == 'Feature' and isinstance(feature.get('properties'), dict), 'Feature inválida')
        # RFC 7946 admite geometry=null: conservar el registro sin inventar forma.
        if feature.get('geometry') is not None:
            validate_geometry(feature['geometry'])
    return {'type': 'FeatureCollection', 'name': name,
            'contexto': 'datos_abiertos_reales; capa independiente del sample sintético',
            'features': features}


def download_arcgis(source, fetch=request_json, cache_dir=None):
    url = source['url']
    metadata = fetch(url, {'f': 'json'})
    id_field = metadata.get('objectIdField') or metadata.get('objectIdFieldName')
    if not id_field:
        id_field = next((f['name'] for f in metadata.get('fields', []) if f['type'] == 'esriFieldTypeOID'), None)
    require(id_field, 'La capa no publica identificador OID')
    ids_response = fetch(url + '/query', {'f': 'json', 'where': '1=1', 'returnIdsOnly': 'true'})
    ids = sorted(ids_response.get('objectIds') or [])
    require(ids and len(ids) == len(set(ids)), 'Lista de IDs vacía o repetida')
    require(all(type(i) is int for i in ids), 'IDs ArcGIS no enteros')
    features, seen = [], set()
    batch_size = min(source.get('batch_size', 200), metadata.get('maxRecordCount') or 200)
    signature = hashlib.sha256(json.dumps([url, metadata, ids], sort_keys=True).encode()).hexdigest()[:20]
    if cache_dir is not None:
        cache_dir = guard_output(cache_dir / signature)
        cache_dir.mkdir(parents=True, exist_ok=True)
    for start in range(0, len(ids), batch_size):
        batch = ids[start:start+batch_size]
        cached = cache_dir / f'{start}.json' if cache_dir is not None else None
        if cached is not None and cached.exists() and time.time()-cached.stat().st_mtime < 3600:
            result = json.loads(cached.read_text(encoding='utf-8'))
        else:
            if start and source.get('interval_seconds'):
                time.sleep(source['interval_seconds'])
            try:
                params = {'f': 'geojson', 'objectIds': ','.join(map(str, batch)),
                          'outFields': '*', 'returnGeometry': 'true', 'outSR': 4326}
                if source.get('post_query'):
                    params['_post'] = True
                result = fetch(url + '/query', params)
            except RuntimeError as error:
                raise RuntimeError(f'{error}; lote {start+1}-{start+len(batch)} de {len(ids)}') from None
        require(result.get('type') == 'FeatureCollection' and not result.get('exceededTransferLimit'), 'Respuesta truncada o no GeoJSON')
        found = set()
        for feature in result['features']:
            props = feature['properties']
            identifier = next((value for key, value in props.items() if key.lower() == id_field.lower()), feature.get('id'))
            require(identifier in batch and identifier not in seen, 'ID ArcGIS inesperado o duplicado')
            require(feature.get('geometry') is None or feature['geometry']['type'] in source['geometry'], 'Geometría distinta de la esperada para esta capa')
            seen.add(identifier)
            found.add(identifier)
            features.append(dict(feature, id=identifier))
        require(found == set(batch), 'La página ArcGIS está incompleta')
        if cached is not None:
            write_json(cached, result)
    require(seen == set(ids), 'La descarga ArcGIS está incompleta')
    features.sort(key=lambda f: f['id'])
    return feature_collection(features, metadata.get('name', 'MiCiudad')), {
        'titulo': metadata.get('name'), 'descripcion': metadata.get('description'),
        'atribucion': metadata.get('copyrightText'), 'licencia': None,
        'licencia_nota': 'Consultar condiciones del portal/capa; no se infiere una licencia por disponibilidad pública.',
        'total_servidor': len(ids), 'crs': 'EPSG:4326', 'transformacion': 'ArcGIS outSR=4326; atributos originales y OID conservados.'}


def download_socrata(source, fetch=request_json, page_size=1000):
    dataset = source['dataset']
    metadata = fetch(f'https://www.datos.gov.co/api/views/{dataset}.json')
    count_rows = fetch(source['url'], {'$select': 'count(*)'})
    total = int(count_rows[0]['count'])
    require(total > 0, 'Dataset vacío')
    rows = []
    for offset in range(0, total, page_size):
        page = fetch(source['url'], {'$limit': page_size, '$offset': offset, '$order': ':id', '$select': '*, :id as _source_row_id'})
        require(isinstance(page, list) and len(page) == min(page_size, total-offset), 'Página Socrata incompleta')
        require(all(isinstance(row, dict) for row in page), 'Registro Socrata inválido')
        rows.extend(page)
    # Evita publicar una instantánea parcial si la fuente creció durante la carga.
    require(int(fetch(source['url'], {'$select': 'count(*)'})[0]['count']) == total, 'El conteo cambió durante la descarga; reintenta')
    # El id de negocio de POT puede repetirse; usar la fila técnica de Socrata.
    identifier = '_source_row_id'
    require(all(r.get(identifier) is not None for r in rows), 'Registro sin identificador de fuente')
    require(len({str(r[identifier]) for r in rows}) == total, 'IDs Socrata repetidos; posible paginación inconsistente')
    info = {'titulo': metadata.get('name'), 'descripcion': metadata.get('description'),
            'atribucion': metadata.get('attribution'), 'licencia': metadata.get('licenseId'),
            'fuente_actualizada_epoch': metadata.get('rowsUpdatedAt'), 'total_servidor': total,
            'columnas': [{k: c.get(k) for k in ('fieldName', 'dataTypeName', 'name')} for c in metadata.get('columns', [])],
            'id_fila_tecnico': '_source_row_id (Socrata :id); id de negocio original conservado'}
    if source.get('geometry_field'):
        field = source['geometry_field']
        require(all(isinstance(r.get(field), dict) for r in rows), 'Falta geometría en barrios POT')
        collection = feature_collection([{'type': 'Feature', 'geometry': row[field],
                                         'properties': {k: v for k, v in row.items() if k != field}}
                                        for row in rows], metadata.get('name', dataset))
        info.update(crs='EPSG:4326', transformacion=f'{field} a geometry; resto de atributos conservados.')
        return collection, info
    info['transformacion'] = 'Tabla JSON UTF-8; campos y texto originales conservados, sin inventar geometrías a partir de rutas.'
    return rows, info


def protected_hashes():
    return {str(path.relative_to(ROOT)): hashlib.sha256(path.read_bytes()).hexdigest()
            for folder in ('challenge', 'data/clean') for path in sorted((ROOT / folder).rglob('*')) if path.is_file()}


def guard_output(path):
    resolved = path.resolve()
    base = OUTPUT.resolve()
    require(resolved == base or base in resolved.parents, 'La salida debe estar dentro de data/open_data/')
    for protected in (ROOT / 'challenge', ROOT / 'data' / 'clean'):
        protected = protected.resolve()
        require(resolved != protected and protected not in resolved.parents, 'No se permite escribir sobre el sample')
    return resolved


def write_json(path, value):
    guard_output(path.parent)
    # Tampoco seguir un archivo de salida que sea enlace a otra área.
    require(not path.is_symlink(), 'Archivo de salida es un enlace simbólico')
    pending = path.with_suffix(path.suffix + '.tmp')
    require(not pending.is_symlink(), 'Temporal de salida es un enlace simbólico')
    pending.write_text(json.dumps(value, ensure_ascii=False, indent=2, allow_nan=False)+'\n', encoding='utf-8')
    pending.replace(path)


README = '''# Contexto territorial abierto (HU-04)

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
'''


def run(selected=None, output=OUTPUT):
    output = guard_output(output)
    before = protected_hashes()
    output.mkdir(parents=True, exist_ok=True)
    manifest_path = output / 'manifest.json'
    manifest = json.loads(manifest_path.read_text(encoding='utf-8')) if manifest_path.exists() else {'fuentes': {}}
    outcomes = []
    for name in selected or SOURCES:
        source = SOURCES[name]
        timestamp = datetime.now(timezone.utc).isoformat()
        citation = source['url'] if source['kind'] == 'arcgis' else f"https://www.datos.gov.co/d/{source['dataset']}"
        try:
            data, metadata = download_arcgis(source, cache_dir=output / '.cache' / name) if source['kind'] == 'arcgis' else download_socrata(source)
            count = len(data['features']) if isinstance(data, dict) else len(data)
            extension = '.geojson' if isinstance(data, dict) else '.json'
            path = output / (name + extension)
            write_json(path, data)
            warnings = []
            if isinstance(data, dict):
                null_geometries = sum(f['geometry'] is None for f in data['features'])
                metadata['geometrias_nulas'] = null_geometries
                if null_geometries:
                    warnings.append(f'{null_geometries} registros sin geometría en la fuente; conservados sin inventarla.')
            if source.get('expected') and count != source['expected']:
                warnings.append(f"Conteo actual {count}; referencia HU {source['expected']}")
            metadata.update(fuente_url=source['url'], cita_url=citation, descargado_utc=timestamp,
                            registros=count, contexto='datos_abiertos_reales', separado_del_sample=True,
                            sha256=hashlib.sha256(path.read_bytes()).hexdigest(), advertencias=warnings)
            write_json(output / (name + '.metadata.json'), metadata)
            result = {'estado': 'ok', 'archivo': path.name, 'metadatos': name + '.metadata.json',
                      'registros': count, 'consulta_utc': timestamp, 'cita_url': citation}
        except (OSError, ValueError, KeyError, TypeError, RuntimeError) as error:
            result = {'estado': 'error', 'consulta_utc': timestamp, 'fuente_url': source['url'],
                      'cita_url': citation, 'error': str(error),
                      'copia_anterior': manifest['fuentes'].get(name, {}).get('archivo') or manifest['fuentes'].get(name, {}).get('copia_anterior')}
        manifest['fuentes'][name] = result
        outcomes.append(result['estado'] == 'ok')
        print(f"{name}: {result['estado']}" + (f" ({result['registros']} registros)" if result['estado'] == 'ok' else f" ({result['error']})"), flush=True)
    require(before == protected_hashes(), 'Los archivos protegidos cambiaron durante la ejecución')
    manifest.update(contexto='solo_datos_abiertos_reales', sample_sin_cambios=True,
                    ultima_ejecucion_utc=datetime.now(timezone.utc).isoformat())
    write_json(manifest_path, manifest)
    readme = output / 'README.md'
    require(not readme.is_symlink(), 'README de salida es enlace simbólico')
    readme.write_text(README, encoding='utf-8')
    return all(outcomes)


class IngestionTests(unittest.TestCase):
    def test_output_isolation(self):
        self.assertEqual(guard_output(OUTPUT), OUTPUT.resolve())
        for path in (ROOT / 'data/clean', ROOT / 'challenge', ROOT, OUTPUT / '..' / 'clean'):
            with self.assertRaises(ValueError):
                guard_output(path)

    def test_public_sources_only(self):
        self.assertEqual(len(SOURCES), 6)
        self.assertTrue(all(s['url'].startswith(('https://miciudad.barranquilla.gov.co/', 'https://www.datos.gov.co/')) for s in SOURCES.values()))

    def test_geometry_rejects_bad_projection_and_open_ring(self):
        validate_geometry({'type': 'Point', 'coordinates': [-74.8, 10.9]})
        for geometry in ({'type': 'Point', 'coordinates': [500000, 1000000]},
                         {'type': 'Point', 'coordinates': [float('nan'), 10]},
                         {'type': 'Polygon', 'coordinates': [[[0, 0], [1, 0], [1, 1], [0, 1]]]}):
            with self.assertRaises(ValueError):
                validate_geometry(geometry)
        result = feature_collection([{'type': 'Feature', 'properties': {'OID': 1}, 'geometry': None}], 'null')
        self.assertIsNone(result['features'][0]['geometry'])

    def test_arcgis_pagination_and_incomplete_rejection(self):
        def fake(url, params=None):
            if not url.endswith('/query'):
                return {'name': 'test', 'objectIdField': 'OID', 'maxRecordCount': 2}
            if params.get('returnIdsOnly'):
                return {'objectIds': [3, 1, 2]}
            return {'type': 'FeatureCollection', 'features': [
                {'type': 'Feature', 'properties': {'OID': int(i)}, 'geometry': {'type': 'Point', 'coordinates': [-74.8, 10.9]}}
                for i in params['objectIds'].split(',')]}
        data, info = download_arcgis(SOURCES['bomberos'], fake)
        self.assertEqual([f['id'] for f in data['features']], [1, 2, 3])
        self.assertEqual(info['total_servidor'], 3)
        def broken(url, params=None):
            result = fake(url, params)
            if 'features' in result:
                result['features'] = []
            return result
        with self.assertRaises(ValueError):
            download_arcgis(SOURCES['bomberos'], broken)

    def test_socrata_pagination_and_text_preservation(self):
        def fake(url, params=None):
            if '/api/views/' in url:
                return {'name': 'Planes', 'licenseId': 'CC_40_BY_SA'}
            if params.get('$select') == 'count(*)':
                return [{'count': '3'}]
            self.assertTrue(params['$select'].startswith('*'))
            records = [{'_source_row_id': str(i), 'no': '0', 'rutas_de_evacuaci_n': 'Ruta descrita por la fuente'} for i in range(3)]
            return records[params['$offset']:params['$offset']+params['$limit']]
        data, metadata = download_socrata(SOURCES['planes_comunitarios'], fake, page_size=2)
        self.assertEqual(len(data), 3)
        self.assertEqual(data[0]['rutas_de_evacuaci_n'], 'Ruta descrita por la fuente')
        self.assertEqual(metadata['licencia'], 'CC_40_BY_SA')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--source', choices=SOURCES, action='append')
    parser.add_argument('--self-test', action='store_true')
    args = parser.parse_args()
    if args.self_test:
        result = unittest.TextTestRunner(verbosity=2).run(unittest.defaultTestLoader.loadTestsFromTestCase(IngestionTests))
        parser.exit(0 if result.wasSuccessful() else 1)
    try:
        success = run(args.source)
    except (OSError, ValueError) as error:
        parser.exit(1, f'Ingesta falló: {error}\n')
    parser.exit(0 if success else 1)


if __name__ == '__main__':
    main()
