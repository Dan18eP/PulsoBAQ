# Guía de Implementación: Monorepo, Datos Verificados, Contratos y Flujo End-to-End

**Proyecto:** Pulso Barranquilla Previene (`PulsoBQ`)  
**Documento Complementario a:** [arquitectura-tether-caribe-hack-2026.md](./arquitectura-tether-caribe-hack-2026.md)  
**Última actualización:** 08 de diciembre de 2026 (con endpoints y entorno verificados en vivo)  

---

## 1. Arquitectura de Roles y Circuito Cerrado (End-to-End)

La plataforma web se divide en **dos experiencias reales** conectadas en tiempo real:

### 1.1 Vista Ciudadano / Vigía / Comercio (`/vigia` — Mobile-First / PWA en Android real)
* **Identidad y Billetera (`device_uuid`):** Muestra el UUID del dispositivo, su `wallet_address` receptora en testnet EVM (`@tetherto/wdk-wallet-evm`), historial de eventos (`PENDING`, `DEDUPLICATED`, `PAID`) y saldo en USD₮.
* **Captura Real:**
  * *Modo Cámara / Vigía:* Captura en vivo o envío de evidencia (foto/clip) desde el teléfono hacia el worker de análisis.
  * *Reporte Ciudadano Rápido:* Foto + nota/voz + geolocalización para eventos como grietas en laderas o humo en lotes.
* **Escudo Preventivo Personal:** Indica el nivel de riesgo de la ubicación actual y recibe alertas geolocalizadas emitidas por la Alcaldía cuando una zona entra en alerta o plan de cierre/evacuación.

### 1.2 Vista Alcaldía / Gestión del Riesgo (`/alcaldia` — Desktop Centro de Comando)
* **Gemelo Digital 2.5D Satelital:** Mapa MapLibre con imagen satelital debajo de las extrusiones 2.5D, selector de las 3 amenazas (**Inundación**, **Deslizamiento**, **Incendio**) y predios coloreados según puntaje `0–100`.
* **Motor Explicable (0–100) + Plan por Zona:** Desglose de variables ($A_{\text{dinámica}}$, $V_{\text{física}}$, $V_{\text{social}}$), ranking priorizado de zonas (`#1, #2, #3...`), medida oficial asignada (**Mitigar**, **Reubicar**, **Vigilar**, **Comunicar**), justificación explicable (*"por qué"*) y simulador **Antes vs. Después** (por zona, por fase 48h/estructural o plan completo).
* **Mesa de Triaje y Telemetría en Vivo:** Reúne los streams de cámaras (`vision_worker.py`) y los reportes entrantes desde `/vigia` con evidencia, nivel de confianza y estado de consenso.
* **Consola de Despliegue y Tesorería WDK:** Envío de alertas + rutas de evacuación (`9hmq-wa9y`) hacia `/vigia` y ejecución del **Corte Horario USD₮** en lote por `device_uuid`.

### 1.3 Flujo del Circuito Cerrado (5 Pasos Integrados)
1. **Datos Base + Detección/Predicción (`/vigia`, CCTV, MiCiudad y Open-Meteo → Backend):** Se carga la línea base de amenaza, inmuebles y hogares; el clima en vivo ajusta deltas de amenaza y los nodos `/vigia` o cámaras (`vision_worker.py`) envían detecciones firmadas con `device_uuid`, coordenadas, `sensor_hash` y exposición.
2. **Validación y Puntaje 0–100 (`apps/api` → `/alcaldia`):** El backend aplica deduplicación espacio-temporal, consenso multi-nodo, registra el crédito `PENDING` y recalcula el puntaje explicable `0–100` de cada inmueble en el Gemelo Digital 2.5D.
3. **Plan por Zona (`apps/api` → `/alcaldia`):** El motor agrupa los predios por subzona/barrio, ordena la intervención (`#1, #2, #3...`), asigna la medida (**Mitigar**, **Reubicar**, **Vigilar**, **Comunicar**) y explica el porqué con variables observables.
4. **Simulación Antes vs. Después (`/alcaldia`):** La Alcaldía simula ejecutar el plan (por zona, Fase 48h o completo); el motor aplica la matriz de reducción por componente ($\Delta A$, $\Delta V_{\text{física}}$, $\Delta V_{\text{social}}$), recolorea los edificios 2.5D en vivo y reporta exactamente cuántos inmuebles críticos bajan de nivel y cuántos hogares quedan protegidos.
5. **Despliegue en Campo y Liquidación Horaria (`/alcaldia` → `/vigia` + `@tetherto/wdk`):** Al aprobar medidas de **Comunicar** o **Vigilar**, se disparan alertas geolocalizadas con punto de encuentro y ruta de evacuación real (`9hmq-wa9y`) hacia `/vigia`, y al corte horario la tesorería WDK liquida en lote los saldos en USD₮ (`PAID` + `tx_hash`).

