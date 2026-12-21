const test = require('node:test');
const assert = require('node:assert/strict');
const {
  CampoApiError,
  analyzeFieldPhoto,
  fetchCampoQueue,
  formatVisionSummaryForNote,
  saveCampoVisita,
  transcribeFieldAudio,
  visitPayload,
} = require('../campoApi.ts');
const { familyGuidance } = require('../familyGuidance.ts');

const item = {
  id_inmueble: 'INM-TEST', direccion_aprox: 'Dirección sintética', barrio: 'Barrio de prueba', localidad: 'Prueba',
  id_zona: 'ZI-01', tipo_amenaza: 'inundacion', anio_construccion_aprox: 2026, sin_visita_tecnica: true,
  estado_estructural: 'Regular', puntaje_riesgo: 75, nivel_riesgo: 'ALTO', medida_recomendada: 'MITIGAR', posicion_priorizacion: 2,
};
test('cola usa API autenticada, filtra 2026 pendientes y respeta prioridad', async () => {
  const original = globalThis.fetch;
  let requested = '';
  globalThis.fetch = async (url, init) => {
    requested = String(url); assert.equal(init?.credentials, 'include'); assert.equal(init?.cache, 'no-store');
    return Response.json({ items: [item, { ...item, id_inmueble: 'first', posicion_priorizacion: 1 }, { ...item, id_inmueble: 'old', anio_construccion_aprox: 2025 }, { ...item, id_inmueble: 'visited', sin_visita_tecnica: false }], pendientes_2026_sin_visita: 2, total: 4 });
  };
  try {
    const queue = await fetchCampoQueue();
    assert.match(requested, /solo_sin_visita=true/);
    assert.deepEqual(queue.items.map(i => i.id_inmueble), ['first', 'INM-TEST']);
    assert.equal(queue.pendientes_2026_sin_visita, 2);
  } finally { globalThis.fetch = original; }
});
test('paginación recupera pendientes por encima de una página sin asumir siempre 30', async () => {
  const original = globalThis.fetch; let calls = 0;
  globalThis.fetch = async () => {
    calls++;
    const offset = calls === 1 ? 0 : 200, count = calls === 1 ? 200 : 5;
    return Response.json({ items: Array.from({ length: count }, (_, i) => ({ ...item, id_inmueble: `id${offset + i}`, posicion_priorizacion: offset + i + 1 })), pendientes_2026_sin_visita: 205, total: 205 });
  };
  try { assert.equal((await fetchCampoQueue()).items.length, 205); assert.equal(calls, 2); }
  finally { globalThis.fetch = original; }
});
test('401/403/503 nunca producen cola demo ni éxito local', async () => {
  const original = globalThis.fetch;
  try {
    for (const status of [401, 403, 503]) {
      globalThis.fetch = async () => Response.json({ error: 'private' }, { status });
      await assert.rejects(fetchCampoQueue(), (e) => e instanceof CampoApiError && e.status === status && !e.message.includes('private'));
    }
  } finally { globalThis.fetch = original; }
});
test('payload sólo contiene observación confirmada y campos de HU-07', () => {
  assert.throws(() => visitPayload(item, '', ''));
  assert.throws(() => visitPayload({ ...item, sin_visita_tecnica: false }, 'Bueno', ''));
  assert.throws(() => visitPayload(item, 'Malo', 'x'.repeat(501)));
  assert.deepEqual(visitPayload(item, 'Malo', '  Grieta observada  '), { id_inmueble: 'INM-TEST', estado_estructural_reportado: 'Malo', es_obra_nueva_2026: true, observaciones: 'Grieta observada' });
  assert.equal('observaciones' in visitPayload(item, 'Bueno', ' '), false);
});
test('POST persiste por contrato y rechaza confirmación incompleta para evitar falsos éxitos', async () => {
  const original = globalThis.fetch;
  const input = visitPayload(item, 'Bueno', '');
  let valid = true;
  globalThis.fetch = async (url, init) => {
    assert.equal(url, '/api/campo/visitas'); assert.equal(init?.method, 'POST');
    assert.deepEqual(JSON.parse(String(init?.body)), input);
    return Response.json(valid ? { visita: { id: 1, id_inmueble: item.id_inmueble, created_at: '2026-12-10T02:00:00Z' }, inmueble_actualizado: { ...item, sin_visita_tecnica: false }, total_recalculados: 910 } : { ok: true });
  };
  try { assert.equal((await saveCampoVisita(input)).total_recalculados, 910); valid = false; await assert.rejects(saveCampoVisita(input)); }
  finally { globalThis.fetch = original; }
});
test('instrucciones cubren las tres amenazas sin inventar puntos de evacuación', () => {
  for (const type of ['inundacion', 'deslizamiento', 'incendio_forestal']) assert.equal(familyGuidance({ tipo_amenaza: type, nivel_riesgo: 'CRITICO' }).length, 4);
  assert.match(familyGuidance(item)[0], /No cruces/);
});
test('analyzeFieldPhoto y transcribeFieldAudio validan contrato y degradan 503 sin bloquear campo', async () => {
  const original = globalThis.fetch;
  try {
    globalThis.fetch = async (url, init) => {
      if (url === '/api/campo/vision-analyze') {
        assert.equal(init?.method, 'POST');
        return Response.json({
          threat_type: 'inundacion',
          confidence: 0.88,
          exposure_count: { pedestrians: 2, vehicles: 1 },
          sensor_hash: 'sha256:xyz',
          signals: ['person_exposed'],
          inference_ms: 82,
          raw_media_discarded: true,
          source: 'yolo_edge',
        });
      }
      return Response.json({ text: 'Acceso bloqueado por agua en esquina.', source: 'qvac_whisper' });
    };
    const vision = await analyzeFieldPhoto('AAAA', 'ZI-01');
    assert.equal(vision.exposure_count.pedestrians, 2);
    assert.equal(vision.raw_media_discarded, true);
    const summary = formatVisionSummaryForNote(vision);
    assert.match(summary, /\[Visión Edge\] inundacion \(88%\)/);
    assert.match(summary, /Peatones: 2/);

    const voice = await transcribeFieldAudio('BBBB', 'audio/webm');
    assert.equal(voice.text, 'Acceso bloqueado por agua en esquina.');

    globalThis.fetch = async () => Response.json({ error: 'disabled' }, { status: 503 });
    await assert.rejects(analyzeFieldPhoto('AAAA', 'ZI-01'), /no está activo/i);
    await assert.rejects(transcribeFieldAudio('BBBB', 'audio/webm'), /no está activo/i);
  } finally {
    globalThis.fetch = original;
  }
});
