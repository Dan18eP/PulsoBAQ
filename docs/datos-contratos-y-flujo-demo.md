# Guía de Implementación: Sample Oficial, Limpieza ETL, Contratos y Flujo End-to-End

**Proyecto:** Pulso Barranquilla Previene (`PulsoBQ`) — Reto *"Territorio Previene"*  
**Documentos Relacionados:** [producto-casos-de-uso-y-ux.md](./producto-casos-de-uso-y-ux.md) · [arquitectura-tecnica-stack.md](./arquitectura-tecnica-stack.md) · [arquitectura-tether-caribe-hack-2026.md](./arquitectura-tether-caribe-hack-2026.md) · [documento-integracion-institucional.md](./documento-integracion-institucional.md)  
**Última actualización:** 09 de diciembre de 2026 (alineado 100% al `.docx` oficial, `sample_datos_reto_prevencion (1).zip`, RBAC con `better-auth` y diseño responsive mobile-first)  

---

## 1. Arquitectura de Roles (Ley 1581 de 2012), Autenticación Real y Circuito End-to-End

La plataforma web es **100 % responsive mobile-first** y opera con **tres roles separados por RBAC real (`better-auth`)** sobre una base persistente (ver casos de uso completos en [producto-casos-de-uso-y-ux.md](./producto-casos-de-uso-y-ux.md)):

### 1.1 Rol Familia / Consulta Pública (`/` y `/consulta` — Público, Ley 1581 de 2012)
* **Agregación estricta:** Acceso sin login obligatorio; muestra únicamente indicadores agregados por **zona (`id_zona`) o barrio** (nivel de riesgo zonal, recomendaciones preventivas y alertas de lluvia abiertas tipo *"lluvia sobre el umbral en ZI-04"*).
* **Situación familiar controlada y privacidad:** Nunca expone `id_inmueble` en el mapa público, coordenadas de viviendas, `grupo_sisben`, `tenencia`, `telefono_enmascarado` ni datos de `hogares.csv`. La consulta individual de ficha familiar opera únicamente por código/enlace de ficha controlado sin exponer datos de terceros.

### 1.2 Rol Equipo de Gestión del Riesgo (`/gestion` — Protegido `better-auth`, rol `gestor_riesgo`)
* **Auditoría de Calidad de Datos:** Muestra el reporte automático de limpieza del sample (`5` duplicados eliminados, `3` lat/lon corregidas, `6` barrios normalizados, `37` vacíos tratados y `41` construcciones `2026`).
* **Gemelo Digital 2.5D + Lista Priorizada:** MapLibre GL JS con `zonas_amenaza.geojson` (`14` zonas, `35` features) y `910` inmuebles extruidos desde `(latitud, longitud, area_construida_m2, num_pisos)` junto con **lista priorizada de inmuebles** y filtros por `localidad`, `barrio`, `id_zona`, `tipo_amenaza` y construcciones `2026` (con *bottom sheet* en móvil y panel lateral en desktop).
* **Motor Multiplicativo Explicable (0–100) + Indicadores Vulnerables + Exportable:** Desglose de variables reales del sample que elevaron el puntaje al abrir un inmueble, ficha familiar imprimible, conteo crítico de **`menores_5`, `adultos_mayores` y `personas_discapacidad`**, y descarga CSV (`id_inmueble, puntaje, nivel, posicion_priorizacion`).
* **Plan por Zona (`14` zonas) + Simulador Antes vs. Después + Costeo:** Ranking `#1..#14`, medida (**Mitigar**, **Reubicar**, **Vigilar y controlar ocupación**, **Comunicar**), reglas justificables, comparación de costos COP (`costos_referencia.csv`) y simulador por zona, **Fase 48h**, **Fase Estructural** o **Plan Completo**.
* **Motor de Alertas de Lluvia, SMS en Vivo y Bot de Telegram:** Reproducción de `lluvia_horaria_sep2026.csv` sobre `estaciones_lluvia.csv` vs. `umbral_lluvia_mm_h`, envío de **SMS en tiempo real** a números de prueba del equipo filtrando estrictamente **`acepta_notificaciones = True`** (`992` de `1.220` hogares), bitácora auditable y difusión hacia el **Bot Asistente de Telegram** (puente hacia WhatsApp para adultos mayores).