---

## 2. Estructura del Monorepo (`PulsoBQ`)

Organización para trabajar en paralelo sin colisiones entre frontend, backend, visión y datos:

```text
PulsoBQ/
├── apps/
│   ├── web/        # React + Vite + MapLibre GL JS (/alcaldia y /vigia + proxy Vite :5173)
│   ├── api/        # Backend Node.js/TypeScript (WebSockets, motor 0–100, ledger.ts y Tether WDK)
│   └── vision/     # Worker Python FastAPI (:8090) con YOLOv8n + ByteTrack + detección ambiental
├── scripts/        # Scripts Python (requests + shapely) para ingesta y cruce GIS desde MiCiudad
├── data/           # GeoJSON piloto cacheados en local (arroyos, amenazas, bomberos, predios)
└── docs/           # Arquitectura, contratos y guías operativas
```

---

## 3. Cobertura Técnica de las 3 Amenazas y Acciones por Medida

### 3.1 Señales en Borde y Cruce GIS
| Amenaza | Señal de Visión / Vigía | Cruce en Motor de Riesgo | Medida Dominante en Crisis |
| :--- | :--- | :--- | :--- |
| **Inundación por desbordamiento** | **Exposición (`YOLOv8n + ByteTrack`):** conteo de autos, motos, buses y peatones frente al cauce + espejo de agua / flujo detenido (OpenCV) + cota de ribera. | Capa oficial de `Arroyos` + `Amenaza por inundación` + exposición vial/peatonal en vivo. | **Vigilar / Mitigar** |
| **Incendio de cobertura vegetal** | **Detector ligero humo/fuego (OpenCV HSV/YCrCb):** columna de humo o llama en lote baldío + presencia cercana. | `Bosques urbanos` / lotes baldíos + viviendas colindantes + distancia a `Estaciones de bomberos`. | **Mitigar / Comunicar** |
| **Deslizamiento en laderas** | **Reporte multimodal desde `/vigia`:** fotografía de grieta, muro cedido o escorrentía en ladera + umbral de lluvia/saturación (`soil_moisture`). | `Amenaza por remoción en masa` + `Concentración de informalidad` en Suroccidente. | **Reubicar / Mitigar** |

### 3.2 Qué significa cada Medida Oficial por Amenaza (Catálogo de Intervención)
| Medida | Inundación / Arroyos | Deslizamiento en Laderas | Incendio de Cobertura Vegetal |
| :--- | :--- | :--- | :--- |
| **MITIGAR** *(Estructural / Física)* | Destape y limpieza de rejillas/cauces, sacos de contención temporales, canalización prioritaria y drenaje pluvial. | Drenaje subsuperficial de escorrentía, contención/estabilización de taludes e impermeabilización de grietas. | Creación de franjas cortafuego perimetrales, poda/limpieza de biomasa seca y despacho preventivo desde estación de bomberos más cercana. |
| **REUBICAR** *(Estructural / Social)* | Reasentamiento temporal o definitivo de viviendas en ronda hidráulica directa o cota de inundación severa (`> 1.5 m`). | Evacuación y reubicación prioritaria de hogares sobre talud inestable crítico sin viabilidad de obra segura. | Retiro preventivo de estructuras ligeras colindantes sin acceso de emergencia dentro del polígono forestal. |
| **VIGILAR** *(Operativa 48h)* | Monitoreo continuo en cámaras/`/vigia` de cota de arroyo y ribera (`CRECIDA_RIBERA`), más cierre vial preventivo ante flujo expuesto. | Patrullaje comunitario en `/vigia` para registro fotográfico de nuevas grietas y seguimiento de saturación de suelo en lluvias. | Vigilancia térmica/visual en horarios de brisa fuerte (`alisios`) y calor pico con incentivos USD₮ en geocerca. |
| **COMUNICAR** *(Operativa 48h)* | Alerta geolocalizada en `/vigia` a conductores y hogares con puntos de encuentro y rutas seguras (`9hmq-wa9y`). | Protocolo puerta a puerta y alerta temprana de evacuación preventiva hacia albergues/puntos de encuentro del barrio. | Alerta vecinal de prohibición de quemas, reporte inmediato en `/vigia` y ruta de salida libre de humo. |

