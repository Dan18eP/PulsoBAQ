"""HU-03: carga transaccional e idempotente sobre el esquema Drizzle de HU-01.

Python 3.9+, sin paquetes Python adicionales; Node + tsx de HU-05.
Preparar: pnpm install; docker compose up -d; pnpm db:push.
Ejecutar: python scripts/seed_postgres.py --verify-idempotency
Por defecto usa psql dentro de pulsobq-postgres. Para otro servidor:
python scripts/seed_postgres.py --psql (psql instalado, DATABASE_URL en entorno).
No crea tablas ni modifica autenticación o visitas. Inicializa riesgo con HU-05
en filas nuevas/sin ranking; conserva evaluaciones operativas existentes.
Si 5432 ya está ocupado, publicar el contenedor en otro puerto y configurar
DATABASE_URL para la API. El transporte Docker de este script no usa ese puerto.
"""

import argparse
from collections import defaultdict
import json
import os
from pathlib import Path
import secrets
import shutil
import subprocess
import unittest

ROOT = Path(__file__).resolve().parents[1]
DEFAULT_DATA = ROOT / 'data' / 'clean'
RISK_FIELDS = ('score_amenaza', 'vuln_fisica', 'vuln_social', 'exposicion_factor',
               'puntaje_riesgo', 'nivel_riesgo', 'medida_recomendada',
               'posicion_priorizacion', 'factores_explicativos_json')


def load(data_dir):
    names = ('inmuebles', 'hogares', 'eventos_historicos', 'estaciones_lluvia',
             'lluvia_horaria_sep2026', 'costos_referencia', 'data_quality_report')
    result = {name: json.loads((data_dir / f'{name}.json').read_text(encoding='utf-8')) for name in names}
    for name in ('zonas_amenaza', 'inmuebles'):
        result[name + '_geo'] = json.loads((data_dir / f'{name}.geojson').read_text(encoding='utf-8'))
    expected = {'inmuebles': 910, 'hogares': 1220, 'eventos_historicos': 140,
                'estaciones_lluvia': 4, 'lluvia_horaria_sep2026': 2880, 'costos_referencia': 8}
    for name, count in expected.items():
        if len(result[name]) != count:
            raise ValueError(f'{name}: se esperaban {count} registros')
    return result


def literal(value):
    if value is None:
        return 'NULL'
    if isinstance(value, bool):
        return 'TRUE' if value else 'FALSE'
    if isinstance(value, (int, float)):
        return json.dumps(value, allow_nan=False)
    if isinstance(value, (dict, list)):
        value = json.dumps(value, ensure_ascii=False, allow_nan=False)
    return "'" + str(value).replace("'", "''") + "'"


def upsert(table, rows, key, preserve=()):
    columns = list(rows[0])
    values = ',\n'.join('(' + ','.join(literal(row[c]) for c in columns) + ')' for row in rows)
    updates = []
    for column in columns:
        if column == key or column in preserve:
            continue
        value = f'EXCLUDED.{column}'
        if table == 'inmuebles' and column in ('estado_estructural', 'fecha_ultima_visita', 'sin_visita_tecnica'):
            value = f'CASE WHEN EXISTS (SELECT 1 FROM visitas_campo v WHERE v.id_inmueble = inmuebles.id_inmueble) THEN inmuebles.{column} ELSE {value} END'
        if table == 'inmuebles' and column in RISK_FIELDS:
            value = f'CASE WHEN inmuebles.posicion_priorizacion=0 THEN {value} ELSE inmuebles.{column} END'
        updates.append(f'{column}={value}')
    action = 'DO UPDATE SET ' + ','.join(updates) if updates else 'DO NOTHING'
    return f"INSERT INTO {table} ({','.join(columns)}) VALUES {values} ON CONFLICT ({key}) {action};"


