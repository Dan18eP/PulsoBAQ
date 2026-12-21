"""HU-03: evidencia reproducible de integridad y fórmula multiplicativa.

python scripts/validate_risk_model.py
python scripts/validate_risk_model.py --risk-results resultados_hu05.json
python scripts/validate_risk_model.py --self-test

Sin --risk-results ejecuta directamente el motor TypeScript HU-05 mediante
Node + tsx (pnpm install previamente). No replica ni recalibra sus subíndices.
Python verifica independientemente fórmula, niveles y orden de priorización.
El ranking de referencia es lexicográfico: críticos, personas vulnerables en
crítico, puntaje medio, eventos históricos; desempate por id_zona.
"""

import argparse
from collections import Counter, defaultdict
import hashlib
import json
import math
from pathlib import Path
import statistics
import subprocess
import unittest
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[1]
DEFAULT_DATA = ROOT / 'data' / 'clean'


def require(condition, message):
    if not condition:
        raise ValueError(message)


def score(a, vf, vs, exposure):
    for value in (a, vf, vs, exposure):
        require(isinstance(value, (int, float)) and not isinstance(value, bool) and math.isfinite(value), 'Índice no numérico o no finito')
    require(all(0 <= v <= 1 for v in (a, vf, vs)), 'Subíndices fuera de [0,1]')
    require(exposure == 0 or 0.60 <= exposure <= 1.35, 'Exposición fuera del contrato')
    # Math.round de JavaScript, no round bancario de Python.
    raw = a * (0.55*vf + 0.45*vs) * exposure
    return max(0, min(100, math.floor(raw * 100 + 0.5)))


def level(value):
    return 'CRITICO' if value >= 85 else 'ALTO' if value >= 70 else 'MODERADO' if value >= 40 else 'BAJO'


def backend_results(rows):
    """Llama al motor existente, sin escribir archivos de backend ni temporales."""
    javascript = r'''
import fs from 'node:fs';
import {assessInmuebleRisk, rankInmueblesByRisk} from './src/domain/risk/ley1523-engine.ts';
const snake = s => s.replace(/[A-Z]/g, c => '_' + c.toLowerCase()).replace('menores5', 'menores_5');
const rows = JSON.parse(fs.readFileSync(0, 'utf8'));
const assessed = rows.map(row => {
  const input = Object.fromEntries(Object.entries(row).map(([k,v]) => [k.replace(/_([a-z0-9])/g, (_,c) => c.toUpperCase()),v]));
  // Igual que el adaptador PostgreSQL HU-01: muro no aplicable -> false.
  input.tieneMuroContencion = input.tieneMuroContencion === true;
  return {...input, ...assessInmuebleRisk(input)};
});
const result = rankInmueblesByRisk(assessed).map(entry => Object.fromEntries(
  Object.entries({...entry.item, posicionPriorizacion: entry.posicionPriorizacion}).map(([k,v]) => [snake(k),v])
));
process.stdout.write(JSON.stringify(result));
'''
    result = subprocess.run(['node', '--import', 'tsx', '--input-type=module', '-e', javascript],
                            cwd=ROOT / 'apps' / 'api', input=json.dumps(rows),
                            text=True, encoding='utf-8', capture_output=True, timeout=60)
    if result.returncode:
        raise ValueError('No se pudo ejecutar HU-05. Verifica Node, pnpm install y ley1523-engine.ts.')
    return json.loads(result.stdout)