### 3.3 Árbol de Decisión Transparente (`assignMeasure`)
1. **`REUBICAR`:** Si `amenaza >= 80` AND (`en_ronda_hidrica` OR `talud_critico_informal`) AND `vuln_fisica >= 75`.
2. **`MITIGAR`:** Si `score >= 70` AND la zona es intervenible físicamente (cauce obstruido, ladera estabilizable o lote vegetal cercano a viviendas/bomberos).
3. **`VIGILAR`:** Si `score >= 50` AND hay alta exposición dinámica (`exposicion_vial_peatonal` o sensibilidad climática de arroyo/ribera/lote).
4. **`COMUNICAR`:** Medida base en zonas moderadas (`40–69`) y medida complementaria obligatoria en toda zona priorizada (`#1..#N`) con planes comunitarios (`9hmq-wa9y`).

---

## 4. Fuentes de Datos Verificadas en Vivo (`miciudad.barranquilla.gov.co`)

Pruebas ejecutadas el **08/12/2026** confirmaron qué servidores responden correctamente en `f=geojson&outSR=4326` y cuáles deben descartarse.

### 4.1 Fuentes Descartadas
* **`geopendata.barranquilla.gov.co` (`MapServer/3`, `4`, `5`):** Devuelve `ArcGIS error 400: Failed to execute query.` en las consultas `/query`. **No usar.**
* **`overpass-api.de` / `overpass.kumi.systems`:** Fallaron durante la prueba (`502` / respuesta inválida). **No necesarios**, porque MiCiudad ya expone los arroyos oficiales.

### 4.2 Endpoints Oficiales Verificados en MiCiudad
Base URL: `https://miciudad.barranquilla.gov.co/gis/rest/services/`

| Capa | Endpoint (`.../MapServer/<id>`) | Geometría | Registros Totales | Campos Clave Verificados |
| :--- | :--- | :--- | ---: | :--- |
| **Construcción (2.5D)** | `catastro/datosabiertos/MapServer/310` | `Polygon` | `298,817` | `total_pisos`, `altura_total_construccion`, `tipo_construccion`, `tipo_dominio` |
| **Unidad Construcción** | `catastro/datosabiertos/MapServer/305` | `Polygon` | — | `altura`, `planta_ubicacion`, `tipo_planta` |
| **Terreno y Manzana** | `catastro/datosabiertos/MapServer/315` y `320` | `Polygon` | — | `codigo`, `globalid`, `st_area(shape)` |
| **Informalidad** | `catastro/concentracioninformalidad/MapServer/1` | `Point` | `101,908` | `condicion_predio` (`"Informal"`), `tipo` (`"Posesion"`) |
| **Amenaza Inundación** | `riesgos/amenazas/MapServer/1` | `Polygon` | `2,301` | `profundidad` (ej. `"1,5 - 3 metros"`), `niveldeamenaza`, `clase_suelo` |
| **Amenaza Remoción en Masa** | `riesgos/amenazas/MapServer/2` | `Polygon` | `10,474` | `niveldeamenaza` (ej. `"Media"`), `clase_suelo` |
| **Áreas en Riesgo** | `riesgos/riesgos/MapServer/1` | `MultiPolygon` | — | `nivelderiesgo` |
| **Influencia de Arroyos** | `riesgos/influencia/MapServer/1` | `MultiPolygon` | — | `estado` (`"Sin influencia"`, etc.) |
| **Arroyos Oficiales** | `ambiente/hidrografia/MapServer/3` | `LineString` | `417` | `estado` (ej. `"No_canalizado"`), `cuenca` |
| **Cuerpos de Agua** | `ambiente/hidrografia/MapServer/2` | `Polygon` | — | `profundidad` |
| **Bosques Urbanos** | `ambiente/coberturaterrestre/MapServer/3` | `MultiPolygon` | — | Cobertura arbórea urbana |
| **Estaciones de Bomberos** | `riesgos/atencionemergencias/MapServer/1` | `Point` | `5` | `nombre`, `direccion`, `unidades`, `telefonos`, `nombre_barrio`, `localidad` |

