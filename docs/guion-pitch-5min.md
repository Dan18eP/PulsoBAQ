# Guion de Pitch (5 min) y Banco de Q&A (5 min) — Pulso Barranquilla Previene (`PulsoBQ`)

**Duración total:** 5:00 min de exposición + 5:00 min de preguntas del jurado.  
**Equipo:** `Dan18eP`, `xclipsy`, `ddamago0`, `Yisus0708` (adaptable a 1 vocero principal o relevos por bloque).

---

## Parte 1: Guion Cronometrado (5 minutos)

### Bloque 1 (0:00 – 0:45) · El Problema y la Arquitectura Desacoplada
- **Mensaje clave:** Barranquilla enfrenta simultáneamente tres amenazas territoriales —inundaciones por arroyos, deslizamientos en ladera e incendios de cobertura vegetal— con datos dispersos entre Catastro, SISBÉN, POT y reportes en campo.
- **Propuesta:** `PulsoBQ` es una capa preventiva **open-source (MIT)** que conecta esas fuentes mediante ETL auditado sin obligar al Distrito a reemplazar sus sistemas misionales, separando desde el diseño la operación interna (**Ley 1523**) de la consulta ciudadana (**Ley 1581**).

### Bloque 2 (0:45 – 2:00) · Portal Ciudadano Público (`/consulta`) + Adulto Mayor
- **Demo en pantalla:** Abrir `http://localhost:5173/consulta` (sin login).
- **Puntos a mostrar:**
  1. **Cero PII:** solo agregados por zona/barrio (`14` zonas, `910` inmuebles, `21` críticos, `160` personas en áreas críticas), alertas vigentes por umbral de lluvia y mapa 2.5D/2D con arroyos oficiales (`414` de `417`).
  2. **Consulta Controlada de Ficha Familiar (`/ficha`):** ingreso de código sin exponer datos de terceros y actualización real de preferencias (`acepta_notificaciones` y canal preferido).
  3. **Accesibilidad Adulto Mayor (HU-14 + Bot Telegram):** abrir **Asistente Ciudadano** (`AA+ Letra Grande`, lectura por voz y botones de barrio con 1 toque) y mencionar el puente hacia el **Bot de Telegram** (`grammY` + QVAC Fabric).

### Bloque 3 (2:00 – 3:30) · Centro de Gestión del Riesgo (`/gestion`)
- **Demo en pantalla:** Iniciar sesión como `gestor_riesgo` → `/gestion`.
- **Puntos a mostrar:**
  1. **Auditoría ETL (`5/5`):** depuración automática de `915 → 910` registros (`5` duplicados, `3` coordenadas `lat/lon` invertidas, `6` barrios normalizados, `37` imputaciones y `30` obras `2026` sin visita).
  2. **Explicabilidad Ley 1523 (`0–100`):** al seleccionar un inmueble en el mapa 2.5D se muestran los `factores_explicativos` exactos de $\text{Amenaza} \times (0.55 V_F + 0.45 V_S) \times \text{Exposición}$.
  3. **Plan 14 Zonas y Simulador Antes vs. Después:** comparar `MITIGAR` vs. `REUBICAR` en COP y simular cómo `REUBICAR` lleva el factor de exposición a `0.00`, bajando el conteo de predios críticos y población vulnerable, con descarga directa de `prioritization.csv`.

### Bloque 4 (3:30 – 4:25) · Operación en Terreno (`/campo`) y Ficha Imprimible
- **Demo en pantalla:** Vista móvil (`390px`) como `funcionario_campo` → `/campo`.
- **Puntos a mostrar:**
  1. Cola priorizada con las `30` construcciones `2026` sin visita previa.
  2. Registro en **3 toques** (`Bueno / Regular / Malo` + nota + confirmar) persistido en PostgreSQL (`POST /api/campo/visitas`), recalculando el puntaje en vivo.
  3. **Ficha Familiar Imprimible (`@media print`):** hoja A4 en 1 página lista para entregar al hogar, sin datos personales sensibles.

### Bloque 5 (4:25 – 5:00) · Track Tether / Soberanía de Datos y Cierre
- **Puntos a mostrar:**
  1. **IA Soberana (`QVAC Fabric`):** resúmenes ejecutivos y ordenamiento accesible usando `tool_calls` estrictas sobre hechos ya calculados, sin enviar datos a nubes cerradas.
  2. **Visión en Borde (`apps/vision/`):** análisis `YOLOv8n` + `OpenCV` 100 % en RAM descartando el video crudo (`raw_media_discarded: true`).
  3. **Resiliencia P2P (`Holesail / Pear`) y Trazabilidad (`WDK`):** replicación de alertas públicas y ledger de incentivos desacoplado.
- **Cierre:** *«PulsoBQ convierte datos dispersos en decisiones explicables, auditables y humanas: prioriza vidas primero, protege la privacidad por ley y está listo para desplegarse hoy con licencia MIT.»*

---

## Parte 2: Banco de Preguntas y Respuestas (5 minutos Q&A)

1. **¿Los datos que muestran son reales de ciudadanos?**  
   *No.* Los `910` inmuebles y `1.220` hogares provienen del dataset sintético oficial del reto (`challenge/`), separado físicamente en `data/clean/` de las capas reales abiertas de **MiCiudad / datos.gov.co** (`data/open_data/`). Ninguna ruta pública expone nombres, cédulas ni teléfonos.
2. **¿Cómo garantizan que la IA (QVAC) no alucine puntajes o invente alertas?**  
   QVAC nunca calcula puntajes ni lee texto libre sin control. La fórmula **Ley 1523** corre en TypeScript determinista (`ley1523-engine.ts`), y QVAC solo recibe JSON agregado mediante `tool_calls` obligatorias y esquemas validados en servidor.
3. **¿Cómo cumplen la Ley 1581 de 2012 (Habeas Data)?**  
   Separación estricta por RBAC (`better-auth`): `/consulta` solo recibe agregados zonales y semáforos sin coordenadas prediales; cualquier campaña SMS/Telegram filtra obligatoriamente `acepta_notificaciones = true` en PostgreSQL y registra evidencia en `notificaciones_log`.
4. **¿Por qué Telegram y SMS además de la web?**  
   Muchos adultos mayores en zonas de riesgo no interpretan mapas 2.5D. Telegram actúa como asistente conversacional accesible (puente arquitectónico a WhatsApp Business Cloud API en producción), mientras el SMS cubre conectividad básica y la Ficha Imprimible cubre atención presencial.
5. **¿Cómo escala a toda Barranquilla o a otro municipio?**  
   El modelo usa estándares abiertos (`GeoJSON RFC 7946`, `EPSG:4326`, PostgreSQL + Drizzle, REST Hono) y configuración por tablas de umbrales y costos (`costos_referencia`), por lo que basta cargar el catálogo territorial del municipio en `scripts/clean_sample.py`.