def validate(data_dir, risk_results=None, database_rows=None):
    names = ('inmuebles', 'hogares', 'eventos_historicos')
    paths = [data_dir / f'{name}.json' for name in names] + [data_dir / 'zonas_amenaza.geojson']
    data = [json.loads(p.read_text(encoding='utf-8')) for p in paths]
    rows, households, events, zones = data
    require((len(rows), len(households), len(events)) == (910, 1220, 140), 'Conteos oficiales incorrectos')
    ids = {r['id_inmueble'] for r in rows}
    require(len(ids) == 910, 'IDs de inmueble repetidos')
    require(len({h['id_hogar'] for h in households}) == 1220, 'IDs de hogar repetidos')
    require(len({e['id_evento'] for e in events}) == 140, 'IDs de evento repetidos')
    zone_ids = {f['properties']['id_zona'] for f in zones['features']}
    require(len(zone_ids) == 14, 'Se requieren 14 zonas')
    grouped_h = defaultdict(list)
    for household in households:
        require(household['id_inmueble'] in ids, 'Hogar huérfano')
        grouped_h[household['id_inmueble']].append(household)
    event_counts = Counter(e['id_zona'] for e in events)
    require(set(event_counts) <= zone_ids, 'Evento sin zona válida')
    fields = ('num_personas', 'menores_5', 'adultos_mayores', 'personas_discapacidad')
    for row in rows:
        require(row['id_zona'] in zone_ids, 'Inmueble sin zona válida')
        homes = grouped_h[row['id_inmueble']]
        require(len(homes) == row['num_hogares'], 'Número de hogares inconsistente')
        for field in fields:
            require(row[field] == sum(h[field] for h in homes), f"Composición inconsistente: {row['id_inmueble']} {field}")
    require(sum(r['num_personas'] for r in rows) == 4560, 'Población total incorrecta')
    supplied = backend_results(rows) if risk_results is None else None
    if database_rows is not None:
        require(len(database_rows) == 910, 'PostgreSQL no contiene 910 inmuebles')
        require({r['id_inmueble'] for r in database_rows} == ids, 'IDs PostgreSQL distintos del sample')
        recomputed = {r['id_inmueble']: r for r in backend_results(database_rows)}
        for row in database_rows:
            expected = recomputed[row['id_inmueble']]
            for key in ('score_amenaza', 'vuln_fisica', 'vuln_social', 'exposicion_factor', 'puntaje_riesgo', 'nivel_riesgo', 'posicion_priorizacion'):
                require(row[key] == expected[key], f"PostgreSQL requiere recalcular HU-05: {row['id_inmueble']} {key}")
        supplied = database_rows
    if risk_results:
        paths.append(risk_results)
        supplied = json.loads(risk_results.read_text(encoding='utf-8'))
    require(isinstance(supplied, list) and len(supplied) == 910, 'Resultados HU-05: se requiere una lista de 910 inmuebles')
    require({r['id_inmueble'] for r in supplied} == ids, 'Resultados HU-05 con IDs repetidos o diferentes')
    supplied = {r['id_inmueble']: r for r in supplied}
    results = []
    for row in rows:
        indices = supplied[row['id_inmueble']]
        value = score(*(indices[k] for k in ('score_amenaza', 'vuln_fisica', 'vuln_social', 'exposicion_factor')))
        if supplied is not None:
            require(indices['puntaje_riesgo'] == value, f"Puntaje no coincide con fórmula: {row['id_inmueble']}")
            require(indices['nivel_riesgo'] == level(value), 'Nivel de riesgo incorrecto')
        results.append(dict(row, puntaje_riesgo=value, nivel_riesgo=level(value)))
    if supplied is not None:
        ordered = sorted(supplied.values(), key=lambda r: r['posicion_priorizacion'])
        require([r['posicion_priorizacion'] for r in ordered] == list(range(1, 911)), 'Posiciones no son una permutación 1..910')
        require(all(a['puntaje_riesgo'] >= b['puntaje_riesgo'] for a, b in zip(ordered, ordered[1:])), 'Priorización de inmuebles no es descendente')
        expected_order = sorted(results, key=lambda r: (-r['puntaje_riesgo'], -sum(r[f] for f in fields[1:]), r['id_inmueble']))
        require([r['id_inmueble'] for r in ordered] == [r['id_inmueble'] for r in expected_order], 'Desempate de priorización no coincide con HU-05')
    grouped_z = defaultdict(list)
    for row in results:
        grouped_z[row['id_zona']].append(row)
    ranking = []
    for zone_id, group in sorted(grouped_z.items()):
        critical = [r for r in group if r['nivel_riesgo'] == 'CRITICO']
        totals = {field: sum(r[field] for r in critical) for field in fields}
        ranking.append({'id_zona': zone_id, 'inmuebles': len(group), 'criticos': len(critical),
                        'poblacion_critica': totals, 'puntaje_medio': statistics.mean(r['puntaje_riesgo'] for r in group),
                        'eventos_historicos': event_counts[zone_id]})
    ranking.sort(key=lambda z: (-z['criticos'], -sum(z['poblacion_critica'][f] for f in fields[1:]), -z['puntaje_medio'], -z['eventos_historicos'], z['id_zona']))
    for index, zone in enumerate(ranking, 1):
        zone['orden_intervencion'] = index
    require({z['id_zona'] for z in ranking} == zone_ids, 'Ranking incompleto')
    levels = {}
    for name in ('BAJO', 'MODERADO', 'ALTO', 'CRITICO'):
        group = [r for r in results if r['nivel_riesgo'] == name]
        levels[name] = {'inmuebles': len(group), **{field: sum(r[field] for r in group) for field in fields}}
    values = sorted(r['puntaje_riesgo'] for r in results)
    return {
        'valido': True, 'modelo': 'hu05_validado',
        'advertencia': 'Validación matemática y de integridad; no demuestra capacidad predictiva ni calibración con eventos. Los eventos no contienen etiquetas de riesgo por inmueble.',
        'formula': 'min(100,max(0,Math.round(100*A*(0.55*VF+0.45*VS)*E)))',
        'regla_ranking': 'criticos DESC, suma de grupos vulnerables en critico DESC, puntaje medio DESC, eventos DESC, id_zona ASC; ranking de referencia, no valida un plan HU-06 externo',
        'origen_resultados': 'postgresql_contrastado_hu05' if database_rows is not None else 'archivo_externo' if risk_results else 'motor_typescript_hu05',
        'motor_sha256': hashlib.sha256((ROOT / 'apps/api/src/domain/risk/ley1523-engine.ts').read_bytes()).hexdigest(),
        'conteos': {'inmuebles': 910, 'hogares': 1220, 'personas': 4560, 'eventos': 140, 'zonas': 14},
        'distribucion': levels,
        'estadisticas': {'minimo': min(values), 'maximo': max(values), 'media': statistics.mean(values), 'mediana': statistics.median(values), 'desviacion_poblacional': statistics.pstdev(values)},
        'ranking_zonas': ranking,
        'fuentes_sha256': {p.name: hashlib.sha256(p.read_bytes()).hexdigest() for p in paths},
    }


