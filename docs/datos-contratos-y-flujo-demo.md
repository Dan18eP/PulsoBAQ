# Guía de Implementación: Sample Oficial, Limpieza ETL, Contratos y Flujo End-to-End

**Proyecto:** Pulso Barranquilla Previene (`PulsoBQ`) — Reto *"Territorio Previene"*  
**Documentos Relacionados:** [arquitectura-tether-caribe-hack-2026.md](./arquitectura-tether-caribe-hack-2026.md) · [documento-integracion-institucional.md](./documento-integracion-institucional.md)  
**Última actualización:** 09 de diciembre de 2026 (alineado 100% al `.docx` oficial y `sample_datos_reto_prevencion (1).zip`)  

---

## 1. Arquitectura de Roles (Ley 1581 de 2012) y Circuito End-to-End

La plataforma web opera con **tres vistas separadas por rol** sobre el mismo núcleo de datos limpios:

### 1.1 Rol Consulta Pública (`/consulta` — Ley 1581 de 2012)
* **Agregación estricta:** Muestra únicamente indicadores agregados por **zona (`id_zona`) o barrio** (nivel de riesgo zonal, recomendaciones preventivas y alertas de lluvia abiertas tipo *"lluvia sobre el umbral en ZI-04"*).
* **Privacidad:** Nunca expone `id_inmueble`, coordenadas de viviendas, `grupo_sisben`, `tenencia`, `telefono_enmascarado` ni datos de `hogares.csv`.

### 1.2 Rol Funcionario / Gestión del Riesgo (`/alcaldia` — Desktop Centro de Comando)
* **Auditoría de Calidad de Datos:** Muestra el reporte automático de limpieza del sample (`5` duplicados eliminados, `3` lat/lon corregidas, `6` barrios normalizados, `37` vacíos tratados y `41` construcciones `2026`).
* **Gemelo Digital 2.5D:** MapLibre GL JS con `zonas_amenaza.geojson` (`14` zonas, `35` features) y `910` inmuebles extruidos desde `(latitud, longitud, area_construida_m2, num_pisos)` con filtros por `localidad`, `barrio`, `id_zona`, `tipo_amenaza` y construcciones `2026`.
* **Motor Explicable (0–100) + Indicadores Vulnerables + Exportable:** Desglose de variables reales del sample por inmueble, ficha familiar imprimible, conteo crítico de **`menores_5`, `adultos_mayores` y `personas_discapacidad`**, y descarga CSV (`id_inmueble, puntaje, nivel, posicion_priorizacion`).
* **Plan por Zona (`14` zonas) + Simulador Antes vs. Después + Costeo:** Ranking `#1..#14`, medida (**Mitigar**, **Reubicar**, **Vigilar y controlar ocupación**, **Comunicar**), reglas justificables, comparación de costos COP (`costos_referencia.csv`) y simulador por zona, **Fase 48h**, **Fase Estructural** o **Plan Completo**.
* **Motor de Alertas de Lluvia y Notificaciones:** Reproducción de `lluvia_horaria_sep2026.csv` sobre `estaciones_lluvia.csv` vs. `umbral_lluvia_mm_h`, y envío simulado de mensajes directos solo a hogares con **`acepta_notificaciones = True`** (`992` de `1.220` hogares).

### 1.3 Rol Funcionario de Campo / Vigía (`/vigia` — Mobile-First / PWA, Extensión Modular)
* **Visitas Técnicas en Campo:** Registro georreferenciado desde el celular para inspeccionar construcciones nuevas (`anio_construccion_aprox = 2026`, `30` sin visita) o reportar novedades en zona.
* **Escudo y Billetera Modular (`device_uuid` + Tether WDK):** Módulo opcional para acumular reportes validados y liquidar incentivos por lote en **USD₮** en testnet EVM sin comprometer la operación autónoma de `/alcaldia`.

