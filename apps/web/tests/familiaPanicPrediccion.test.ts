import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import {
  activateFamilia,
  getFamiliaMe,
  loginFamilia,
  logoutFamilia,
  registerFamilia,
  triggerPublicPanic,
  updateFamiliaMe,
} from "../src/features/familia/familiaApi.ts";
import { fetchCompromisedZones } from "../src/features/prediccion/prediccionApi.ts";
import { normalizePathname } from "../src/components/layout/navigation.ts";
import { getPostLoginRoute } from "../src/features/auth/authHelpers.ts";
import { ApiError } from "../src/lib/api.ts";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const WEB_ROOT = path.resolve(__dirname, "..");

const CREATED_UI_API_FILES = [
  "src/features/familia/familiaApi.ts",
  "src/features/familia/FamiliaPage.tsx",
  "src/features/familia/FamiliaPortalPanel.tsx",
  "src/features/familia/PublicPanicBar.tsx",
  "src/features/prediccion/prediccionApi.ts",
  "src/features/prediccion/PrediccionPage.tsx",
  "src/features/gestion/components/EmergencyTriagePanel.tsx",
];

describe("Stage 1 Familia PIN, Panic & Prediccion API + MIV Zero-Emoji Guard", () => {
  it("envía payloads exactos para login, activate, register, me, patch y logout de familia", async () => {
    const calls: Array<{ url: string; method: string; body: unknown }> = [];
    const originalFetch = globalThis.fetch;

    const sampleProfile = {
      ficha_codigo: "FICHA-ZD01-0099",
      id_zona: "ZD-01",
      nombre_zona: "Ladera Campo Alegre",
      barrio: "Campo Alegre",
      localidad: "Norte-Centro Histórico",
      direccion_aprox: "Cra 42 # 84-10",
      tipo_amenaza: "deslizamiento",
      num_personas: 4,
      menores_5: 1,
      adultos_mayores: 1,
      personas_discapacidad: 0,
      movilidad_reducida: 1,
      requiere_apoyo_medico: true,
      mascotas: 1,
      notas_rescate: "Acceso por escalera lateral",
      acepta_notificaciones: true,
      canal_contacto_preferido: "WhatsApp",
    };

    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const method = init?.method ?? "GET";
      const parsedBody = init?.body ? JSON.parse(String(init.body)) : null;
      calls.push({ url, method, body: parsedBody });

      if (url === "/api/familia/logout" && method === "POST") {
        return new Response(JSON.stringify({ ok: true }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }

      return new Response(JSON.stringify(sampleProfile), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }) as typeof fetch;

    try {
      const logged = await loginFamilia({
        ficha_codigo: "FICHA-ZD01-0099",
        pin: "4829",
      });
      assert.equal(logged.ficha_codigo, "FICHA-ZD01-0099");

      const activated = await activateFamilia({
        ficha_codigo: "FICHA-ZD01-0099",
        pin: "4829",
        habeas_data_accepted: true,
      });
      assert.equal(activated.id_zona, "ZD-01");

      const registered = await registerFamilia({
        pin: "4829",
        habeas_data_accepted: true,
        id_zona: "ZD-01",
        barrio: "Campo Alegre",
        direccion_aprox: "Cra 42 # 84-10",
        latitude: 10.9981,
        longitude: -74.8195,
        num_personas: 4,
        menores_5: 1,
        adultos_mayores: 1,
        personas_discapacidad: 0,
        movilidad_reducida: 1,
        requiere_apoyo_medico: true,
        mascotas: 1,
        notas_rescate: "Acceso por escalera lateral",
        acepta_notificaciones: true,
        canal_contacto_preferido: "WhatsApp",
      });
      assert.equal(registered.requiere_apoyo_medico, true);

      const me = await getFamiliaMe();
      assert.equal(me.num_personas, 4);

      const updated = await updateFamiliaMe({
        num_personas: 5,
        menores_5: 1,
        adultos_mayores: 2,
        personas_discapacidad: 0,
        movilidad_reducida: 1,
        requiere_apoyo_medico: true,
        mascotas: 2,
        notas_rescate: "Segundo piso",
        acepta_notificaciones: true,
        canal_contacto_preferido: "SMS",
      });
      assert.equal(updated.ficha_codigo, "FICHA-ZD01-0099");

      const out = await logoutFamilia();
      assert.equal(out.ok, true);

      assert.equal(calls.length, 6);
      assert.deepEqual(calls[0], {
        url: "/api/familia/login",
        method: "POST",
        body: { ficha_codigo: "FICHA-ZD01-0099", pin: "4829" },
      });
      assert.deepEqual(calls[1], {
        url: "/api/familia/activate",
        method: "POST",
        body: {
          ficha_codigo: "FICHA-ZD01-0099",
          pin: "4829",
          habeas_data_accepted: true,
        },
      });
      assert.equal(calls[2]?.url, "/api/familia/register");
      assert.equal(calls[2]?.method, "POST");
      assert.equal(
        (calls[2]?.body as { habeas_data_accepted?: boolean })
          .habeas_data_accepted,
        true,
      );
      assert.equal(calls[3]?.url, "/api/familia/me");
      assert.equal(calls[3]?.method, "GET");
      assert.equal(calls[4]?.url, "/api/familia/me");
      assert.equal(calls[4]?.method, "PATCH");
      assert.equal(calls[5]?.url, "/api/familia/logout");
      assert.equal(calls[5]?.method, "POST");
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it("envía payload exacto de pánico público y normaliza respuesta de triaje", async () => {
    const calls: Array<{ url: string; method: string; body: unknown }> = [];
    const originalFetch = globalThis.fetch;

    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      calls.push({
        url: String(input),
        method: init?.method ?? "GET",
        body: init?.body ? JSON.parse(String(init.body)) : null,
      });
      return new Response(
        JSON.stringify({
          id: "EMG-2026-0041",
          threat_type: "inundacion",
          source: "familia_pin",
          id_zona: "ZI-01",
          barrio: "San Isidro",
          priority_score: 92,
          priority_level: "CRITICA",
          priority_factors: ["Adulto mayor", "Apoyo médico"],
          nearest_fire_station: {
            nombre: "Estación Central",
            distancia_km: 2.34,
          },
          dispatch_channel: "WhatsApp",
          notification_status: "ENVIADO",
          status: "open",
        }),
        { status: 201, headers: { "Content-Type": "application/json" } },
      );
    }) as typeof fetch;

    try {
      const res = await triggerPublicPanic({
        threat_type: "inundacion",
        confirmed: true,
        ficha_codigo: "FICHA-ZI01-0010",
        latitude: 10.972,
        longitude: -74.791,
        id_zona: "ZI-01",
        note: "Nivel de agua subiendo",
      });

      assert.equal(res.folio, "EMG-2026-0041");
      assert.equal(res.priority_score, 92);
      assert.equal(res.priority_level, "CRITICA");
      assert.equal(res.nearest_fire_station?.nombre, "Estación Central");
      assert.equal(res.nearest_fire_station?.distancia_km, 2.34);

      assert.deepEqual(calls[0], {
        url: "/api/public/emergency/panic",
        method: "POST",
        body: {
          threat_type: "inundacion",
          confirmed: true,
          ficha_codigo: "FICHA-ZI01-0010",
          latitude: 10.972,
          longitude: -74.791,
          id_zona: "ZI-01",
          note: "Nivel de agua subiendo",
        },
      });
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it("propaga errores reales 400/401/503 en familiaApi sin usar datos simulados", async () => {
    const originalFetch = globalThis.fetch;

    for (const [status, msg] of [
      [400, "PIN debe tener entre 4 y 8 dígitos."],
      [401, "Código de ficha o PIN incorrecto."],
      [503, "Servicio de emergencias temporalmente no disponible."],
    ] as const) {
      globalThis.fetch = (async () =>
        new Response(JSON.stringify({ error: msg }), {
          status,
          headers: { "Content-Type": "application/json" },
        })) as typeof fetch;

      try {
        await assert.rejects(
          () => loginFamilia({ ficha_codigo: "FICHA-1", pin: "1234" }),
          (err: unknown) => {
            assert.ok(err instanceof ApiError);
            assert.equal(err.status, status);
            assert.equal(err.message, msg);
            return true;
          },
        );
      } finally {
        globalThis.fetch = originalFetch;
      }
    }
  });

  it("consulta GET /api/public/compromised-zones y propaga errores 503 sin mock fallback", async () => {
    const originalFetch = globalThis.fetch;

    globalThis.fetch = (async (input: RequestInfo | URL) => {
      assert.equal(String(input), "/api/public/compromised-zones");
      return new Response(
        JSON.stringify({
          generated_at: "2026-12-10T19:00:00Z",
          weather: {
            status: "ok",
            source: "Open-Meteo",
            horizon_hours: 6,
            max_precipitation_mm_h: 18.4,
            total_precipitation_6h_mm: 42.6,
            hourly: [
              {
                time: "2026-12-10T20:00:00Z",
                precipitation_mm: 18.4,
                precipitation_probability: 85,
              },
            ],
          },
          zones: [
            {
              id_zona: "ZD-01",
              nombre_zona: "Ladera Campo Alegre",
              localidad: "Norte-Centro Histórico",
              tipo_amenaza: "deslizamiento",
              barrios: ["Campo Alegre"],
              compromise_score: 88,
              level: "CRITICO",
              factors: ["Saturación de suelo", "Lluvia 6h > umbral"],
              nearest_fire_station: {
                nombre: "Estación Central",
                distancia_km: 2.1,
              },
              planes_comunitarios: [
                {
                  barrio: "Campo Alegre",
                  puntos_de_encuentro: "Parque principal Cra 42",
                },
              ],
            },
          ],
          barrios: [
            {
              barrio: "Campo Alegre",
              localidad: "Norte-Centro Histórico",
              id_zona: "ZD-01",
              compromise_score: 88,
              level: "CRITICO",
              factors: ["Pendiente alta"],
              nearest_fire_station: {
                nombre: "Estación Central",
                distancia_km: 2.1,
              },
              planes_comunitarios: [
                {
                  barrio: "Campo Alegre",
                  puntos_de_encuentro: "Parque principal Cra 42",
                },
              ],
            },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    }) as typeof fetch;

    try {
      const result = await fetchCompromisedZones();
      assert.equal(result.weather?.total_precipitation_6h_mm, 42.6);
      assert.equal(result.zones.length, 1);
      assert.equal(result.zones[0]?.level, "CRITICO");
      assert.equal(result.barrios[0]?.barrio, "Campo Alegre");
      assert.equal(
        result.zones[0]?.planes_comunitarios[0]?.puntos_de_encuentro,
        "Parque principal Cra 42",
      );
    } finally {
      globalThis.fetch = originalFetch;
    }

    // Verifica compatibilidad con esquema real del backend (forecast, compromise_level, drivers, community_plan)
    globalThis.fetch = (async () =>
      new Response(
        JSON.stringify({
          generated_at: "2026-12-10T19:05:00Z",
          origin: "datos-abiertos+open-meteo",
          forecast_status: "available",
          methodology: "Puntaje territorial integrado",
          sources: [
            {
              id: "planes_comunitarios",
              title: "Planes Comunitarios",
              origin: "datos.gov.co",
              url: "https://www.datos.gov.co/",
              records: 40,
              status: "available",
            },
          ],
          forecast: {
            status: "available",
            source: "Open-Meteo",
            max_probability_6h: 72,
            max_mm_6h: 11.5,
          },
          zones: [
            {
              id_zona: "ZI-01",
              nombre_zona: "Inundación San Isidro",
              tipo_amenaza: "inundacion",
              localidad: "Suroriente",
              compromise_score: 79,
              compromise_level: "alto",
              open_data_context: {
                matched_barrios: ["San Isidro"],
                arroyos_count: 3,
                community_plans_count: 1,
              },
              nearest_fire_station: {
                nombre: "Estación la 17",
                distancia_km: 1.9,
              },
              drivers: ["Arroyos sin canalizar", "Pronóstico Open-Meteo 11.5 mm"],
            },
          ],
          barrios: [
            {
              nombre: "San Isidro",
              localidad: "Suroriente",
              compromise_score: 79,
              compromise_level: "alto",
              community_plan: {
                has_plan: true,
                titulo: "Plan San Isidro",
                puntos_de_encuentro: "Cancha San Isidro",
                rutas_de_evacuacion: "Cra 21 hacia Cll 47",
              },
              nearest_fire_station: {
                nombre: "Estación la 17",
                distancia_km: 1.9,
              },
              drivers: ["Arroyo cercano"],
            },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      )) as typeof fetch;

    try {
      const backendMapped = await fetchCompromisedZones();
      assert.equal(backendMapped.weather?.status, "ok");
      assert.equal(backendMapped.weather?.max_precipitation_mm_h, 11.5);
      assert.equal(backendMapped.weather?.max_probability_pct, 72);
      assert.equal(backendMapped.zones[0]?.level, "ALTO");
      assert.deepEqual(backendMapped.zones[0]?.barrios, ["San Isidro"]);
      assert.equal(
        backendMapped.zones[0]?.planes_comunitarios[0]?.puntos_de_encuentro,
        "Cancha San Isidro",
      );
      assert.equal(backendMapped.barrios[0]?.barrio, "San Isidro");
      assert.equal(backendMapped.sources[0]?.origin, "datos.gov.co");
    } finally {
      globalThis.fetch = originalFetch;
    }

    globalThis.fetch = (async () =>
      new Response(JSON.stringify({ error: "Open-Meteo sin conexión" }), {
        status: 503,
        headers: { "Content-Type": "application/json" },
      })) as typeof fetch;

    try {
      await assert.rejects(
        () => fetchCompromisedZones(),
        (err: unknown) => {
          assert.ok(err instanceof ApiError);
          assert.equal(err.status, 503);
          assert.equal(err.message, "Open-Meteo sin conexión");
          return true;
        },
      );
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it("separa /familia y /ficha en navegación y redirige rol familia a /familia", () => {
    assert.equal(normalizePathname("/familia"), "/familia");
    assert.equal(normalizePathname("/ficha"), "/ficha");
    assert.equal(getPostLoginRoute("familia"), "/familia");
  });

  it("garantiza cero emojis Unicode en los archivos nuevos de UI y API", () => {
    const emojiPattern = /\p{Extended_Pictographic}|[\u2600-\u27BF\uFE0F]/u;

    for (const relPath of CREATED_UI_API_FILES) {
      const fullPath = path.join(WEB_ROOT, relPath);
      const source = readFileSync(fullPath, "utf8");
      const match = source.match(emojiPattern);
      assert.equal(
        match,
        null,
        `Se detectó un emoji o símbolo prohibido en ${relPath}: ${match?.[0] ?? ""}`,
      );
    }
  });
});