class FormulaTests(unittest.TestCase):
    def test_boundaries(self):
        self.assertEqual(score(0, 1, 1, 1), 0)
        self.assertEqual(score(1, 1, 1, 1.35), 100)
        self.assertEqual(score(1, 1, 1, 0), 0)
        self.assertEqual(score(0.85, 1, 1, 1), 85)
        self.assertEqual([level(v) for v in (39, 40, 69, 70, 84, 85)], ['BAJO', 'MODERADO', 'MODERADO', 'ALTO', 'ALTO', 'CRITICO'])

    def test_reject_invalid_indices(self):
        for bad in (float('nan'), float('inf'), -1, 1.1, True):
            with self.assertRaises(ValueError):
                score(bad, 1, 1, 1)

    def test_backend_sample_and_corruption(self):
        rows = json.loads((DEFAULT_DATA / 'inmuebles.json').read_text(encoding='utf-8'))
        results = backend_results(rows)
        summary = validate(DEFAULT_DATA)
        self.assertEqual(sum(r['inmuebles'] for r in summary['distribucion'].values()), 910)
        self.assertEqual(sum(r['num_personas'] for r in summary['distribucion'].values()), 4560)
        self.assertEqual([z['orden_intervencion'] for z in summary['ranking_zonas']], list(range(1, 15)))
        # El validador debe detectar errores del motor, no limitarse a copiarlo.
        results[0]['puntaje_riesgo'] = -1
        with patch.dict(globals(), {'backend_results': lambda _: results}):
            with self.assertRaisesRegex(ValueError, 'Puntaje no coincide'):
                validate(DEFAULT_DATA)

    def test_invalid_ranking_is_rejected(self):
        rows = json.loads((DEFAULT_DATA / 'inmuebles.json').read_text(encoding='utf-8'))
        results = backend_results(rows)
        results[0]['posicion_priorizacion'] = results[1]['posicion_priorizacion']
        with patch.dict(globals(), {'backend_results': lambda _: results}):
            with self.assertRaisesRegex(ValueError, 'permutación'):
                validate(DEFAULT_DATA)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--data-dir', type=Path, default=DEFAULT_DATA)
    parser.add_argument('--output', type=Path, default=DEFAULT_DATA / 'validation_summary.json')
    parser.add_argument('--risk-results', type=Path)
    parser.add_argument('--self-test', action='store_true')
    parser.add_argument('--verify-db', action='store_true', help='Incluye evidencia real de conteos de PostgreSQL local')
    args = parser.parse_args()
    if args.self_test:
        result = unittest.TextTestRunner(verbosity=2).run(unittest.defaultTestLoader.loadTestsFromTestCase(FormulaTests))
        parser.exit(0 if result.wasSuccessful() else 1)
    try:
        database_rows = None
        evidence = None
        if args.verify_db:
            require(args.risk_results is None, '--verify-db y --risk-results son alternativas')
            from seed_postgres import snapshot, execute
            evidence = snapshot()
            expected = {'zonas_amenaza': 14, 'inmuebles': 910, 'hogares': 1220,
                        'eventos_historicos': 140, 'estaciones_lluvia': 4,
                        'lluvia_horaria': 2880, 'costos_referencia': 8, 'data_quality_reports': 1}
            require({r['tabla']: r['filas'] for r in evidence} == expected, 'Conteos PostgreSQL distintos de la base oficial esperada')
            raw = execute("\\pset format unaligned\n\\t on\nSELECT json_agg(row_to_json(i)) FROM inmuebles i;")
            database_rows = json.loads(raw[raw.index('['):raw.rindex(']')+1])
        summary = validate(args.data_dir, args.risk_results, database_rows)
        if evidence is not None:
            summary['postgres_verificado'] = evidence
        target = args.output.resolve()
        challenge = (ROOT / 'challenge').resolve()
        require(target != challenge and challenge not in target.parents, 'No se permite escribir en challenge/')
        require(target.parent == DEFAULT_DATA.resolve() and target.name == 'validation_summary.json', 'La salida debe ser data/clean/validation_summary.json')
        target.write_text(json.dumps(summary, ensure_ascii=False, indent=2, allow_nan=False)+'\n', encoding='utf-8')
    except (OSError, ValueError, KeyError, TypeError, RuntimeError, subprocess.TimeoutExpired) as error:
        parser.exit(1, f'Validación falló: {error}\n')
    print(f"Validación completada ({summary['modelo']}): 910 inmuebles, 4560 personas y ranking de 14 zonas.")


if __name__ == '__main__':
    main()