### 4.3 Fuentes Complementarias Verificadas (`datos.gov.co`, GitHub y Clima)
* **Barrios POT:** `https://www.datos.gov.co/resource/qui6-qeux.geojson` (`MultiPolygon` con `nombre`, `localidad`, `pieza_urba`).
* **Manzanas Distrito:** `https://www.datos.gov.co/resource/ui69-dga8.geojson` (`MultiPolygon` con `barrio_cod`, `codigo`).
* **Planes Comunitarios de Gestión del Riesgo de Barranquilla:** `https://www.datos.gov.co/resource/9hmq-wa9y.json` (Oficina de Gestión del Riesgo distrital; incluye `barrio`, `localidad`, `fenomeno_natural`, `puntos_de_encuentro`, `rutas_de_evacuaci_n` y `acciones_para_la_reduccion`).
* **Historial de Emergencias UNGRD:** `2343-nuqp` y `rgre-6ak4` en `datos.gov.co` (registros históricos por municipio para calibración de frecuencias).
* **Repositorio comunitario:** `https://github.com/panchicore/barranquilla_geojson` (`BAQ_Neighborhood_Blocks`).
* **Clima y Humedad de Suelo en Vivo (Open-Meteo, sin API key):** `https://api.open-meteo.com/v1/forecast` (verificado en vivo con temperatura, humedad relativa, viento, lluvia acumulada `past_days=3`, `soil_moisture_0_to_1cm` y `soil_moisture_3_to_9cm`).

### 4.4 Estrategia de Ingesta y Cruce Espacial en Local
1. **No descargar `Construcción 310` ni `Informalidad` completos (`where=1=1` sin filtro):** Sumarían casi 300k polígonos innecesarios para el navegador.
2. **Filtro por Bounding Box + Paginación (`returnIdsOnly=true` + lotes de `500` `objectIds`):**
   * Descargar completas las capas livianas: **Arroyos (`417`)**, **Bomberos (`5`)** y **Amenaza Inundación (`2,301`)**.
   * Descargar **`Construcción 310`**, **`Remoción en masa 2`** e **`Informalidad`** filtrando con `geometry=<xmin,ymin,xmax,ymax>&geometryType=esriGeometryEnvelope&inSR=4326` sobre **2–3 cuadrantes piloto** (~1,500–3,000 predios en total en Suroccidente, tramo de arroyo y lotes/ribera).
   * El resto de la ciudad mantiene el contexto 2.5D con las extrusiones vectoriales de OpenFreeMap (`building-3d`).
3. **Cruce espacial con `shapely` puro (sin `geopandas` ni `pyproj`):**
   * En Windows (`Python 3.14.6`), `shapely 2.1.2` y `requests 2.34.2` ya están instalados (`geopandas` y `pyproj` no lo están).
   * Se calculan intersecciones con `amenazas/1` y `amenazas/2`, cercanía a `Arroyos` (factor métrico local para `lat ~ 10.98°N`: buffers de 20m / 50m), conteo de puntos de informalidad y distancia a la estación de bomberos más cercana, usando `altura_total_construccion` o `total_pisos * 3.2` directamente de `Construcción 310`.

---

## 5. Contratos de Datos (Ledger + GeoJSON 2.5D)

### 5.1 Esquema del Circuito Cerrado (`ledger.ts`)
Se fija **una sola red EVM testnet** (vía `@tetherto/wdk-wallet-evm`) para simplificar gas y verificación en explorador de bloques:

