"""Ejecutar: python -B -m unittest discover -s scripts/tests -v"""

import copy
import hashlib
import importlib.util
import json
import math
from pathlib import Path
import tempfile
import unittest
import zipfile

SCRIPT = Path(__file__).resolve().parents[1] / 'clean_sample.py'
spec = importlib.util.spec_from_file_location('clean_sample', SCRIPT)
etl = importlib.util.module_from_spec(spec)
spec.loader.exec_module(etl)


class SampleTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.temp = tempfile.TemporaryDirectory()
        cls.output = Path(cls.temp.name) / 'clean'
        cls.before = hashlib.sha256(etl.DEFAULT_ZIP.read_bytes()).hexdigest()
        cls.report = etl.run(output=cls.output)
        cls.rows = json.loads((cls.output / 'inmuebles.json').read_text(encoding='utf-8'))

    @classmethod
    def tearDownClass(cls):
        cls.temp.cleanup()

    def test_official_counts_and_original_unchanged(self):
        r = self.report
        self.assertEqual((r['total_raw_inmuebles'], r['clean_inmuebles']), (915, 910))
        self.assertEqual(set(r['duplicados_eliminados']), {'INM-00033', 'INM-00122', 'INM-00210', 'INM-00307', 'INM-00739'})
        self.assertEqual(r['inmuebles_por_amenaza'], {'inundacion': 480, 'deslizamiento': 340, 'incendio_forestal': 90})
        self.assertEqual(self.before, hashlib.sha256(etl.DEFAULT_ZIP.read_bytes()).hexdigest())
        self.assertEqual(len({row['id_inmueble'] for row in self.rows}), 910)

    def test_coordinates_neighborhoods_and_flags(self):
        self.assertEqual(set(self.report['coordenadas_invertidas_corregidas']), {'INM-00067', 'INM-00142', 'INM-00259'})
        self.assertEqual(self.report['barrios_normalizados'], 6)
        self.assertEqual(sum(r['construccion_nueva_2026'] for r in self.rows), 41)
        self.assertEqual(sum(r['construccion_nueva_2026'] and r['sin_visita_tecnica'] for r in self.rows), 30)
        for row in self.rows:
            self.assertTrue(10 < row['latitud'] < 12 and -75 < row['longitud'] < -74)
            self.assertFalse(row['barrio'].isupper())

    def test_imputation_trace_uses_observed_group_mode(self):
        self.assertEqual(self.report['vacios_imputados'], {'material': 15, 'estado_estructural': 22})
        changes = [c for c in self.report['cambios'] if c.get('metodo') == 'moda']
        self.assertEqual(len(changes), 37)
        for change in changes:
            field = change['campo']
            excluded = {c['id_inmueble'] for c in changes if c['campo'] == field}
            donors = [r[field] for r in self.rows if r['id_inmueble'] not in excluded and all(r[k] == v for k, v in change['grupo'].items())]
            counts = etl.Counter(donors)
            expected = min(counts, key=lambda v: (-counts[v], v))
            self.assertEqual(change['despues'], expected)
            self.assertEqual(change['donantes'], len(donors))
        self.assertTrue(all(r['material_predominante'] and r['estado_estructural'] for r in self.rows))

    def test_geometry_and_datasets(self):
        geo = json.loads((self.output / 'inmuebles.geojson').read_text(encoding='utf-8'))
        self.assertEqual(len(geo['features']), 910)
        for feature, row in zip(geo['features'], self.rows):
            ring = feature['geometry']['coordinates'][0]
            self.assertEqual(ring[0], ring[-1])
            self.assertEqual(len(ring), 5)
            self.assertAlmostEqual((ring[0][0]+ring[2][0])/2, row['longitud'])
            self.assertAlmostEqual((ring[0][1]+ring[2][1])/2, row['latitud'])
            width = math.radians(ring[1][0]-ring[0][0])*6378137*math.cos(math.radians(row['latitud']))
            height = math.radians(ring[2][1]-ring[1][1])*6378137
            self.assertAlmostEqual(width*height, row['area_construida_m2']/row['num_pisos'], places=4)
            self.assertEqual(feature['properties']['altura'], round(row['num_pisos']*3.2, 2))
            self.assertNotIn('puntaje_riesgo', feature['properties'])
        for name, count in [('hogares', 1220), ('eventos_historicos', 140), ('estaciones_lluvia', 4), ('lluvia_horaria_sep2026', 2880), ('costos_referencia', 8)]:
            data = json.loads((self.output / f'{name}.json').read_text(encoding='utf-8'))
            self.assertEqual(len(data), count)
        zones = json.loads((self.output / 'zonas_amenaza.geojson').read_text(encoding='utf-8'))
        self.assertEqual(len(zones['features']), 35)
        with zipfile.ZipFile(etl.DEFAULT_ZIP) as archive:
            self.assertEqual(zones, json.loads(archive.read('zonas_amenaza.geojson')))
        households = json.loads((self.output / 'hogares.json').read_text(encoding='utf-8'))
        self.assertEqual(sum(r['num_personas'] for r in households), 4560)
        self.assertEqual(sum(r['acepta_notificaciones'] is True for r in households), 992)
        self.assertTrue(all(type(r['acepta_notificaciones']) is bool for r in households))

    def test_cleaning_does_not_mutate_input_or_erase_unknowns(self):
        with zipfile.ZipFile(etl.DEFAULT_ZIP) as archive:
            raw = [etl.typed_row(r) for r in etl.csv.DictReader(etl.io.StringIO(archive.read('inmuebles.csv').decode('utf-8-sig')))]
        before = copy.deepcopy(raw)
        rows, _ = etl.clean_inmuebles(raw)
        self.assertEqual(raw, before)
        by_id = {r['id_inmueble']: r for r in rows}
        for original in raw:
            clean = by_id[original['id_inmueble']]
            for field in ('fecha_ultima_visita', 'distancia_cauce_m', 'distancia_vegetacion_m', 'tiene_muro_contencion'):
                self.assertEqual(clean[field], original[field])

    def test_rerun_is_byte_identical(self):
        before = {p.name: p.read_bytes() for p in self.output.iterdir()}
        etl.run(output=self.output)
        self.assertEqual(before, {p.name: p.read_bytes() for p in self.output.iterdir()})

    def test_reject_conflicting_duplicate_and_protected_output(self):
        rows = copy.deepcopy(self.rows[:2])
        rows[1]['id_inmueble'] = rows[0]['id_inmueble']
        with self.assertRaisesRegex(ValueError, 'datos diferentes'):
            etl.clean_inmuebles(rows)
        with self.assertRaisesRegex(ValueError, 'separada'):
            etl.run(output=etl.ROOT / 'challenge' / 'clean')

    def test_mode_tie_and_fallback_are_deterministic(self):
        rows = copy.deepcopy(self.rows[:3])
        for row, value in zip(rows, ['Madera', 'Bahareque', None]):
            row['material_predominante'] = value
            row['id_zona'] = 'Z-A'
            row['tipo_ocupacion'] = 'Formal'
        rows[2]['id_zona'] = 'Z-B'
        clean, report = etl.clean_inmuebles(rows)
        self.assertEqual(clean[2]['material_predominante'], 'Bahareque')
        change = next(c for c in report['cambios'] if c.get('metodo') == 'moda')
        self.assertEqual(change['grupo'], {'tipo_ocupacion': 'Formal'})
        self.assertTrue(change['empate'])


if __name__ == '__main__':
    unittest.main()
