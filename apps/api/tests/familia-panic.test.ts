import assert from "node:assert/strict";
import test from "node:test";
import type { EmergencyService, EmergencyIncidentDto, FamiliaProfileDto } from "../src/application/emergency/emergency-service.js";
import {
  computeEmergencyPriority,
  computeHaversineKm,
  findNearestFireStation,
  validateLey1581RescueNote,
} from "../src/domain/emergency/triage.js";
import {
  FAMILIA_SESSION_COOKIE_NAME,
  hashPin,
  signFamiliaToken,
  verifyFamiliaToken,
  verifyPin,
} from "../src/infrastructure/auth/familiaSession.js";
import { createEmergencyRoutes } from "../src/interfaces/routes/emergency.js";
import { createFamiliaRoutes } from "../src/interfaces/routes/familia.js";

function createStubProfile(overrides: Partial<FamiliaProfileDto> = {}): FamiliaProfileDto {
  return {
    ficha_codigo: "FAM-Z1-ABC123",
    id_hogar: "HOG-FAM-001",
    id_inmueble: "INM-FAM-001",
    id_zona: "Z1",
    nombre_zona: "Zona Norte",
    localidad: "Norte - Centro Historico",
    barrio: "Montecristo",
    direccion_aprox: "Cra 55 # 52-10",
    latitud: 10.9946,
    longitud: -74.7895,
    tipo_amenaza: "inundacion",
    nivel_riesgo: "ALTO",
    medida_recomendada: "MITIGAR",
    num_personas: 4,
    menores_5: 1,
    adultos_mayores: 1,
    personas_discapacidad: 0,
    movilidad_reducida: 1,
    requiere_apoyo_medico: true,
    mascotas: 1,
    notas_rescate: "Adulto mayor en primer piso",
    acepta_notificaciones: true,
    canal_contacto_preferido: "WhatsApp",
    habeas_data_accepted_at: "2026-12-10T18:00:00.000Z",
    ...overrides,
  };
}

function createStubIncident(overrides: Partial<EmergencyIncidentDto> = {}): EmergencyIncidentDto {
  return {
    id: "EMG-TEST-001",
    threat_type: "inundacion",
    source: "visitante_publico",
    ficha_codigo: null,
    id_inmueble: null,
    id_zona: "Z1",
    barrio: "Rebolo",
    latitude: 10.975,
    longitude: -74.775,
    priority_score: 42,
    priority_level: "MEDIA",
    priority_factors: ["Urgencia base por inundacion (+32)"],
    household_snapshot: null,
    nearest_fire_station: {
      nombre: "Estación la 17",
      distancia_km: 0.03,
      latitud: 10.975000371024718,
      longitud: -74.77470458758059,
    },
    corroborated: false,
    status: "open",
    dispatch_channel: null,
    dispatch_message_id: null,
    dispatched_by: null,
    dispatched_at: null,
    resolved_by: null,
    resolved_at: null,
    created_at: "2026-12-10T19:00:00.000Z",
    ...overrides,
  };
}

function createMockService(
  overrides: Partial<EmergencyService> = {},
): EmergencyService {
  return {
    async activateExistingFicha() {
      return createStubProfile();
    },
    async registerNewFamilia() {
      return createStubProfile();
    },
    async loginFamilia() {
      return createStubProfile();
    },
    async getFamiliaProfile() {
      return createStubProfile();
    },
    async updateFamiliaProfile() {
      return createStubProfile();
    },
    async createPanicIncident() {
      return createStubIncident();
    },
    async listEmergencyIncidents() {
      return [createStubIncident()];
    },
    async updateEmergencyIncidentStatus() {
      return createStubIncident({ status: "dispatched" });
    },
    ...overrides,
  };
}

test("hashPin y verifyPin validan formato 4..8 digitos y verificacion scrypt con sal", () => {
  const hash = hashPin("4829");
  assert.ok(hash.startsWith("scrypt$"));
  assert.equal(hash.split("$").length, 3);

  assert.equal(verifyPin("4829", hash), true);
  assert.equal(verifyPin("4820", hash), false);
  assert.equal(verifyPin("48290", hash), false);
  assert.equal(verifyPin("abcd", hash), false);

  const hash8 = hashPin("12345678");
  assert.equal(verifyPin("12345678", hash8), true);

  assert.throws(() => hashPin("123"), /4 y 8 digitos/);
  assert.throws(() => hashPin("123456789"), /4 y 8 digitos/);
  assert.throws(() => hashPin("12a4"), /4 y 8 digitos/);
});