def prepare(data):
    grouped = defaultdict(list)
    for feature in data['zonas_amenaza_geo']['features']:
        grouped[feature['properties']['id_zona']].append(feature)
    zones = []
    for zone_id, features in sorted(grouped.items()):
        p = next(f['properties'] for f in features if f['properties']['elemento'] == 'zona')
        barrios = p['barrios']
        if isinstance(barrios, str):
            barrios = [s.strip() for s in barrios.split(',')]
        zones.append({'id_zona': zone_id, 'nombre_zona': p['nombre_zona'], 'tipo_amenaza': p['tipo_amenaza'],
                      'fuente': p.get('fuente'), 'localidad': p['localidad'], 'barrios_json': barrios,
                      'umbral_lluvia_mm_h': p.get('umbral_lluvia_mm_h'), 'geojson_features': features})
    if len(zones) != 14:
        raise ValueError('Se esperaban 14 zonas')
    geometries = {f['properties']['id_inmueble']: f['geometry'] for f in data['inmuebles_geo']['features']}
    imputations = defaultdict(dict)
    for change in data['data_quality_report']['cambios']:
        if change.get('metodo') == 'moda':
            imputations[change['id_inmueble']][change['campo']] = json.dumps(change, ensure_ascii=False)
    properties = []
    for original in data['inmuebles']:
        row = {k: v for k, v in original.items() if k != 'construccion_nueva_2026'}
        # El esquema HU-01 exige bool para muro: no aplicable -> false solo en BD.
        row['tiene_muro_contencion'] = row['tiene_muro_contencion'] is True
        for field in ('distancia_cauce_m', 'distancia_vegetacion_m', 'avaluo_catastral_cop'):
            if row[field] is not None:
                if row[field] != int(row[field]):
                    raise ValueError(f'{field}: conversión entera perdería precisión')
                row[field] = int(row[field])
        row['geometry_geojson'] = geometries[row['id_inmueble']]
        row['imputaciones_json'] = imputations[row['id_inmueble']]
        properties.append(row)
    households = [dict(r, ficha_codigo=secrets.token_urlsafe(24)) for r in data['hogares']]
    stations = []
    for original in data['estaciones_lluvia']:
        row = original.copy()
        row['zonas_cubiertas_json'] = [s.strip() for s in row.pop('zonas_cubiertas').split(',')]
        stations.append(row)
    return zones, properties, households, stations


def build_sql(data):
    zones, properties, households, stations = prepare(data)
    from validate_risk_model import backend_results
    assessed = {r['id_inmueble']: r for r in backend_results(properties)}
    for row in properties:
        result = assessed[row['id_inmueble']]
        for field in RISK_FIELDS:
            row[field] = result['factores_explicativos'] if field == 'factores_explicativos_json' else result[field]
    statements = ["BEGIN; SET LOCAL standard_conforming_strings = on; SELECT pg_advisory_xact_lock(7260303);"]
    for table, rows, key, preserve in (
        ('zonas_amenaza', zones, 'id_zona', ()),
        ('inmuebles', properties, 'id_inmueble', ()),
        ('hogares', households, 'id_hogar', ('ficha_codigo',)),
        ('eventos_historicos', data['eventos_historicos'], 'id_evento', ()),
        ('estaciones_lluvia', stations, 'id_estacion', ()),
    ):
        statements.append(upsert(table, rows, key, preserve))
    # HU-01 no tiene índices UNIQUE en estas claves naturales. El advisory lock
    # serializa las cargas; se actualiza por clave y solo se insertan ausentes.
    for table, rows, keys, types in (
        ('lluvia_horaria', data['lluvia_horaria_sep2026'], ('id_estacion', 'fecha_hora'),
         'id_estacion text, fecha_hora text, lluvia_mm double precision'),
        ('costos_referencia', data['costos_referencia'], ('intervencion', 'unidad'),
         'intervencion text, unidad text, costo_referencia_cop bigint'),
    ):
        payload = literal(rows)
        columns = list(rows[0])
        source = f'jsonb_to_recordset({payload}::jsonb) AS s({types})'
        match = ' AND '.join(f't.{k}=s.{k}' for k in keys)
        assignments = ','.join(f'{c}=s.{c}' for c in columns if c not in keys)
        statements.append(f'UPDATE {table} t SET {assignments} FROM {source} WHERE {match};')
        statements.append(f"INSERT INTO {table} ({','.join(columns)}) SELECT {','.join('s.'+c for c in columns)} FROM {source} WHERE NOT EXISTS (SELECT 1 FROM {table} t WHERE {match});")
    report = literal(data['data_quality_report']) + '::jsonb'
    statements.append(f'INSERT INTO data_quality_reports (report_json) SELECT {report} WHERE NOT EXISTS (SELECT 1 FROM data_quality_reports WHERE report_json={report});')
    statements.append('COMMIT;')
    return '\n'.join(statements)