### 1.3 Rol Funcionario de Campo (`/campo` — Protegido `better-auth`, rol `funcionario_campo`)
* **Visitas Técnicas en Campo (Persistencia real en BD):** Vista móvil ergonómica de una mano para inspeccionar construcciones nuevas (`anio_construccion_aprox = 2026`, `30` sin visita), actualizar `fecha_ultima_visita` y `estado_estructural`, y recalcular en tiempo real el puntaje y ranking en `/gestion`.
* **Extensión Modular (`device_uuid` + Tether WDK, opcional):** Módulo desacoplado para reportar novedades geolocalizadas y liquidar incentivos por lote en **USD₮** en testnet EVM sin comprometer la operación autónoma de `/gestion`.

### 1.4 Flujo del Circuito Cerrado (5 Pasos Integrados)
1. **Ingesta y Limpieza Auditada (`scripts/clean_sample.py` → `data/clean/`):** Carga los 10 archivos de `sample_datos_reto_prevencion (1).zip`, corrige los 5 tipos de errores intencionales y deja el dataset listo (separado de cualquier dato abierto externo).
2. **Cálculo Explicable 0–100 (`apps/api` → `/gestion` y `/consulta`):** Evalúa Amenaza, Vulnerabilidad Física, Vulnerabilidad Social y Exposición por inmueble y agrega métricas por zona para `/consulta` (sin PII).
3. **Plan por Zona y Costeo (`apps/api` → `/gestion`):** Ordena las `14` zonas (`ZI-01..07`, `ZD-01..05`, `ZF-01..02`), asigna la medida oficial con su *por qué* y compara costos COP **Mitigar vs. Reubicar**.
4. **Simulación Antes vs. Después (`/gestion`):** Recalcula en vivo los componentes afectados por cada medida, recolorea el mapa 2.5D y cuantifica cuántos **inmuebles críticos, menores de 5, adultos mayores y personas con discapacidad** bajan de nivel.
5. **Alertas, SMS/Telegram, Visitas Reales en Campo (`/gestion` ↔ `/campo`):** Dispara alertas de lluvia sobre umbral (`lluvia_horaria_sep2026.csv`), envía SMS de prueba y alertas al Bot de Telegram filtrando `acepta_notificaciones = True`; cada visita guardada en `/campo` actualiza la BD y recalcula el riesgo en `/gestion`.

---

## 2. Estructura del Monorepo (`PulsoBQ`)

```text
PulsoBQ/
├── docker-compose.yml # PostgreSQL 16 local (Docker Desktop)
├── .env.example       # DATABASE_URL, BETTER_AUTH_*, QVAC_API_*, TELEGRAM_BOT_TOKEN, SMS_*
├── challenge/         # Especificación oficial (.docx) y sample_datos_reto_prevencion (1).zip
├── apps/
│   ├── web/           # React + Vite + Tailwind + MapLibre GL JS (Mobile-First: /, /consulta, /gestion, /campo)
│   ├── api/           # Node.js + TypeScript (capas limpias + Drizzle/PostgreSQL + better-auth + QVAC + Telegram/SMS + P2P)
│   └── vision/        # Worker Python FastAPI (:8090) opcional para módulo de campo/cámara
├── scripts/           # Workers Python: clean_sample.py (ZIP -> data/clean/) y seed_postgres.py (-> PostgreSQL)
├── data/              # Archivos extraídos y datasets limpios generados por scripts/
└── docs/              # Producto/UX, arquitectura técnica, contratos, flujo e integración institucional
```

---

## 3. Cobertura de las 3 Amenazas, Variables Reales y Reglas de Medida