```ts
export interface VigilanteNode {
  device_uuid: string;
  role: 'ciudadano' | 'conductor' | 'comercio_cctv';
  wallet_address: string;       // Dirección EVM receptora derivada por @tetherto/wdk
  pending_usdt: number;         // Saldo acumulado esperando corte horario
  paid_usdt: number;            // Total histórico liquidado
  last_tx_hash?: string;        // Último hash verificable en testnet EVM
}

export interface RiskEvent {
  event_id: string;
  device_uuid: string;
  threat_type: 'inundacion' | 'deslizamiento' | 'incendio';
  lat: number;
  lng: number;
  zone_id: string;              // Polígono / barrio afectado (ej. "suroccidente-ladera-04")
  confidence: number;           // 0.0 a 1.0 (YOLO/OpenCV o reporte validado)
  exposure_count: {
    pedestrians: number;
    vehicles: number;
  };
  sensor_hash: string;          // Hash criptográfico de evidencia/ventana de sensores
  evidence_url?: string;        // Imagen/frame temporal para inspección en /alcaldia
  reward_usdt: number;          // Ej. 0.15 USD₮
  status: 'PENDING' | 'DEDUPLICATED' | 'PAID';
  tx_hash?: string;             // Hash del lote horario que liquidó este evento
  timestamp: number;
}
```

* **Regla Anti-Spam / Deduplicación:** Si el mismo `device_uuid` reporta la misma `threat_type` a menos de **50 metros** y en los últimos **5 minutos**, se marca como `DEDUPLICATED` (suma confianza al evento original sin duplicar `pending_usdt`).
* **Regla de Consenso:** Si un segundo `device_uuid` distinto confirma el mismo evento en la misma zona, pasa a **Validado por Consenso** y escala automáticamente el riesgo en `/alcaldia`.

### 5.2 Contrato GeoJSON Estandarizado para Predios 2.5D (Propiedades Planas)
```json
{
  "type": "Feature",
  "id": 10452,
  "properties": {
    "predio_id": "BAQ-SO-10452",
    "zone_id": "la-manga-ladera",
    "barrio": "La Manga",
    "zona": "Suroccidente - Ladera",
    "altura": 6.4,
    "hogares": 2,
    "personas": 9,
    "vuln_fisica": 85,
    "vuln_social": 90,
    "base_inundacion": 45,
    "base_deslizamiento": 82,
    "base_incendio": 30,
    "en_ronda_hidrica": false,
    "talud_critico_informal": true,
    "medida_inundacion": "VIGILAR",
    "medida_deslizamiento": "REUBICAR",
    "medida_incendio": "COMUNICAR"
  },
  "geometry": { "type": "Polygon", "coordinates": [] }
}
```

* **Fórmula en tiempo real (Baseline sin intervención):**
  ```ts
  const amenazaBase = predio[`base_${activeThreat}`];
  const A_dinamica = Math.min(100, amenazaBase + climate.deltas[activeThreat] + liveCameraDelta);
  const finalRiskScore = Math.min(
    100,
    Math.round(
      0.45 * A_dinamica +
      0.30 * predio.vuln_fisica +
      0.25 * predio.vuln_social
    )
  );
  ```

### 5.3 Contrato de Plan por Zona y Simulación Antes vs. Después (`mitigation.ts`)

Cada medida actúa sobre los componentes reales del puntaje (en lugar de un descuento fijo), multiplicando el factor de reducción por componente:

```ts
export type OfficialMeasure = 'MITIGAR' | 'REUBICAR' | 'VIGILAR' | 'COMUNICAR';
export type RiskLevel = 'BAJO' | 'MODERADO' | 'ALTO' | 'CRITICO'; // 0-39, 40-69, 70-84, 85-100

// Factores de retención residual por componente (ej. 0.55 = reduce 45% ese componente)
export const MEASURE_RESIDUAL_FACTORS: Record<
  OfficialMeasure,
  { horizon: '48h' | 'estructural'; factorA: number; factorVF: number; factorVS: number }
> = {
  MITIGAR:   { horizon: 'estructural', factorA: 0.50, factorVF: 0.65, factorVS: 0.90 },
  REUBICAR:  { horizon: 'estructural', factorA: 0.25, factorVF: 0.15, factorVS: 0.15 },
  VIGILAR:   { horizon: '48h',         factorA: 0.85, factorVF: 1.00, factorVS: 0.65 },
  COMUNICAR: { horizon: '48h',         factorA: 0.95, factorVF: 1.00, factorVS: 0.72 },
};

export interface ZonePreventionPlan {
  zone_id: string;
  nombre_zona: string;
  barrio: string;
  orden_intervencion: number;            // 1, 2, 3...
  priority_score: number;                // Ponderado por críticos + hogares + reducción potencial
  amenaza_dominante: 'inundacion' | 'deslizamiento' | 'incendio';
  medida_principal: OfficialMeasure;
  medidas_complementarias: OfficialMeasure[];
  porque_explicable: string[];           // Factores observables (ej. informalidad, arroyo <20m, lluvia 72h)
  acciones_concretas: string[];          // Obra / reasentamiento / geocerca vigía / ruta evacuación
  inmuebles_total: number;
  inmuebles_criticos_antes: number;      // score >= 85
  inmuebles_criticos_despues: number;    // tras aplicar MEASURE_RESIDUAL_FACTORS
  inmuebles_criticos_mitigados: number;  // críticos que bajan de nivel
  hogares_expuestos: number;
  hogares_protegidos: number;
  punto_encuentro?: string;              // Desde 9hmq-wa9y
  ruta_evacuacion?: string;              // Desde 9hmq-wa9y
}

export interface MitigationSimulationResult {
  modo: 'plan_completo' | 'fase_48h' | 'fase_estructural' | 'zonas_seleccionadas';
  zonas_activas: string[];
  antes: {
    criticos: number;
    altos: number;
    moderados: number;
    bajos: number;
  };
  despues: {
    criticos: number;
    altos: number;
    moderados: number;
    bajos: number;
  };
  inmuebles_criticos_bajan_nivel: number;
  hogares_que_salen_de_critico: number;
}
```