test("signFamiliaToken y verifyFamiliaToken firman, verifican y rechazan manipulacion o expiracion", () => {
  const token = signFamiliaToken(
    { ficha_codigo: "FAM-Z1-001", id_hogar: "HOG-001" },
    "test-secret-key",
  );
  const decoded = verifyFamiliaToken(token, "test-secret-key");
  assert.ok(decoded);
  assert.equal(decoded.ficha_codigo, "FAM-Z1-001");
  assert.equal(decoded.id_hogar, "HOG-001");
  assert.ok(decoded.exp > decoded.iat);

  assert.equal(verifyFamiliaToken(token, "wrong-secret"), null);

  const [payloadPart, sigPart] = token.split(".");
  const tamperedPayload = Buffer.from(
    JSON.stringify({
      ficha_codigo: "FAM-Z9-HACK",
      id_hogar: "HOG-001",
      iat: 1,
      exp: 9999999999,
    }),
    "utf8",
  ).toString("base64url");
  assert.equal(
    verifyFamiliaToken(`${tamperedPayload}.${sigPart}`, "test-secret-key"),
    null,
  );
  assert.equal(
    verifyFamiliaToken(`${payloadPart}.invalidSig`, "test-secret-key"),
    null,
  );

  const expiredToken = signFamiliaToken(
    {
      ficha_codigo: "FAM-Z1-001",
      id_hogar: "HOG-001",
      exp: Math.floor(Date.now() / 1000) - 60,
    },
    "test-secret-key",
  );
  assert.equal(verifyFamiliaToken(expiredToken, "test-secret-key"), null);
});

test("findNearestFireStation consulta bomberos.geojson real y calcula distancia Haversine", async () => {
  const distSame = computeHaversineKm(10.9946, -74.7895, 10.9946, -74.7895);
  assert.equal(distSame, 0);

  const nearCentral = await findNearestFireStation(10.9946, -74.7895);
  assert.equal(nearCentral.nombre, "Estación Central");
  assert.ok(nearCentral.distancia_km < 0.1);

  const near17 = await findNearestFireStation(10.975, -74.775);
  assert.equal(near17.nombre, "Estación la 17");
  assert.ok(near17.distancia_km < 0.2);

  const nearCiudadela = await findNearestFireStation(10.938, -74.801);
  assert.equal(nearCiudadela.nombre, "Estación Ciudadela");
  assert.ok(nearCiudadela.distancia_km < 0.2);
});

test("computeEmergencyPriority prioriza incendio con familia vulnerable sobre inundacion de visitante", () => {
  const fireVulnerable = computeEmergencyPriority({
    threatType: "incendio",
    adultos_mayores: 1,
    menores_5: 1,
    personas_discapacidad: 1,
    movilidad_reducida: 1,
    requiere_apoyo_medico: true,
    territorialRiskLevel: "CRITICO",
    corroborated: true,
    verifiedFamilia: true,
  });

  const floodVisitor = computeEmergencyPriority({
    threatType: "inundacion",
    territorialRiskLevel: "MODERADO",
    corroborated: false,
    verifiedFamilia: false,
  });

  assert.ok(fireVulnerable.priorityScore > floodVisitor.priorityScore);
  assert.equal(fireVulnerable.priorityLevel, "CRITICA");
  assert.ok(fireVulnerable.priorityScore <= 100);
  assert.ok(fireVulnerable.factors.length >= 5);

  assert.equal(floodVisitor.priorityScore, 37);
  assert.equal(floodVisitor.priorityLevel, "MEDIA");

  const landslideHigh = computeEmergencyPriority({
    threatType: "deslizamiento",
    adultos_mayores: 1,
    territorialRiskLevel: "ALTO",
    verifiedFamilia: true,
  });
  assert.equal(landslideHigh.priorityLevel, "ALTA");
  assert.equal(landslideHigh.priorityScore, 57);
});

