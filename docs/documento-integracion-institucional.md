# Documento de Integración Institucional — Pulso Barranquilla Previene (`PulsoBQ`)

**Evento:** Tether Caribe Hack 2026 · Reto Oficial *"Territorio Previene"* (Ley 1523 y Ley 1581 de 2012)  
**Entregable Oficial #4:** Arquitectura de interoperabilidad, actualización, Habeas Data y viabilidad municipal *(≤ 3 páginas)*

---

## 1. Conexión con Sistemas Institucionales Existentes

`PulsoBQ` opera como una **capa de inteligencia preventiva desacoplada** que consume y sincroniza fuentes oficiales mediante adaptadores REST/GeoJSON y procesos ETL idempotentes, sin exigir el reemplazo de las bases de datos misionales del Distrito:

| Sistema Institucional | Activos y Campos Vinculados | Protocolo de Integración y Llave de Cruce |
| :--- | :--- | :--- |
| **Catastro Multipropósito y GIS Distrital (`MiCiudad`)** | Construcciones 2.5D (`catastro/datosabiertos/MapServer/310`: `total_pisos`, `altura_total_construccion`), informalidad (`MapServer/1`), `codigo_predial`, `area_construida_m2`, `uso`, `estrato` y `avaluo_catastral_cop`. | Consulta paginada por cuadrantes (`ArcGIS REST ?f=geojson&outSR=4326` / OGC API Features). Llave primaria `id_inmueble` cruzada con `codigo_predial` (`null` explícito en ocupaciones informales sin título). |
| **SISBÉN IV / Registro Social de Hogares** | Composición familiar (`num_personas`, `menores_5`, `adultos_mayores`, `personas_discapacidad`), `grupo_sisben` (`A–D` / `Sin encuesta`) y `tenencia`. | Sincronización batch cifrada hacia la tabla aislada `hogares` (FK `id_inmueble`), sin almacenar nombres ni cédulas. Lectura restringida por RBAC al rol interno `gestor_riesgo`. |
| **POT, Gestión del Riesgo y UNGRD** | Polígonos de amenaza e influencia (`riesgos/amenazas/MapServer/1` inundación, `MapServer/2` remoción en masa), cauces (`ambiente/hidrografia/MapServer/3`), Barrios POT (`datos.gov.co` `qui6-qeux`) e historial `2343-nuqp` / `rgre-6ak4`. | Ingesta versionada en GeoJSON (`EPSG:4326`) hacia `zonas_amenaza` y `eventos_historicos`, manteniendo estrictamente separadas las capas de referencia abierta (`data/open_data/`) de los padrones operativos auditados (`data/clean/`). |
| **Atención de Emergencias y Bomberos** | Planes Comunitarios de Gestión del Riesgo (`datos.gov.co` `9hmq-wa9y`: `puntos_de_encuentro`, `rutas_de_evacuaci_n`), Estaciones de Bomberos (`MapServer/1`, 5 sedes) y red pluviométrica (`estaciones_lluvia` + `umbral_lluvia_mm_h`). | Endpoints REST/webhooks JSON (`/api/gestion/alerts/rain`, `/api/campo/visitas`) interoperables con Sala de Crisis / Línea 123 para despacho preventivo (`Vigilar` / `Comunicar`). |

---

## 2. Estándares Abiertos, Esquema de Datos e Interoperabilidad API

La solución se construye 100 % sobre estándares abiertos para garantizar portabilidad hacia cualquier municipio o gobernación:

* **Estándar Geoespacial (`RFC 7946` — GeoJSON en `EPSG:4326 / WGS84`):** Polígonos de amenaza (`alta`/`media`), líneas de cauce (`LineString`) y extrusiones 2.5D de inmuebles con propiedades planas auditables (`puntaje_riesgo`, `nivel_riesgo`, `medida_recomendada`, `posicion_priorizacion`, `factores_explicativos`).
* **Modelo Relacional Tipado (`PostgreSQL 16 + Drizzle ORM`):** Esquema transaccional unificado (`apps/api/src/infrastructure/db/schema.ts`) con 10 tablas de dominio (`zonas_amenaza`, `inmuebles`, `hogares`, `eventos_historicos`, `estaciones_lluvia`, `lluvia_horaria`, `costos_referencia`, `visitas_campo`, `notificaciones_log`, `data_quality_reports`) más tablas de sesión RBAC (`user`, `session`, `account`).
* **Fórmula Multiplicativa Explicable (Ley 1523 de 2012):** Implementada en dominio puro sin cajas negras (`apps/api/src/domain/risk/ley1523-engine.ts`), evaluando $\text{Riesgo} = \text{Amenaza} \times (0.55 \cdot V_{\text{física}} + 0.45 \cdot V_{\text{social}}) \times \text{Exposición} \in [0, 100]$, donde la medida `REUBICAR` lleva el factor de exposición a `0.00` en simulación Antes vs. Después.
* **Contratos REST y Exportables Oficiales (`apps/api` sobre Hono):**
  * `GET /api/gestion/inmuebles` y `GET /api/gestion/inmuebles/:id` — Lista priorizada filtrable (`localidad`, `barrio`, `id_zona`, `tipo_amenaza`, `nivel_riesgo`, `solo_2026_sin_visita`) y desglose explicable por predio.
  * `GET /api/gestion/export/prioritization.csv` — Exportación directa en CSV UTF-8 (`id_inmueble,puntaje,nivel,posicion_priorizacion`).
  * `GET /api/gestion/zones/plan` y `POST /api/gestion/plan/simulate` — Plan priorizado por zona (`#1..#14`), asignación transparente (`MITIGAR`, `REUBICAR`, `VIGILAR`, `COMUNICAR`), costeo COP y meta de reducción de críticos.
  * `GET /api/public/summary` y `GET /api/public/ficha/:codigo` — Consulta ciudadana desacoplada sin exposición de PII.

---

## 3. Flujo de Actualización Continua y Percepción en Borde

El territorio cambia constantemente; por ello, `PulsoBQ` combina tres ciclos de actualización complementarios:

1. **Ciclo Batch Auditado (Mensual / Trimestral — `scripts/clean_sample.py`):** Antes de ingresar cualquier corte catastral o social a PostgreSQL, el pipeline ETL ejecuta validación determinista y genera `data_quality_report.json`: elimina duplicados exactos, corrige inversión de coordenadas `lat/lon` fuera de la envolvente territorial (`10.9°N, -74.8°W`), normaliza topónimos de barrios a *Title Case*, imputa vacíos estructurales/materiales por moda estratificada (`id_zona + tipo_ocupacion`) con trazabilidad en `imputaciones_json`, y marca automáticamente construcciones recientes (`anio_construccion_aprox = 2026` sin `fecha_ultima_visita`) para inspección prioritaria.
2. **Ciclo Operativo en Terreno y Clima Horario (Tiempo Real):**
   * **Inspección móvil (`/campo`):** Los funcionarios visitan predios priorizados (como las obras nuevas 2026 sin visita), registran `estado_estructural` y observaciones en `visitas_campo`, y disparan el recálculo inmediato del puntaje `0–100` y del ranking zonal en `/gestion`.
   * **Pluviometría e hidrología:** Cruce horario de estaciones de lluvia (`lluvia_horaria` vs. `umbral_lluvia_mm_h` por zona) enriquecible con pronósticos abiertos de **Open-Meteo** (local y cuenca alta del Río Magdalena en Calamar/El Banco para anticipar efecto remanso en caños y ribera).