### 1.4 Flujo del Circuito Cerrado (5 Pasos Integrados)
1. **Ingesta y Limpieza Auditada (`scripts/clean_sample.py` → `data/clean/`):** Carga los 10 archivos de `sample_datos_reto_prevencion (1).zip`, corrige los 5 tipos de errores intencionales y deja el dataset listo.
2. **Cálculo Explicable 0–100 (`apps/api` → `/alcaldia` y `/consulta`):** Evalúa Amenaza, Vulnerabilidad Física, Vulnerabilidad Social/Exposición por inmueble y agrega métricas por zona para `/consulta` (sin PII).
3. **Plan por Zona y Costeo (`apps/api` → `/alcaldia`):** Ordena las `14` zonas (`ZI-01..07`, `ZD-01..05`, `ZF-01..02`), asigna la medida oficial con su *por qué* y compara costos COP **Mitigar vs. Reubicar**.
4. **Simulación Antes vs. Después (`/alcaldia`):** Recalcula en vivo los componentes afectados por cada medida, recolorea el mapa 2.5D y cuantifica cuántos **inmuebles críticos, menores de 5, adultos mayores y personas con discapacidad** bajan de nivel.
5. **Alertas, Visitas de Campo y Liquidación Opcional (`/alcaldia` ↔ `/vigia` + WDK):** Dispara alertas de lluvia sobre umbral (`lluvia_horaria_sep2026.csv`) y notificaciones a hogares con `acepta_notificaciones = True`, registra visitas de campo desde `/vigia` y opcionalmente liquida lotes en **USD₮**.

---

## 2. Estructura del Monorepo (`PulsoBQ`)

```text
PulsoBQ/
├── challenge/      # Especificación oficial (.docx) y sample_datos_reto_prevencion (1).zip
├── apps/
│   ├── web/        # React + Vite + MapLibre GL JS (/alcaldia, /consulta y /vigia)
│   ├── api/        # Backend Node.js/TypeScript o FastAPI (ETL, motor 0–100, plan, costeo, alertas, WDK opcional)
│   └── vision/     # Worker Python FastAPI (:8090) opcional para módulo de campo/cámara
├── scripts/        # clean_sample.py: limpieza auditada del ZIP hacia data/clean/
├── data/           # Archivos extraídos y datasets limpios generados por scripts/
└── docs/           # Arquitectura, contratos, flujo e integración institucional
```

---

## 3. Cobertura de las 3 Amenazas, Variables Reales y Reglas de Medida

### 3.1 Variables Reales del Sample por Amenaza
| Amenaza (`tipo_amenaza`) | Zonas en Sample (`14`) | Variables de Amenaza y Vulnerabilidad Física | Variables Sociales / Exposición |
| :--- | :--- | :--- | :--- |
| **`inundacion`** (`484` inmuebles) | `ZI-01` a `ZI-07` (`umbral_lluvia_mm_h`: `20–40`) | `nivel_amenaza`, `distancia_cauce_m`, `tiene_alcantarillado`, `material_predominante`, `estado_estructural`, `eventos_previos`, `lluvia_mm_24h` | `num_personas`, `menores_5`, `adultos_mayores`, `personas_discapacidad`, `grupo_sisben`, `tenencia` |
| **`deslizamiento`** (`341` inmuebles) | `ZD-01` a `ZD-05` (`umbral_lluvia_mm_h`: `30–35`) | `nivel_amenaza`, `pendiente_terreno_pct`, `tiene_muro_contencion`, `tipo_ocupacion` (`Informal`/`Formal`), `estado_estructural`, `eventos_previos` | `num_personas`, `menores_5`, `adultos_mayores`, `personas_discapacidad`, `grupo_sisben`, `tenencia` |
| **`incendio_forestal`** (`90` inmuebles) | `ZF-01`, `ZF-02` | `nivel_amenaza`, `distancia_vegetacion_m`, `material_predominante` (`Madera`, `Bahareque`, `Materiales recuperados`), `estado_estructural`, `eventos_previos` | `num_personas`, `menores_5`, `adultos_mayores`, `personas_discapacidad`, `grupo_sisben`, `tenencia` |

