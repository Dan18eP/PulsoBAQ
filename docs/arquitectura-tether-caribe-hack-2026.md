# Arquitectura y Plan Maestro (v3.0): "Pulso Barranquilla Previene" (Territorio Previene)
**Evento:** Tether Caribe Hack 2026 — Hackatón Territorios Inteligentes  
**Reto Oficial:** *"Territorio Previene"* (Barranquilla Previene)  
**Documentos Relacionados:** [producto-casos-de-uso-y-ux.md](./producto-casos-de-uso-y-ux.md) · [arquitectura-tecnica-stack.md](./arquitectura-tecnica-stack.md) · [datos-contratos-y-flujo-demo.md](./datos-contratos-y-flujo-demo.md) · [documento-integracion-institucional.md](./documento-integracion-institucional.md)  
**Fechas:** 09 y 10 de diciembre de 2026  
**Sede:** Universidad Americana (Edificio Cosmos - Principal, Cl. 72 #41C-64, Barranquilla, Colombia)  
**Actores Clave:** Equipo de Gestión del Riesgo / Gerencia TIC & Equipo Técnico de Tether  

---

## 1. Resumen Ejecutivo y Visión Estratégica

### 1.1 El Problema Central y Marco Ley 1523 de 2012
En el territorio urbano, tres amenazas críticas ponen en riesgo directo viviendas y hogares:
1. **Inundación por desbordamiento:** En temporada de lluvias, los cauces y cuerpos de agua se desbordan en minutos en el **suroccidente, suroriente y la ribera del río**.
2. **Deslizamientos (remoción en masa):** Viviendas construidas sobre laderas del **suroccidente** con pendientes altas y, en muchos casos, ocupación informal.
3. **Incendios de cobertura vegetal:** En temporada seca, lotes con vegetación y zonas verdes cercanas a viviendas se incendian y amenazan construcciones vecinas.

Siguiendo la **Ley 1523 de 2012**, el riesgo combina **amenaza**, **exposición** y **vulnerabilidad** (física y social). Hoy la información está dispersa y no responde de forma explicable: **¿Qué zonas atiendo primero, con qué medida (`mitigar`, `reubicar`, `vigilar` o `comunicar`) y por qué?** y **¿Cuántos inmuebles críticos bajarían de nivel si se ejecuta el plan?**

### 1.2 Arquitectura en Dos Capas: Núcleo Institucional Liviano + Módulo de Campo Modular
Para maximizar tanto la **viabilidad de implementación por una entidad pública (15% de la rúbrica)** como la innovación del evento:
* **Capa 1 — Núcleo Institucional Web (100% autónomo sobre el dataset oficial, Mobile-First):** Opera directamente sobre el paquete de datos del reto (`910` inmuebles limpios, `1.220` hogares, `4.560` personas, `14` zonas `ZI/ZD/ZF`, eventos históricos, estaciones de lluvia y costos de referencia) con tecnologías abiertas, diseño **responsive mobile-first** y autenticación real por rol con **`better-auth`**. Incluye **limpieza auditada**, **roles Ley 1581 de 2012** (*Consulta Pública* `/`, *Gestión del Riesgo* `/gestion` y *Campo* `/campo`), **mapa 2.5D**, **lista priorizada**, **modelo multiplicativo explicable 0–100**, **plan por zona + costeo COP**, **alertas por umbral de lluvia** y **exportable oficial CSV**. Los datos abiertos reales (`MiCiudad` / `datos.gov.co`) se mantienen estrictamente separados del sample.
* **Capa 2 — Extensión Modular de Campo e Incentivos (`/campo` + Edge + Tether WDK):** Módulo desacoplado sobre la vista de campo para **visitas técnicas desde el celular** (priorizando las `30` construcciones `2026` sin visita técnica), notificaciones geolocalizadas con consentimiento (`acepta_notificaciones = True`) y liquidación opcional por lotes en **USD₮** (`@tetherto/wdk`) por `device_uuid`. El núcleo web nunca depende de esta capa para operar.

*(Nota de alcance: El procesamiento en tiempo real de imágenes satelitales o drones está fuera del alcance obligatorio del prototipo y se documenta en [documento-integracion-institucional.md](./documento-integracion-institucional.md) como ruta de crecimiento futuro).*

---

## 2. Stack Tecnológico e Integración por Capas

| Capa / Componente | Tecnología Implementada | Rol y Justificación Técnica |
| :--- | :--- | :--- |
| **Pipeline ETL & Calidad de Datos *(Obligatorio)*** | **Python (`csv` / `json` / `shapely`)** | Limpia y audita el sample oficial (`inmuebles.csv`, `hogares.csv`, `zonas_amenaza.geojson`): elimina `5` duplicados, corrige `3` lat/lon invertidas, normaliza `6` barrios en mayúsculas, documenta/imputa `37` vacíos y marca las `41` obras `2026` (`30` sin visita). |
| **Gemelo Digital 2.5D + Lista Priorizada *(Obligatorio)*** | **MapLibre GL JS (`maplibre-gl` v6.19)** + **OpenFreeMap (`liberty`)** + **Esri World Imagery** | Renderiza los `35` elementos de `zonas_amenaza.geojson` (polígonos alta/media + cauces), extruye en 2.5D los `910` inmuebles coloreados vía `feature-state` (`0–100`) y presenta la **lista priorizada con filtros**. |
| **Motor Multiplicativo, Plan y Costeo *(Obligatorio + Bonus Costeo)*** | **Node.js + TypeScript (`apps/api`, Hono + Drizzle + PostgreSQL en Docker)** | Calcula el puntaje explicable `0–100` con la fórmula multiplicativa Ley 1523, ordena las `14` zonas (`ZI/ZD/ZF`), simula **Antes vs. Después** (Reubicar lleva Exposición a `0`), costea con `costos_referencia.csv` y exporta el CSV oficial. |
| **Privacidad, RBAC y UX Mobile-First *(Obligatorio)*** | **`better-auth` + PostgreSQL + Consulta Pública (`/`, `/consulta`) + Gestión (`/gestion`) + Campo (`/campo`)** | Cumple la **Ley 1581 de 2012** con RBAC real en servidor y diseño **responsive mobile-first**: `/consulta` muestra solo agregados por zona/barrio; notificaciones filtran `acepta_notificaciones = True`. |
| **IA Local, Telegram, SMS y P2P *(Track QVAC + Bonus +5 pts)*** | **QVAC Fabric (`64.226.114.64`, `tool_calls`) + Bot Telegram (`grammY`) + SMS + Holesail/Pear** | Cero APIs en la nube cerradas. Bot accesible para adultos mayores con `tool_calls` sobre PostgreSQL, envío SMS a número de prueba y tunelización/sincronización P2P desacoplada (ver [arquitectura-tecnica-stack.md](./arquitectura-tecnica-stack.md)). |
| **Módulo de Campo y Visión *(Opcional / Bonus +5 pts)*** | **Vista `/campo` Mobile-First** + **FastAPI + YOLOv8n (`vision_worker.py`)** | Registra visitas técnicas reales en BD desde el celular (sobre todo las `30` construcciones `2026` sin visita) y añade análisis opcional en borde sin grabar video crudo en nube. |
| **Incentivos de Campo *(Opcional / Bonus Track Tether)*** | **Pear Runtime + `@tetherto/wdk` (`@tetherto/wdk-wallet-evm`, `@tetherto/wdk-policies`)** | Acumula reportes válidos por `device_uuid` con deduplicación espacio-temporal y ejecuta liquidaciones por lote en **USD₮** en ventana horaria. |

---

## 3. Extensión Opcional: Nodos Multiplataforma y Captura en Segundo Plano (*Bonus*)

### 3.1 Estrategia Multiplataforma (PC, Android e iOS)
Para unificar la captura de telemetría sin duplicar la lógica P2P ni criptográfica:
* **PC (Comercios, Colegios, Juntas Comunales):** Servicio local en Python (`vision_worker.py` + `qvac` `sdk-python`) leyendo cámaras CCTV/IP (RTSP/USB) y micrófono ambiental en segundo plano 24/7.
* **Android (Conductores y Vigías):** Módulo nativo en **Kotlin** con `qvac-sdk-kotlin` y servicio en primer/segundo plano para cámara, sensores IMU y audio.
* **iOS / iPhone (Restricciones reales de Apple):** Dado que Kotlin no cubre iOS y Apple restringe el acceso a la cámara cuando una app pasa a segundo plano o se bloquea la pantalla:
  * Se utiliza una capa nativa ligera en **Swift (`AVFoundation` / `AVAudioSession`)** conectada al mismo núcleo P2P (**Bare / Worklet**).
  * **Video:** Opera en **primer plano con modo conducción/atenuación de pantalla** (estilo *dashcam* con bloqueo de toques accidentales) y alertas por voz.
  * **Micrófono:** Configurado con `AVAudioSession` y *Background Mode* de audio para mantener detección acústica (lluvia intensa, frenadas bruscas, comandos de voz del vigía) incluso si el usuario cambia de aplicación.

### 3.2 Autenticidad Multimodal (Video + Micrófono) y Privacidad por Diseño
Combinar video y micrófono aporta contexto físico que la imagen sola no captura (golpe de lluvia fuerte, bocinas/frenadas ante arroyos, alerta verbal del conductor).
1. **Procesamiento en memoria y descarte inmediato:** Ni el video ni las conversaciones de pasajeros se almacenan o transmiten; solo se extraen metadatos estructurados.
2. **Prueba de Autenticidad (*Attestation*):** Cada reporte firmado incluye:
   * `device_uuid` (almacenado de forma segura en Keychain en iOS, Keystore en Android o archivo cifrado en PC).
   * `timestamp`, coordenadas GPS y velocidad.
   * `sensor_hash` (resumen criptográfico de la ventana de señales de video/audio/IMU para evitar *spoofing* o repetición de eventos).

---

## 4. Extensión Opcional: Acumulación por `device_uuid` y Liquidación Horaria en USD₮ (*Bonus Track Tether*)

En lugar de ejecutar micro-transacciones inmediatas evento por evento (lo cual expone la tesorería a spam, comisiones innecesarias y falsos positivos sin auditar), el sistema opera bajo un **ciclo de acumulación y corte horario**:

1. **Registro y Deduplicación por `device_uuid`:**
   * Cada evento válido detectado en una zona de amenaza suma un crédito pendiente (`PENDING`) asociado al `device_uuid` del nodo colaborador.
   * Si el mismo `device_uuid` reporta el mismo evento dentro de una misma ventana espacial/temporal (ej. < 60 segundos y < 50 metros), se deduplica automáticamente antes de acreditar saldo.
2. **Ventana Horaria Configurada por la Empresa/Entidad:**
   * La entidad define una hora de corte (ej. cada hora en punto `HH:00` o corte programado) gobernada por **`@tetherto/wdk-policies`** (tope máximo de USD₮ por `device_uuid`/hora y validación de umbral mínimo de confianza).
3. **Ejecución Consolidada con Tether WDK:**
   * Al llegar la hora programada, el *worker* de liquidación agrupa todos los eventos aprobados por `device_uuid` en **una única transferencia consolidada en USD₮** por dispositivo.
   * Marca los eventos como `PAID` junto con su `txHash` verificable en blockchain; si algún nodo supera límites o falla la red, pasa a estado `HELD` / `RETRY` sin detener el resto del lote.

---

## 5. Herramienta Web: Gemelo Digital 2.5D ("Pulso Barranquilla Previene")

### 5.1 Módulo 1: Mapa Interactivo, Roles Ley 1581 y Filtros
Sobre **MapLibre GL JS v6.19** con capa satelital (`Esri World Imagery`) y polígonos/cauces de `zonas_amenaza.geojson`:
* **Separación de Roles y RBAC (`better-auth`, Ley 1581 de 2012, ver [producto-casos-de-uso-y-ux.md](./producto-casos-de-uso-y-ux.md)):**
  * **Rol Consulta Pública / Familia (`/` y `/consulta`):** Acceso público sin login obligatorio; muestra **exclusivamente datos agregados por zona o barrio** (nivel de riesgo, recomendaciones y alertas abiertas), más consulta controlada de ficha familiar sin exponer datos de terceros.
  * **Rol Gestión del Riesgo (`/gestion`):** Acceso autenticado (`gestor_riesgo`) con detalle por `id_inmueble`, desglose de hogares/SISBÉN, lista priorizada, simulación del plan, costeo y consola de alertas/visitas.
  * **Rol Funcionario de Campo (`/campo`):** Acceso autenticado (`funcionario_campo`) mobile-first para registrar visitas técnicas reales en BD (recalculando el riesgo en `/gestion`) y mostrar fichas familiares en terreno.
* **Lista priorizada de inmuebles y filtros obligatorios:** Tabla/panel ordenado de mayor a menor riesgo (`1..910`) con filtros sincronizados por `localidad`, `barrio`, `zona` (`id_zona`: `ZI-01..07`, `ZD-01..05`, `ZF-01..02`), `tipo_amenaza` y construcciones nuevas (`anio_construccion_aprox = 2026`, destacando las `30` sin visita técnica).
* **Extrusión 2.5D y Escala de Riesgo (`0–100`):** Cada inmueble limpio (`910`) se extruye desde su punto `(latitud, longitud)` con huella proporcional a `area_construida_m2` y altura `num_pisos * 3.2 m`:
  * `0 – 39` (**Bajo**): Verde (`#22c55e`)
  * `40 – 69` (**Moderado / Medio**): Ámbar (`#eab308`)
  * `70 – 84` (**Alto**): Naranja intenso (`#f97316`)
  * `85 – 100` (**Crítico**): Rojo brillante (`#ef4444`)

### 5.2 Módulo 2: Motor de Riesgo Multiplicativo Explicable (0–100), Población Vulnerable y Exportable
Calculado directamente sobre las variables reales del sample (`inmuebles.csv` + `hogares.csv` + `eventos_historicos.csv`), siguiendo la fórmula multiplicativa de la **Ley 1523 de 2012**:

$$\text{Riesgo} = \text{Amenaza} \times (w_1 \cdot \text{Vulnerabilidad Física} + w_2 \cdot \text{Vulnerabilidad Social}) \times \text{Exposición}$$

* **Amenaza ($A$):** `nivel_amenaza` del sitio, `distancia_cauce_m` (inundación), `distancia_vegetacion_m` (incendio), `pendiente_terreno_pct` (deslizamiento) y densidad de `eventos_historicos.csv` en el `id_zona`.
* **Vulnerabilidad Física ($V_F$, $w_1 = 0.55$):** `material_predominante`, `estado_estructural`, `tipo_ocupacion` (`Informal` vs. `Formal`), `tiene_alcantarillado`, `tiene_muro_contencion` y `eventos_previos`.
* **Vulnerabilidad Social ($V_S$, $w_2 = 0.45$):** `grupo_sisben` (`A/B/C/D`), `tenencia`, `menores_5`, `adultos_mayores` y `personas_discapacidad`.
* **Exposición ($E$):** `num_personas`, `num_hogares` y `anio_construccion_aprox` (`2026` sin visita). Al hacer clic en cualquier inmueble del mapa o la lista priorizada, la UI muestra **exactamente qué factores elevaron su puntaje** (ej. material precario, falta de alcantarillado, `menores_5`, adultos mayores o discapacidad).
* **Indicadores Obligatorios y Exportable CSV:** El tablero reporta en vivo inmuebles y personas por nivel de riesgo, además del conteo específico de **menores de 5 años**, **adultos mayores** y **personas con discapacidad en riesgo crítico**, e incluye descarga directa del CSV obligatorio (`id_inmueble, puntaje, nivel, posicion_priorizacion`).

### 5.3 Módulo 3: Plan por Zona (`14` Zonas), Costeo y Simulador Antes vs. Después
Agrupa los `910` inmuebles por su **`id_zona` oficial (`ZI-01..07`, `ZD-01..05`, `ZF-01..02`)** y responde en pantalla a las dos preguntas clave del reto:

1. **¿Qué zonas atiendo primero, con qué medida y por qué?**
   * **Orden de intervención (`#1` a `#14`):** Priorizado por cantidad de inmuebles críticos, población vulnerable (`menores_5`, `adultos_mayores`, `personas_discapacidad`), historial de emergencias y reducción neta estimada.
   * **Reglas transparentes para las 4 medidas oficiales:**
     * **Reubicar:** Predios en amenaza crítica (`nivel_amenaza = alta`, alta pendiente o cercanía extrema al cauce) con ocupación informal y mal estado estructural donde la obra no garantiza habitabilidad segura.
     * **Mitigar:** Zonas con riesgo alto/crítico intervenibles con obra física (muro de contención, drenaje en ladera, canalización/limpieza de cauce, mejoramiento estructural o franja cortafuego).
     * **Vigilar y controlar ocupación:** Zonas con construcciones nuevas (`anio_construccion_aprox = 2026`, especialmente las `30` sin visita técnica), expansión informal reciente o exposición vial/pluvial activa.
     * **Comunicar a las familias:** Capa transversal en zonas moderadas y priorizadas, respetando estrictamente **`acepta_notificaciones = True`** (`992` de `1.220` hogares) para mensajes directos por `canal_contacto_preferido`, y alertas zonales abiertas para toda la comunidad.
   * **Porqué explicable:** Cada zona muestra sus variables determinantes (ej. *"ZI-04: 28 predios críticos, 14 menores de 5 años en crítico, distancia media al cauce 18 m y umbral de lluvia 20 mm/h"*).
2. **¿Cuántos inmuebles críticos bajarían de nivel si se ejecuta el plan?**
   * **Simulador Antes vs. Después por componente:** Recalcula la fórmula multiplicativa `0–100` aplicando el efecto real de cada medida (ej. muro/canalización reduce $A$; mejoramiento reduce $V_F$; **reubicación lleva la exposición $E$ a cero**; vigilar/comunicar reducen exposición y vulnerabilidad social), soportando simulación **por zona**, **Fase 48h (`Vigilar` + `Comunicar`)**, **Fase Estructural (`Mitigar` + `Reubicar`)** o **Plan Completo**.
   * **Metas cuantitativas:** Reporta cuántos inmuebles críticos (`85–100`) y cuántas personas —incluyendo **menores de 5, adultos mayores y personas con discapacidad**— bajan de nivel al ejecutar el plan.
   * **Bonus de Costeo (`costos_referencia.csv`):** Estima la inversión en **COP** por zona y compara el costo/beneficio entre **Mitigar** (mejoramiento + obra) vs. **Reubicar** (VIP/VIS `$135M COP/vivienda`).

### 5.4 Módulos Bonus Integrados (+5 pts)
* **Alerta Temprana de Lluvia por Umbral:** Reproduce la serie real `lluvia_horaria_sep2026.csv` (`2.880` registros) sobre las `4` estaciones (`estaciones_lluvia.csv`) y dispara alertas automáticas cuando la lluvia horaria supera el `umbral_lluvia_mm_h` de la zona (`20–40 mm/h`).
* **SMS en Tiempo Real (números de prueba) + Bot Asistente en Telegram:** Envío de SMS en vivo a números de prueba del equipo filtrando estrictamente `acepta_notificaciones = True` (`992/1.220` hogares), más un **bot asistente en Telegram** pensado para adultos mayores y ciudadanos (consultas en lenguaje natural por barrio/zona, alertas en vivo y puente arquitectónico hacia WhatsApp en producción).
* **Ficha Imprimible para la Familia:** Vista limpia lista para imprimir (`window.print()`) con el nivel de riesgo del inmueble, acciones concretas de preparación y qué hacer ante la amenaza de su zona.
* **Visitas de Campo desde el Celular (`/campo`):** Permite al funcionario de campo registrar visitas técnicas reales en BD (atacando las `30` construcciones `2026` sin inspección de las `41` totales), con opción modular de liquidación de incentivos comunitarios en **USD₮** (`@tetherto/wdk`).

---

## 6. Extensión Opcional: Worker de Visión (`vision_worker.py` Actualizado) (*Bonus*)

El servicio existente en FastAPI (`http://127.0.0.1:8090`) se optimiza eliminando por completo `FastALPR` y detección de placas, enfocando el 100% de la CPU en el reto:

1. **Rama 1 — Exposición Humana y Vehicular (`YOLOv8n + ByteTrack`):**
   * Conteo en tiempo real de `pedestrian`, `bicycle`, `car`, `motorcycle`, `bus`, `truck` dentro de zonas de amenaza para calcular exposición de vidas/vehículos (ej. vehículos circulando frente a un arroyo próximo a desbordarse).
2. **Rama 2 — Detección Ambiental Ligera (`OpenCV + QVAC`):**
   * **Incendio vegetal:** Detección de columnas de humo (baja saturación HSV + movimiento ascendente en horizonte) y focos de llama (alta luminancia `Cr > 150, Cb < 120` con parpadeo).
   * **Inundación / Desbordamiento:** Pérdida de textura del asfalto en la ROI vial (varianza de Laplaciano baja = espejo de agua) combinada con detención de flujo vehicular en ByteTrack.
   * **Deslizamiento:** Variación brusca en taludes o validación local de evidencia fotográfica comunitaria.

---

## 7. Viabilidad Financiera y Flujo de Demo en Vivo (48 Horas)

### 7.1 Viabilidad para Entidad Pública (CAPEX / OPEX)
* **Núcleo municipal sin licencias propietarias:** Opera con stack web abierto (`MapLibre`, `React`, `Python`/`Node`) sobre los archivos oficiales (`CSV`/`GeoJSON`), operable por un equipo técnico pequeño sin capacitación extensa.
* **Extensión de campo CAPEX cero (opcional):** Reutiliza smartphones de funcionarios en `/campo` y cámaras existentes sin instalar sensores en postes; los incentivos en **USD₮** con **Tether WDK** son configurables por ventana horaria y topes de política.

### 7.2 Guion de Pitch y Demo en Vivo (5 Minutos + 5 Minutos de Preguntas)
1. **Calidad de Datos y Ley 1581 (0:00 – 1:00):** Mostrar el reporte automático de limpieza del sample (`5` duplicados, `3` lat/lon invertidas, `6` barrios en mayúsculas, `37` vacíos y `41` obras `2026` — `30` sin visita) y la separación real (`better-auth` RBAC) entre **Consulta Pública (`/`, solo agregados)**, **Gestión (`/gestion`)** y **Campo (`/campo`)** en vista mobile-first.
2. **Mapa 2.5D, Lista Priorizada y Riesgo Multiplicativo Explicable (1:00 – 2:20):** Navegar las `14` zonas (`ZI`, `ZD`, `ZF`) y los `910` inmuebles 2.5D con lista priorizada y filtros; abrir un predio crítico para mostrar su puntaje multiplicativo Ley 1523 (`0–100`), factores exactos que elevaron el riesgo, ficha familiar imprimible y el tablero de **menores de 5 años, adultos mayores y discapacidad en riesgo crítico**.
3. **Plan por Zona, Simulador Antes vs. Después y Costeo (2:20 – 4:00):** Responder en vivo las dos preguntas del reto: ranking `#1..#14`, reglas para **Mitigar / Reubicar / Vigilar / Comunicar**, comparativa COP (`costos_referencia.csv`), simulador **Antes vs. Después** (Reubicar llevando exposición a `0`), meta de cuántos inmuebles críticos y personas bajan de nivel y descarga del CSV oficial.
4. **Cierre de Alto Impacto — Bonus (+5 pts & Inclusión + Separación Datos Abiertos) (4:00 – 5:00):** Disparar alerta con `lluvia_horaria_sep2026.csv` sobre `umbral_lluvia_mm_h`, enviar **SMS en tiempo real** a número de prueba respetando `acepta_notificaciones = True` y consultar en vivo el **Bot de Telegram** (puente accesible para adultos mayores hacia WhatsApp); registrar una visita real en `/campo` viendo el recálculo en `/gestion`, mostrar el contexto separado de Datos Abiertos (`MiCiudad` / `datos.gov.co`) y mencionar `YOLOv8n` + Tether WDK como extensión modular.