### 3.1 Variables Reales del Sample por Amenaza
| Amenaza (`tipo_amenaza`) | Zonas en Sample (`14`) | Variables de Amenaza y Vulnerabilidad Física | Variables Sociales / Exposición |
| :--- | :--- | :--- | :--- |
| **`inundacion`** (`480` limpios / `484` crudos) | `ZI-01` a `ZI-07` (`umbral_lluvia_mm_h`: `20–40`) | `nivel_amenaza`, `distancia_cauce_m`, `tiene_alcantarillado`, `material_predominante`, `estado_estructural`, `eventos_previos`, `lluvia_mm_24h` | `num_personas`, `menores_5`, `adultos_mayores`, `personas_discapacidad`, `grupo_sisben`, `tenencia` |
| **`deslizamiento`** (`340` limpios / `341` crudos) | `ZD-01` a `ZD-05` (`umbral_lluvia_mm_h`: `30–35`) | `nivel_amenaza`, `pendiente_terreno_pct`, `tiene_muro_contencion`, `tipo_ocupacion` (`Informal`/`Formal`), `estado_estructural`, `eventos_previos` | `num_personas`, `menores_5`, `adultos_mayores`, `personas_discapacidad`, `grupo_sisben`, `tenencia` |
| **`incendio_forestal`** (`90` limpios) | `ZF-01`, `ZF-02` | `nivel_amenaza`, `distancia_vegetacion_m`, `material_predominante` (`Madera`, `Bahareque`, `Materiales recuperados`), `estado_estructural`, `eventos_previos` | `num_personas`, `menores_5`, `adultos_mayores`, `personas_discapacidad`, `grupo_sisben`, `tenencia` |

### 3.2 Qué significa cada Medida Oficial por Amenaza (con Costeo COP)
| Medida | Inundación (`ZI-01..07`) | Deslizamiento (`ZD-01..05`) | Incendio Vegetal (`ZF-01..02`) |
| :--- | :--- | :--- | :--- |
| **MITIGAR** *(Estructural)* | Canalización (`$18M/ml`), limpieza de cauce (`$120k/ml/año`) y mejoramiento estructural (`$28M/viv`). | Muro de contención (`$3.2M/ml`), drenaje en ladera (`$650k/ml`) y mejoramiento (`$28M/viv`). | Franja cortafuego y limpieza de vegetación (`$4.5M/ha`) + mejoramiento de cerramientos (`$28M/viv`). |
| **REUBICAR** *(Estructural)* | Reubicación VIP/VIS (`$135M/viv`) para predios en ronda de cauce con ocupación informal y estado `Malo`. | Reubicación VIP/VIS (`$135M/viv`) sobre talud crítico informal sin muro y alta vulnerabilidad social. | Reubicación (`$135M/viv`) en estructuras de materiales recuperados/madera dentro del borde forestal crítico. |
| **VIGILAR** *(Control ocupación + 48h)* | Visitas técnicas (`$350k/visita`) a construcciones `2026` sin inspección + monitoreo de lluvia vs. `umbral_lluvia_mm_h`. | Visitas técnicas (`$350k/visita`) a obras nuevas en ladera + patrullaje `/campo` de grietas y lluvia. | Control de expansión en bordes de vegetación (`2026`) + vigilancia en días secos/ventosos. |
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