### 3.2 Qué significa cada Medida Oficial por Amenaza (con Costeo COP)
| Medida | Inundación (`ZI-01..07`) | Deslizamiento (`ZD-01..05`) | Incendio Vegetal (`ZF-01..02`) |
| :--- | :--- | :--- | :--- |
| **MITIGAR** *(Estructural)* | Canalización (`$18M/ml`), limpieza de cauce (`$120k/ml/año`) y mejoramiento estructural (`$28M/viv`). | Muro de contención (`$3.2M/ml`), drenaje en ladera (`$650k/ml`) y mejoramiento (`$28M/viv`). | Franja cortafuego y limpieza de vegetación (`$4.5M/ha`) + mejoramiento de cerramientos (`$28M/viv`). |
| **REUBICAR** *(Estructural)* | Reubicación VIP/VIS (`$135M/viv`) para predios en ronda de cauce con ocupación informal y estado `Malo`. | Reubicación VIP/VIS (`$135M/viv`) sobre talud crítico informal sin muro y alta vulnerabilidad social. | Reubicación (`$135M/viv`) en estructuras de materiales recuperados/madera dentro del borde forestal crítico. |
| **VIGILAR** *(Control ocupación + 48h)* | Visitas técnicas (`$350k/visita`) a construcciones `2026` sin inspección + monitoreo de lluvia vs. `umbral_lluvia_mm_h`. | Visitas técnicas (`$350k/visita`) a obras nuevas en ladera + patrullaje `/vigia` de grietas y lluvia. | Control de expansión en bordes de vegetación (`2026`) + vigilancia en días secos/ventosos. |
| **COMUNICAR** *(Operativa 48h)* | Alertas tempranas por `canal_contacto_preferido` solo a `acepta_notificaciones = True` + alerta abierta zonal + ficha familiar. | Alertas de lluvia/evacuación por zona + ficha imprimible familiar con señales de alerta de grietas. | Alerta vecinal preventiva y ficha familiar con rutas de salida y prohibición de quemas. |

### 3.3 Árbol de Decisión Transparente (`assignMeasure`)
1. **`REUBICAR`:** Si `score >= 85` AND `nivel_amenaza === 'alta'` AND `tipo_ocupacion === 'Informal'` AND (`estado_estructural === 'Malo'` OR `distancia_cauce_m <= 25` OR `pendiente_terreno_pct >= 30`).
2. **`MITIGAR`:** Si `score >= 70` AND no cumple criterios extremos de reubicación (intervenible vía muro/drenaje/canalización/cortafuego/mejoramiento).
3. **`VIGILAR`:** Si `anio_construccion_aprox === 2026` (sin visita) OR (`score >= 50` AND sensibilidad alta a lluvia/ocupación nueva).
4. **`COMUNICAR`:** Medida base en riesgo moderado/bajo (`< 50`) y capa complementaria obligatoria en todas las zonas priorizadas (`acepta_notificaciones = True` para contacto directo).

---

## 4. Fuentes de Datos: Sample Oficial (Primario) y Fuentes Abiertas (Integración)

### 4.1 Fuente Primaria Obligatoria: `challenge/sample_datos_reto_prevencion (1).zip`
Todos los archivos están en **WGS84 (`EPSG:4326`)**, UTF-8, separados por coma:

| Archivo | Filas Verificadas | Contenido y Errores Intencionales a Tratar |
| :--- | ---: | :--- |
| **`inmuebles.csv`** | `915` (`910` limpios) | **5 duplicados exactos:** `INM-00033`, `INM-00122`, `INM-00210`, `INM-00307`, `INM-00739`. **3 lat/lon invertidas:** `INM-00067`, `INM-00142`, `INM-00259`. **6 barrios en MAYÚSCULAS:** `LA ESPERANZA` (2), `VILLA DEL SOL`, `VILLA PARAÍSO`, `ALTO BONITO`, `LOMA VERDE`. **37 vacíos:** `15` `material_predominante` + `22` `estado_estructural`. **41 construcciones `2026`** (`30` sin `fecha_ultima_visita`). |
| **`hogares.csv`** | `1.220` (`4.560` personas) | Composición (`menores_5`, `adultos_mayores`, `personas_discapacidad`), `grupo_sisben` (`A/B/C/D/Sin encuesta`), `tenencia`, `canal_contacto_preferido` y `acepta_notificaciones` (`992` `True`, `228` `False`). |
| **`zonas_amenaza.geojson`** | `35` features (`14` zonas) | `ZI-01..07`, `ZD-01..05`, `ZF-01..02` con polígonos `alta`/`media`, `cauce` y `umbral_lluvia_mm_h` (`20–40 mm/h`). |
| **`eventos_historicos.csv`** | `140` | Emergencias 2015–2026 con `lluvia_mm_24h` y afectación por `id_zona`. |
| **`estaciones_lluvia.csv`** | `4` | Estaciones `EST-01..04` mapeadas a `zonas_cubiertas`. |
| **`lluvia_horaria_sep2026.csv`** | `2.880` | Serie horaria septiembre 2026 (máximo `47.0 mm/h` en `EST-04`; `25` registros `>= 20 mm/h`). |
| **`costos_referencia.csv`** | `8` | Costos ficticios en COP para costear el plan y comparar **Mitigar vs. Reubicar**. |

### 4.2 Fuentes Abiertas Verificadas para Integración Institucional Futura (`miciudad` y `datos.gov.co`)
*(Documentadas en [documento-integracion-institucional.md](./documento-integracion-institucional.md) como ruta de escalamiento en producción sobre Barranquilla; no sustituyen al sample en la evaluación del reto).*
* **MiCiudad Barranquilla (`miciudad.barranquilla.gov.co/gis/rest/services/`):** `catastro/datosabiertos/MapServer/310` (`298,817` polígonos 2.5D), `catastro/concentracioninformalidad/MapServer/1` (`101,908`), `riesgos/amenazas/MapServer/1` (`2,301`), `riesgos/amenazas/MapServer/2` (`10,474`), `ambiente/hidrografia/MapServer/3` (`417` arroyos), `riesgos/atencionemergencias/MapServer/1` (`5` bomberos). *(Descartados `geopendata.barranquilla.gov.co` por error 400 y `overpass` por 502).*
* **`datos.gov.co` y Open-Meteo:** Barrios POT (`qui6-qeux`), Manzanas (`ui69-dga8`), Planes Comunitarios (`9hmq-wa9y`), UNGRD (`2343-nuqp`, `rgre-6ak4`) y pronóstico en vivo Open-Meteo (`10.9685, -74.7813`).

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

### 5.2 Contrato GeoJSON Estandarizado para Inmuebles 2.5D (Alineado al Sample Oficial)
Como `inmuebles.csv` entrega puntos `(latitud, longitud)` con `area_construida_m2` y `num_pisos`, el ETL genera un polígono rectangular 2.5D centrado en la coordenada corregida:

```json
{
  "type": "Feature",
  "id": 1,
  "properties": {
    "id_inmueble": "INM-00001",
    "id_zona": "ZI-01",
    "barrio": "San Isidro",
    "localidad": "Localidad Suroriente",
    "tipo_amenaza": "inundacion",
    "nivel_amenaza": "media",
    "altura": 3.2,
    "num_pisos": 1,
    "anio_construccion_aprox": 2022,
    "construccion_nueva_2026": false,
    "sin_visita_tecnica": false,
    "tipo_ocupacion": "Formal",
    "estado_estructural": "Regular",
    "material_predominante": "Bloque/concreto",
    "num_hogares": 1,
    "num_personas": 3,
    "menores_5": 2,
    "adultos_mayores": 0,
    "personas_discapacidad": 0,
    "score_amenaza": 58,
    "vuln_fisica": 52,
    "vuln_social": 64,
    "exposicion_factor": 1.05,
    "puntaje_riesgo": 61,
    "nivel_riesgo": "MODERADO",
    "medida_recomendada": "COMUNICAR",
    "posicion_priorizacion": 412,
    "hogares_acepta_notif": 1
  },
  "geometry": { "type": "Polygon", "coordinates": [] }
}
```