* **Simulador "Ejecutar Plan":** Al activar una zona (`#1, #2...`), una fase (`48h` vs. `estructural`) o el plan completo, el motor aplica `MEASURE_RESIDUAL_FACTORS` sobre los predios cubiertos, actualiza **`feature-state.risk_score` y el color/opacidad 2.5D en vivo** (manteniendo intacta la `altura` física real de los inmuebles) y muestra el contador exacto de **inmuebles críticos que bajan de nivel**.

---

## 6. Entorno Local, Benchmarks y Paquetes Verificados

Verificaciones realizadas en la máquina de desarrollo (`08/12/2026`):

* **Runtimes y Túneles:** `Node v24.18.0`, `npm 11.16.0`, `pnpm 11.20.0`, `Python 3.14.6`, `cloudflared` y `adb` instalados.
* **Conectividad Móvil (`/vigia` en Android real):** Configurar `server.proxy` en Vite (puerto `5173`) para enrutar `/api` (Node) y `/vision` (FastAPI `8090`) bajo el mismo origen, evitando errores de CORS y *Mixed Content* al exponer con `cloudflared tunnel --url http://localhost:5173` o `adb reverse tcp:5173 tcp:5173`.
* **Visión Python (`ViaQuilla/backend/vision_worker.py` como base sin `FastALPR`):**
  * Librerías instaladas globalmente: `cv2 5.0.0`, `ultralytics 8.4.220`, `fastapi 0.141.1`, `uvicorn 0.53.0`, `torch 2.15.0+cpu`, `supervision 0.32.3`, `shapely 2.1.2`, `requests 2.34.2`.
  * **Benchmark `yolov8n.pt` en CPU (`imgsz=640`):** carga `0.21s`, primera inferencia (*warm-up*) `6.31s`, inferencia estable **`106 ms` por frame (~9.4 FPS)**.
  * **Requisito operativo:** Ejecutar un frame *dummy* de warm-up al iniciar FastAPI para evitar el retraso inicial de 6.3s durante la demo.
* **Paquetes Tether (`@tetherto`):**
  * **Disponibles en npm:** `@tetherto/wdk` (`1.0.0-beta.24`, con `bare-wdk-runtime ^3.0.2`), `@tetherto/wdk-wallet-evm` (`1.0.0-beta.29`), `@tetherto/wdk-policies` (`1.0.0-beta.3`), `@tetherto/wdk-pricing-provider` (`1.0.0-beta.11`) y `@tetherto/pear-wrk-wdk` (`1.0.0-beta.18`).
  * **Desde GitHub (`github.com/tetherto`):** `@tetherto/qvac` no está en npm (`404`); cuando se integre se clona directamente desde `tetherto/qvac` (`qvac-examples` / `qvac-fabric-llm.cpp`).

---

## 7. Arquitectura de IA en 3 Capas, Clima en Vivo y Modelado del Río Magdalena