### 4.2 Fuentes Abiertas Verificadas — Contexto Separado del Sample (`miciudad` y `datos.gov.co`)
> *(Regla estricta de separación: estas fuentes reales de Barranquilla **nunca se mezclan** con los `910` inmuebles, `1.220` hogares ni `14` zonas sintéticas del ZIP oficial ni alteran los KPIs o el CSV entregable. Si se visualizan en la web, aparecen en una capa/espacio de contexto externo claramente citado; ver [documento-integracion-institucional.md](./documento-integracion-institucional.md)).*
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
  evidence_url?: string;        // Imagen/frame temporal para inspección en /gestion
  reward_usdt: number;          // Ej. 0.15 USD₮
  status: 'PENDING' | 'DEDUPLICATED' | 'PAID';
  tx_hash?: string;             // Hash del lote horario que liquidó este evento
  timestamp: number;
}
```

* **Regla Anti-Spam / Deduplicación:** Si el mismo `device_uuid` reporta la misma `threat_type` a menos de **50 metros** y en los últimos **5 minutos**, se marca como `DEDUPLICATED` (suma confianza al evento original sin duplicar `pending_usdt`).
* **Regla de Consenso:** Si un segundo `device_uuid` distinto confirma el mismo evento en la misma zona, pasa a **Validado por Consenso** y escala automáticamente el riesgo en `/gestion`.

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
    "score_amenaza": 0.72,
    "vuln_fisica": 0.65,
    "vuln_social": 0.78,
    "exposicion_factor": 1.15,
    "factores_explicativos": [
      { "factor": "distancia_cauce_m <= 25 m", "componente": "amenaza", "impacto": "+18 pts" },
      { "factor": "sin_alcantarillado", "componente": "vuln_fisica", "impacto": "+12 pts" },
      { "factor": "2 menores_5 en el hogar", "componente": "vuln_social", "impacto": "+15 pts" }
    ],
    "puntaje_riesgo": 61,
    "nivel_riesgo": "MODERADO",
    "medida_recomendada": "COMUNICAR",
    "posicion_priorizacion": 412,
    "hogares_acepta_notif": 1
  },
  "geometry": { "type": "Polygon", "coordinates": [] }
}
```

* **Fórmula Multiplicativa Explicable (Ley 1523 de 2012, `0–100`):**
  $$\text{Riesgo} = \text{Amenaza} \times (w_1 \cdot \text{Vulnerabilidad Física} + w_2 \cdot \text{Vulnerabilidad Social}) \times \text{Exposición}$$
  ```ts
  // Sub-índices normalizados [0, 1] sobre columnas reales de inmuebles.csv + hogares.csv + eventos_historicos.csv
  // amenaza     = f(nivel_amenaza, distancia_cauce_m | distancia_vegetacion_m | pendiente_terreno_pct, eventos_zona)
  // vuln_fisica = f(material_predominante, estado_estructural, tipo_ocupacion, tiene_alcantarillado, tiene_muro_contencion, eventos_previos)
  // vuln_social = f(grupo_sisben, tenencia, menores_5, adultos_mayores, personas_discapacidad)
  // exposicion  = f(num_personas, num_hogares, anio_construccion_aprox) en [0.60, 1.35] (0.0 si reubicado)
  const W1_FISICA = 0.55;
  const W2_SOCIAL = 0.45;
  const riesgoBruto =
    inmueble.score_amenaza *
    (W1_FISICA * inmueble.vuln_fisica + W2_SOCIAL * inmueble.vuln_social) *
    inmueble.exposicion_factor;
  const puntajeFinal = Math.min(100, Math.max(0, Math.round(riesgoBruto * 100)));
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
  { horizon: '48h' | 'estructural'; factorA: number; factorVF: number; factorVS: number; factorE: number }
> = {
  MITIGAR:   { horizon: 'estructural', factorA: 0.55, factorVF: 0.65, factorVS: 0.90, factorE: 1.00 },
  REUBICAR:  { horizon: 'estructural', factorA: 1.00, factorVF: 1.00, factorVS: 1.00, factorE: 0.00 }, // La reubicación lleva la exposición a 0
  VIGILAR:   { horizon: '48h',         factorA: 0.90, factorVF: 1.00, factorVS: 0.78, factorE: 0.80 },
  COMUNICAR: { horizon: '48h',         factorA: 1.00, factorVF: 1.00, factorVS: 0.75, factorE: 0.88 },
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
  personas_vulnerables_total: number;
  personas_vulnerables_critico_antes: number | null;
  personas_vulnerables_critico_despues: number | null;
  k_anonimato_critico_suprimido: boolean; // true cuando 0 < inmuebles_criticos_antes < 3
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
* **Conectividad Móvil (`/campo` en Android real):** Configurar `server.proxy` en Vite (puerto `5173`) para enrutar `/api` (Node) y `/vision` (FastAPI `8090`) bajo el mismo origen, evitando errores de CORS y *Mixed Content* al exponer con `cloudflared tunnel --url http://localhost:5173` o `adb reverse tcp:5173 tcp:5173`.
* **Visión Python (`ViaQuilla/backend/vision_worker.py` como base sin `FastALPR`):**
  * Librerías instaladas globalmente: `cv2 5.0.0`, `ultralytics 8.4.220`, `fastapi 0.141.1`, `uvicorn 0.53.0`, `torch 2.15.0+cpu`, `supervision 0.32.3`, `shapely 2.1.2`, `requests 2.34.2`.
  * **Benchmark `yolov8n.pt` en CPU (`imgsz=640`):** carga `0.21s`, primera inferencia (*warm-up*) `6.31s`, inferencia estable **`106 ms` por frame (~9.4 FPS)**.
  * **Requisito operativo:** Ejecutar un frame *dummy* de warm-up al iniciar FastAPI para evitar el retraso inicial de 6.3s durante la demo.