* **Fórmula Explicable (Ley 1523 de 2012, `0–100`):**
  ```ts
  // Sub-scores normalizados [0, 100] sobre columnas reales de inmuebles.csv + hogares.csv
  // score_amenaza = f(nivel_amenaza, distancia_cauce_m | distancia_vegetacion_m | pendiente_terreno_pct, eventos_zona)
  // vuln_fisica   = f(material_predominante, estado_estructural, tipo_ocupacion, tiene_alcantarillado, tiene_muro_contencion, eventos_previos)
  // vuln_social   = f(grupo_sisben, tenencia, menores_5, adultos_mayores, personas_discapacidad, num_personas)
  const puntajeBase = Math.round(
    0.45 * inmueble.score_amenaza +
    0.30 * inmueble.vuln_fisica +
    0.25 * inmueble.vuln_social
  );
  const puntajeFinal = Math.min(100, Math.round(puntajeBase * inmueble.exposicion_factor));
  ```

### 5.3 Contratos de Auditoría, Plan por Zona, Costeo, Simulador y Exportable

```ts
export type OfficialMeasure = 'MITIGAR' | 'REUBICAR' | 'VIGILAR' | 'COMUNICAR';
export type RiskLevel = 'BAJO' | 'MODERADO' | 'ALTO' | 'CRITICO'; // 0-39, 40-69, 70-84, 85-100

export interface DataQualityReport {
  total_raw_inmuebles: number;       // 915
  clean_inmuebles: number;           // 910
  duplicados_eliminados: string[];   // 5 IDs
  coordenadas_invertidas_corregidas: string[]; // 3 IDs
  barrios_normalizados: number;      // 6 filas en MAYÚSCULAS
  vacios_imputados: { material: number; estado_estructural: number }; // 15 y 22
  construcciones_2026: number;       // 41
  construcciones_2026_sin_visita: number; // 30
}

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
  id_zona: string;                       // ZI-01..07, ZD-01..05, ZF-01..02
  nombre_zona: string;
  localidad: string;
  barrios: string[];
  orden_intervencion: number;            // 1..14
  priority_score: number;
  tipo_amenaza: 'inundacion' | 'deslizamiento' | 'incendio_forestal';
  medida_principal: OfficialMeasure;
  medidas_complementarias: OfficialMeasure[];
  porque_explicable: string[];
  acciones_concretas: string[];
  inmuebles_total: number;
  inmuebles_criticos_antes: number;
  inmuebles_criticos_despues: number;
  inmuebles_criticos_mitigados: number;
  personas_total: number;
  menores_5_critico_antes: number;
  menores_5_critico_despues: number;
  adultos_mayores_critico_antes: number;
  adultos_mayores_critico_despues: number;
  discapacidad_critico_antes: number;
  discapacidad_critico_despues: number;
  costo_mitigar_cop: number;             // Calculado con costos_referencia.csv
  costo_reubicar_cop: number;            // Calculado con $135M/vivienda
  umbral_lluvia_mm_h: number | null;
}

export interface MitigationSimulationResult {
  modo: 'plan_completo' | 'fase_48h' | 'fase_estructural' | 'zonas_seleccionadas';
  zonas_activas: string[];
  antes: {
    criticos: number; altos: number; moderados: number; bajos: number;
    menores_5_critico: number; adultos_mayores_critico: number; discapacidad_critico: number;
  };
  despues: {
    criticos: number; altos: number; moderados: number; bajos: number;
    menores_5_critico: number; adultos_mayores_critico: number; discapacidad_critico: number;
  };
  inmuebles_criticos_bajan_nivel: number;
  personas_salen_de_critico: number;
  costo_total_plan_cop: number;
}

// Entregable 2 obligatorio: CSV exportable
export interface PrioritizedInmuebleExport {
  id_inmueble: string;
  puntaje: number;
  nivel: RiskLevel;
  posicion_priorizacion: number;
}
```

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