def execute(sql, use_psql=False, container='pulsobq-postgres'):
    if use_psql:
        if not shutil.which('psql') or not os.environ.get('DATABASE_URL'):
            raise ValueError('--psql requiere psql instalado y DATABASE_URL en el entorno')
        env = dict(os.environ, PGDATABASE=os.environ['DATABASE_URL'])
        command = ['psql', '-X', '-v', 'ON_ERROR_STOP=1', '-q']
    else:
        env = os.environ.copy()
        command = ['docker', 'exec', '-i', container, 'sh', '-c',
                   'exec psql -X -v ON_ERROR_STOP=1 -q -U "$POSTGRES_USER" -d "$POSTGRES_DB"']
    result = subprocess.run(command, input=sql, text=True, encoding='utf-8', capture_output=True, env=env)
    if result.returncode:
        # psql puede incluir filas/secretos en el diagnóstico; no mostrarlos.
        raise RuntimeError('PostgreSQL rechazó la carga; transacción revertida. Verifica HU-01 (pnpm db:push), credenciales y esquema.')
    return result.stdout


def snapshot(use_psql=False, container='pulsobq-postgres'):
    tables = ('zonas_amenaza', 'inmuebles', 'hogares', 'eventos_historicos',
              'estaciones_lluvia', 'lluvia_horaria', 'costos_referencia', 'data_quality_reports')
    query = ' UNION ALL '.join(
        f"SELECT '{table}' AS tabla, count(*) AS filas, md5(coalesce(string_agg(row_to_json(t)::text, '' ORDER BY row_to_json(t)::text),'')) AS huella FROM {table} t"
        for table in tables)
    sql = '\\pset format unaligned\n\\t on\n' + f'SELECT json_agg(s) FROM ({query}) s;'
    output = execute(sql, use_psql, container)
    return sorted(json.loads(output[output.index('['):output.rindex(']')+1]), key=lambda row: row['tabla'])


class SeedTests(unittest.TestCase):
    def test_literals_do_not_interpolate_sql(self):
        self.assertEqual(literal("O'Brien"), "'O''Brien'")
        self.assertEqual(literal(None), 'NULL')
        self.assertEqual(literal(False), 'FALSE')
        with self.assertRaises(ValueError):
            literal(float('nan'))

    def test_preserve_family_access_code(self):
        sql = upsert('hogares', [{'id_hogar': 'H1', 'ficha_codigo': 'secret', 'num_personas': 2}], 'id_hogar', ('ficha_codigo',))
        update = sql.split('DO UPDATE SET ')[1]
        self.assertNotIn('ficha_codigo', update)
        self.assertIn('num_personas=EXCLUDED.num_personas', update)

    def test_official_input_and_preservation(self):
        data = load(DEFAULT_DATA)
        zones, properties, households, stations = prepare(data)
        self.assertEqual([len(zones), len(properties), len(households), len(stations)], [14, 910, 1220, 4])
        sql = build_sql(data)
        self.assertTrue(sql.startswith('BEGIN;'))
        self.assertTrue(sql.endswith('COMMIT;'))
        self.assertIn('pg_advisory_xact_lock', sql)
        self.assertNotIn('TRUNCATE', sql)
        self.assertNotIn('DELETE FROM', sql)
        self.assertIn('puntaje_riesgo=CASE WHEN inmuebles.posicion_priorizacion=0', sql)
        self.assertIn('EXISTS (SELECT 1 FROM visitas_campo', sql)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--data-dir', type=Path, default=DEFAULT_DATA)
    parser.add_argument('--psql', action='store_true')
    parser.add_argument('--container', default='pulsobq-postgres')
    parser.add_argument('--verify-idempotency', action='store_true', help='Carga dos veces y compara contenido completo de las tablas')
    parser.add_argument('--self-test', action='store_true')
    args = parser.parse_args()
    if args.self_test:
        result = unittest.TextTestRunner(verbosity=2).run(unittest.defaultTestLoader.loadTestsFromTestCase(SeedTests))
        parser.exit(0 if result.wasSuccessful() else 1)
    try:
        data = load(args.data_dir)
        execute(build_sql(data), args.psql, args.container)
        if args.verify_idempotency:
            before = snapshot(args.psql, args.container)
            execute(build_sql(data), args.psql, args.container)
            after = snapshot(args.psql, args.container)
            if before != after:
                changed = [a['tabla'] for a, b in zip(before, after) if a != b]
                raise ValueError('La segunda carga cambió tablas: ' + ', '.join(changed))
            print('Idempotencia comprobada: conteos y huellas de 8 tablas idénticos tras dos cargas.')
    except (OSError, ValueError, KeyError, RuntimeError) as error:
        parser.exit(1, f'Carga falló: {error}\n')
    print('Carga confirmada: 14 zonas, 910 inmuebles, 1220 hogares, 140 eventos, 4 estaciones, 2880 lecturas y 8 costos.')


if __name__ == '__main__':
    main()