test("validateLey1581RescueNote limpia texto valido y bloquea cedulas o telefonos", () => {
  assert.equal(validateLey1581RescueNote(null), null);
  assert.equal(validateLey1581RescueNote("   "), null);

  const clean = validateLey1581RescueNote(
    "  Adulto mayor con oxigeno en primer piso, puerta azul  ",
  );
  assert.equal(clean, "Adulto mayor con oxigeno en primer piso, puerta azul");

  const longNote = "a".repeat(280);
  const clamped = validateLey1581RescueNote(longNote);
  assert.equal(clamped?.length, 240);

  assert.throws(
    () => validateLey1581RescueNote("Llamar al 3001234567 en la esquina"),
    /Ley 1581/,
  );
  assert.throws(
    () => validateLey1581RescueNote("Persona cc 10452345 atrapada"),
    /Ley 1581/,
  );
  assert.throws(
    () => validateLey1581RescueNote("Cedula: 1045678 del titular"),
    /Ley 1581/,
  );
  assert.throws(
    () => validateLey1581RescueNote("Documento 1.045.678.901 en puerta"),
    /Ley 1581/,
  );
});

test("POST /api/public/emergency/panic exige confirmacion (400) y crea incidente (201)", async () => {
  let capturedFicha: string | null | undefined;
  const app = createEmergencyRoutes(
    createMockService({
      async createPanicIncident(input) {
        capturedFicha = input.ficha_codigo;
        return createStubIncident({
          threat_type: input.threat_type,
          ficha_codigo: input.ficha_codigo ?? null,
          source: input.ficha_codigo ? "familia_registrada" : "visitante_publico",
          priority_score: input.ficha_codigo ? 82 : 42,
          priority_level: input.ficha_codigo ? "CRITICA" : "MEDIA",
        });
      },
    }),
  );

  const unconfirmedRes = await app.request("/api/public/emergency/panic", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      threat_type: "incendio",
      confirmed: false,
      latitude: 10.99,
      longitude: -74.79,
    }),
  });
  assert.equal(unconfirmedRes.status, 400);

  // Visitor cannot spoof ficha_codigo without signed Familia cookie
  const visitorRes = await app.request("/api/public/emergency/panic", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      threat_type: "inundacion",
      confirmed: true,
      ficha_codigo: "FAM-SPOOFED",
      latitude: 10.975,
      longitude: -74.775,
    }),
  });
  assert.equal(visitorRes.status, 201);
  assert.equal(capturedFicha, null);
  const visitorJson = (await visitorRes.json()) as { incident: EmergencyIncidentDto };
  assert.equal(visitorJson.incident.source, "visitante_publico");

  // Signed Familia cookie sets ficha_codigo authentically
  const cookieToken = signFamiliaToken({
    ficha_codigo: "FAM-Z1-ABC123",
    id_hogar: "HOG-FAM-001",
  });
  const familiaRes = await app.request("/api/public/emergency/panic", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Cookie: `${FAMILIA_SESSION_COOKIE_NAME}=${cookieToken}`,
    },
    body: JSON.stringify({
      threat_type: "incendio",
      confirmed: true,
    }),
  });
  assert.equal(familiaRes.status, 201);
  assert.equal(capturedFicha, "FAM-Z1-ABC123");
});

test("GET /api/gestion/emergencies y PATCH rechazan peticiones no autenticadas con 401", async () => {
  const app = createEmergencyRoutes(createMockService());

  const listRes = await app.request("/api/gestion/emergencies");
  assert.equal(listRes.status, 401);

  const patchRes = await app.request("/api/gestion/emergencies/EMG-TEST-001", {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ status: "dispatched" }),
  });
  assert.equal(patchRes.status, 401);
});

test("Rutas de Familia emiten cookie HttpOnly en login y protegen /api/familia/me", async () => {
  const app = createFamiliaRoutes(createMockService());

  const unauthMe = await app.request("/api/familia/me");
  assert.equal(unauthMe.status, 401);

  const loginRes = await app.request("/api/familia/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ficha_codigo: "FAM-Z1-ABC123", pin: "4829" }),
  });
  assert.equal(loginRes.status, 200);
  const setCookieHeader = loginRes.headers.get("set-cookie") ?? "";
  assert.ok(setCookieHeader.includes(`${FAMILIA_SESSION_COOKIE_NAME}=`));
  assert.ok(setCookieHeader.toLowerCase().includes("httponly"));

  const cookiePair = setCookieHeader.split(";")[0];
  const meRes = await app.request("/api/familia/me", {
    headers: { Cookie: cookiePair },
  });
  assert.equal(meRes.status, 200);
  const meBody = (await meRes.json()) as { familia: FamiliaProfileDto };
  assert.equal(meBody.familia.ficha_codigo, "FAM-Z1-ABC123");
});