3. **Percepción en Borde sin Video en la Nube (`apps/vision/` — Edge AI) y Escalamiento Satelital:**
   * El worker `vision_worker.py` (**FastAPI `:8090` + `YOLOv8n` + `OpenCV`**) analiza frames de cámaras aliadas o reportes de campo **100 % en memoria RAM** (con *warm-up* al arranque), extrayendo únicamente metadatos firmados (`threat_type`, `confidence`, `exposure_count` de peatones/vehículos y `sensor_hash` SHA-256) y descartando la imagen cruda al instante (`raw_media_discarded: true`).
   * **Roadmap Satélite / Drones:** La bandera `sin_visita_tecnica` + `construccion_nueva_2026` permite conectar a futuro detectores de cambio sobre ortofotos institucionales para encolar nuevas ocupaciones en laderas o rondas hídricas.

---

## 4. Canales de Notificación Inclusivos y Cumplimiento Ley 1581 de 2012 (Habeas Data)

La arquitectura garantiza protección de datos personales desde el diseño (*Privacy by Design*), cumpliendo estrictamente la **Ley 1581 de 2012** y el Decreto 1377 de 2013:

* **Minimización y Seudonimización:** El cálculo de riesgo y la priorización operan sin nombres, documentos de identidad ni teléfonos en texto plano (`telefono_enmascarado`).
* **Control de Acceso Basado en Roles (`better-auth` RBAC en servidor):**
  * **Rol Público (`/` y `/consulta`):** Sin autenticación obligatoria; la API entrega **únicamente indicadores agregados por zona o barrio**, semáforos preventivos y alertas zonales abiertas (*"Lluvia supera umbral en ZI-04"*). Nunca expone `hogares`, coordenadas de predios individuales, `grupo_sisben` ni `tenencia`.
  * **Roles Institucionales (`/gestion` → `gestor_riesgo`, `/campo` → `funcionario_campo`):** Rutas protegidas por middleware HTTP (`401/403`) con sesiones auditables en PostgreSQL.
* **Consentimiento Estricto (`acepta_notificaciones = True`) y Multicanalidad:**
  * Las notificaciones dirigidas a hogares específicos filtran obligatoriamente `acepta_notificaciones === true` en base de datos antes de invocar cualquier pasarela, registrando evidencia auditable en `notificaciones_log`.
  * **Adaptadores inclusivos:** Despacho por `canal_contacto_preferido` mediante **SMS en tiempo real**, **Bot Asistente en Telegram** impulsado por IA soberana **QVAC Fabric** (`tool_calls` sin enviar datos a nubes comerciales externas, diseñado en lenguaje claro para adultos mayores y migrable a WhatsApp Business API oficial) y **Ficha Familiar Imprimible** (`@media print`) para hogares con preferencia de visita presencial o sin conectividad.

---

## 5. Viabilidad Financiera, Operativa y Sostenibilidad Pública

`PulsoBQ` está diseñado para ser adoptado y sostenido por una Alcaldía o Secretaría de Gestión del Riesgo con presupuesto austero y un equipo técnico pequeño (1–2 ingenieros TI + equipo territorial existente):

* **Licenciamiento 100 % Open Source (`MIT`) y Cero Vendor Lock-in:** Construido sobre PostgreSQL, Node.js/TypeScript, Python, React y MapLibre GL JS (sin licencias GIS propietarias por asiento ni cobros por mapa base).
* **CAPEX Cero en Sensórica Nueva e Inferencia Soberana:** Aprovecha teléfonos móviles estándar (*PWA mobile-first* desde `360px`), cámaras existentes procesadas en borde (`apps/vision/` en CPU estándar), tunelización P2P directa sin nubes intermediarias (**Holesail / Pear**) e inferencia local/delegada en **QVAC** sin costos variables por token en APIs cerradas.
* **Despliegue Reproducible en Minutos:** Empaquetado con `docker-compose.yml` y `Dockerfile` unificado (compatible con infraestructura on-premise municipal o contenedores gestionados tipo Railway por `< USD $20/mes`), permitiendo actualización continua de datos mediante scripts Python documentados y auditables.