* **Paquetes Tether (`@tetherto`):**
  * **Disponibles en npm:** `@tetherto/wdk` (`1.0.0-beta.24`, con `bare-wdk-runtime ^3.0.2`), `@tetherto/wdk-wallet-evm` (`1.0.0-beta.29`), `@tetherto/wdk-policies` (`1.0.0-beta.3`), `@tetherto/wdk-pricing-provider` (`1.0.0-beta.11`) y `@tetherto/pear-wrk-wdk` (`1.0.0-beta.18`).
  * **Desde GitHub (`github.com/tetherto`):** `@tetherto/qvac` no está en npm (`404`); cuando se integre se clona directamente desde `tetherto/qvac` (`qvac-examples` / `qvac-fabric-llm.cpp`).

---

## 7. Extensión Opcional / Escalamiento Futuro (Fuera del Núcleo Obligatorio)

> *(Nota de alcance: Ninguno de los módulos de esta sección sustituye el dataset oficial `sample_datos_reto_prevencion (1).zip` ni es obligatorio para el 100 % de la calificación base del jurado. El escalamiento institucional de MiCiudad y el Río Magdalena se detalla en [documento-integracion-institucional.md](./documento-integracion-institucional.md)).*

### 7.1 Capa perceptiva de campo y visión

QVAC Edge y WDK son requisitos del [circuito de vigías](./circuito-vigias.md). La calificación del dataset oficial se describe por separado.
* **Visitas Técnicas (`/campo`):** Registro móvil para inspeccionar las `30` construcciones `2026` sin `fecha_ultima_visita`.
* **Visión en Borde (`vision_worker.py`):** Conteo de exposición (`YOLOv8n + ByteTrack`) y detección ligera de humo, espejo de agua o cota de ribera.

### 7.2 Escalamiento Climático e Hidrológico (`Open-Meteo` + Río Magdalena) — *Roadmap Institucional*
* En producción sobre Barranquilla, el modelo puede enriquecerse con pronóstico en vivo de **Open-Meteo** (`10.9685, -74.7813`), lluvia aguas arriba en Calamar/Suán (`10.25, -74.91`) y El Banco/Magangué (`9.24, -74.75`) para estimar **efecto remanso**, además de ciclo semidiurno de marea en Bocas de Ceniza y RAG local sobre Planes Comunitarios (`9hmq-wa9y`).

## Circuito de vigías urbanos

Consulta el [contrato y criterios de entrega del circuito](./circuito-vigias.md). QVAC Edge y Tether WDK son requisitos de esa entrega.