### 7.1 Las 3 Capas de IA (Preventiva, Perceptiva y Explicable)
1. **IA Predictiva (Antes del evento — Clima + Historial):**
   * Modelo de scoring físico-estadístico calibrado con registros históricos de **UNGRD** (`2343-nuqp` / `rgre-6ak4`), capas oficiales de **MiCiudad** y variables meteorológicas en vivo de **Open-Meteo**.
   * Calcula `climate.deltas[activeThreat]` por amenaza y permite activar alertas tempranas de **Vigilar** (y aumentar multiplicadores de recompensa USD₮ en zonas de alta probabilidad antes del incidente).
2. **IA Perceptiva en el Borde (Durante el evento — `YOLOv8n + OpenCV` / QVAC):**
   * Corre localmente en cámaras de comercios/vigías (`vision_worker.py` y `/vigia`) para confirmar humo, espejo de agua o crecida de ribera y cuantificar `exposure_count` (`pedestrians` + `vehicles`) en tiempo real (`liveCameraDelta`).
3. **IA Explicable Local (Toma de decisiones — QVAC RAG):**
   * Indexa los **Planes Comunitarios de Gestión del Riesgo de Barranquilla** (`9hmq-wa9y`) y el desglose numérico del predio (`0–100`) para explicar en lenguaje natural por qué una manzana subió a nivel crítico, cuál medida oficial aplicar (**Mitigar / Reubicar / Vigilar / Comunicar**) y qué **punto de encuentro y ruta de evacuación real** del barrio activar en `/vigia`.

### 7.2 Clima en Vivo (Open-Meteo) y Simulador Climático en `/alcaldia`
Verificación en vivo del `08/12/2026` en Barranquilla (`10.9685, -74.7813`): temporada seca con `0.0–0.9 mm` de lluvia reciente, `31.0–32.9 °C`, viento de `13.7–21.1 km/h` y `soil_moisture` en `0.2`.

* **Por qué es obligatorio el Simulador Climático:** En **"Hoy Real (Open-Meteo)"**, el motor eleva de forma natural el riesgo de **Incendio de cobertura vegetal** (calor + brisa + baja lluvia), mientras arroyos y laderas parten de su nivel basal.
* **Selector en el panel superior de `/alcaldia`:** Permite alternar entre **"Hoy Real (Open-Meteo)"**, **"Tormenta Tropical (Lluvia 72h)"** y **"Sequía + Alisios Fuertes"** (o ajustar deslizadores de lluvia/viento), recalculando al instante `finalRiskScore` en todo el mapa 2.5D y reordenando el Plan por Zona.

### 7.3 Estrategia para el Río Magdalena, Ribera y Caños (Sin APIs externas inestables)
Como no existe una API pública abierta con telemetría en vivo por cada caño o sector de la ribera, la plataforma resuelve el comportamiento del río mediante **tres fuentes deterministas + red ciudadana**:

1. **Proxy Hidrológico Regional en Open-Meteo (Lluvia aguas arriba):**
   * En una sola petición HTTP multi-coordenada a Open-Meteo, se consulta la lluvia acumulada de las últimas 72 horas para **Barranquilla (`10.9685, -74.7813`)** junto con puntos aguas arriba del Magdalena como **Calamar/Suán (`10.25, -74.91`)** y **El Banco/Magangué (`9.24, -74.75`)**.
   * Si hay precipitación fuerte aguas arriba + pronóstico local, el modelo calcula **efecto remanso** (dificultad de desagüe de caños y arroyos en suroriente y ribera).
2. **Estacionalidad del Magdalena + Marea Astronómica Offline:**
   * Peso estacional histórico para diciembre (fin de la segunda temporada de lluvias y niveles altos del río antes del descenso en enero).
   * Cálculo matemático local del ciclo semidiurno de marea lunar (~12.4 horas en Bocas de Ceniza), completamente offline, para ajustar el riesgo de desbordamiento en caños conectados a la ribera.
3. **Nodos Vigía en Malecón / Caños (`CRECIDA_RIBERA`):**
   * Cámaras existentes en el Malecón, clubes náuticos o comercios frente a caños (ej. Caño de la Ahuyama) monitorean una **cota visual de referencia** sobre el muro de contención o borde en `vision_worker.py`.
   * Cuando la línea de agua/espuma supera esa cota virtual, el nodo emite `CRECIDA_RIBERA` hacia `/alcaldia` y acumula recompensa USD₮ para liquidación horaria en WDK.
