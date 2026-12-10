import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  buildVisitPayloadWithOptionalGps,
  isWithinBarranquilla,
  roundCoord,
} from '../src/features/campo/geolocation.ts';
import type { VisitaInput } from '../src/features/campo/types.ts';

const BASE_INPUT: VisitaInput = {
  id_inmueble: 'INM-00010',
  estado_estructural_reportado: 'Regular',
  es_obra_nueva_2026: true,
  observaciones: 'Fisura leve en muro',
};

test('geolocation valida rango de Barranquilla, redondea a 5 decimales y omite GPS inválido', () => {
  assert.equal(roundCoord(10.97601234), 10.97601);
  assert.equal(isWithinBarranquilla(10.976, -74.8299), true);
  assert.equal(isWithinBarranquilla(4.711, -74.0721), false); // Bogotá fuera de rango

  assert.deepEqual(buildVisitPayloadWithOptionalGps(BASE_INPUT, null), BASE_INPUT);
  assert.deepEqual(
    buildVisitPayloadWithOptionalGps(BASE_INPUT, { lat: 4.711, lon: -74.0721 }),
    BASE_INPUT,
  );

  assert.deepEqual(
    buildVisitPayloadWithOptionalGps(BASE_INPUT, {
      lat: 10.97601234,
      lon: -74.82991234,
    }),
    {
      ...BASE_INPUT,
      latitud_campo: 10.97601,
      longitud_campo: -74.82991,
    },
  );
});
