# Arquitectura y Plan Maestro (v2.0): Red de Inteligencia Preventiva Descentralizada — "Pulso Barranquilla Previene"
**Evento:** Tether Caribe Hack 2026  
**Reto Oficial:** Barranquilla Previene — *Una ciudad inteligente se anticipa al riesgo*  
**Fechas:** 09 y 10 de diciembre de 2026  
**Sede:** Universidad Americana (Edificio Cosmos - Principal, Cl. 72 #41C-64, Barranquilla, Colombia)  
**Actores Clave:** Gerencia TIC / Oficina de Gestión del Riesgo de Barranquilla & Equipo Técnico de Tether  

---

## 1. Resumen Ejecutivo y Visión Estratégica

### 1.1 El Problema Central: Reactividad Tardía y Altos Costos de Monitoreo
En Barranquilla, tres amenazas críticas ponen en riesgo directo viviendas y hogares:
1. **Inundación por desbordamiento:** En temporada de lluvias, los cauces y arroyos se desbordan en cuestión de minutos en el **suroccidente, suroriente y la ribera del río**.
2. **Deslizamientos en laderas:** Viviendas ubicadas en laderas del **suroccidente** sobre terrenos inestables, muchas veces con ocupación informal.
3. **Incendios de cobertura vegetal:** En temporada seca, lotes con vegetación acumulada se incendian y amenazan rápidamente a las viviendas vecinas.

Las soluciones tradicionales de *Smart Cities* fracasan al intentar resolver esto por tres barreras estructurales:
* **Altísimo costo de capital (CAPEX):** Instalar estaciones hidrometeorológicas, sensores geotécnicos y cámaras industriales en cada ladera, lote y canal requiere presupuestos millonarios y meses de obra civil.
* **Costos operativos en la nube (OPEX) y latencia:** Transmitir video continuo 24/7 a servidores centrales cuesta millones al mes y falla justo cuando las tormentas o incendios saturan las redes.
* **Datos desconectados sin priorización accionable:** Las autoridades tienen capas estáticas de amenaza, pero carecen de telemetría hiperlocal en tiempo real para responder la pregunta clave: **¿Dónde intervenir primero, con qué medida y en qué orden?**

### 1.2 La Propuesta de Valor: "Pulso Barranquilla Previene" (Infraestructura CAPEX Cero)
Transformamos a Barranquilla en una **Ciudad Inteligente que se anticipa al riesgo** sin instalar un solo sensor nuevo en postes ni obras civiles invasivas.

Conectamos la capacidad de cómputo y las cámaras que **ya existen** en los smartphones de conductores/vigías comunitarios y en los sistemas CCTV/IP de comercios, tiendas de barrio y colegios cercanos a zonas de amenaza, combinándolos con los datos abiertos de **amenaza, inmuebles y hogares**:

* **Procesamiento en el borde (*Edge AI* con QVAC SDK v0.26.0):** Todo el análisis de video y audio (crecida de arroyos, humo/fuego en lotes, deslizamientos en laderas y conteo de exposición humana/vehicular) ocurre localmente en el dispositivo. **El video y audio crudos nunca se graban ni se suben a la nube.**
* **Distribución P2P sin servidores centrales (Pear Runtime / Bare):** Los metadatos estructurados, firmados y atestiguados por `device_uuid` viajan en milisegundos hacia el **Gemelo Digital 2.5D Satelital** mediante redes *Peer-to-Peer* resilientes.
* **Liquidación Programada por Lotes en USD₮ (Tether WDK):** Para evitar spam de transacciones, picos de comisiones o pagos por falsos positivos, los eventos válidos se acumulan por `device_uuid` y se liquidan automáticamente en **USD₮** dentro de una ventana horaria definida por la empresa/entidad.

---

## 2. Stack Tecnológico Real e Integración (`github.com/tetherto` + Stack Base)

| Capa / Componente | Tecnología Implementada | Rol y Justificación Técnica |
| :--- | :--- | :--- |
| **Gemelo Digital 2.5D Satelital** | **MapLibre GL JS (`maplibre-gl` v6.19)** + Vector Tiles **OpenFreeMap (`liberty`)** + **Esri World Imagery** | Combina terreno satelital real (para apreciar laderas, cauces y lotes baldíos) con extrusiones 2.5D (`building-3d` / `viaquilla-buildings-3d`) coloreadas dinámicamente vía `feature-state` según el índice de riesgo `0–100`. |
| **Worker de Visión y Exposición (*Edge*)** | **FastAPI + OpenCV + YOLOv8n + ByteTrack** (`vision_worker.py`) + **`tetherto/qvac` (`sdk-v0.26.0`)** | Reutiliza el pipeline existente en `http://127.0.0.1:8090` (`/stream/{camera_id}` y `/api/alerts`), eliminando FastALPR/placas para enfocarse 100% en: (1) **Exposición humana y vehicular** (`pedestrian`, `car`, `motorcycle`, `bus`, `bicycle`) y (2) **Detección visual ligera** de agua/desbordamiento, humo/fuego y movimiento en laderas. |
| **Motor de Explicabilidad Local** | **`tetherto/qvac` (`packages/rag` + GGUF)** | Indexa localmente los datos de **amenaza, inmuebles y hogares** junto con protocolos de Gestión del Riesgo para generar explicaciones auditables sobre **por qué priorizar una zona** y simular la reducción de riesgo sin APIs externas. |
| **Red P2P y Aislamiento Criptográfico** | **Pear Runtime + `tetherto/pear-wrk-wdk`** | Sincroniza telemetría P2P entre nodos y aísla la lógica de billeteras WDK dentro de un **Bare Worklet** en segundo plano, protegiendo llaves privadas y evitando bloqueos de interfaz. |
| **Acumulación por UUID y Pagos en Lote** | **`@tetherto/wdk` + `@tetherto/wdk-policies` + `@tetherto/wdk-pricing-provider`** | Acumula créditos verificados por `device_uuid` con deduplicación espacio-temporal y ejecuta transferencias en lote en **USD₮** al cumplirse la ventana horaria configurada, aplicando topes por nodo y conversión COP ↔ USD₮. |

---

## 3. Arquitectura de Nodos Multiplataforma y Captura en Segundo Plano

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

## 4. Sistema de Acumulación por `device_uuid` y Liquidación Horaria en USD₮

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

## 5. Herramienta Web: Gemelo Digital 2.5D Satelital ("Barranquilla Previene")

### 5.1 Módulo 1: Mapa Interactivo Satelital + Extrusión 2.5D por Riesgo
Sobre la base existente en **MapLibre GL JS v6.19**:
* **Capa Base Satelital (`Esri World Imagery`):** Insertada debajo de `building-3d` / `viaquilla-buildings-3d`, ocultando los rellenos planos del estilo `liberty` para visualizar la topografía real de laderas del suroccidente, cauces de arroyos, ribera del río y lotes con vegetación seca.
* **Selector de Amenazas:** Permite conmutar entre **Inundación**, **Deslizamiento** e **Incendio de cobertura vegetal**.
* **Intensidad de Color en Viviendas 2.5D (`feature-state.risk_score`):**
  * `0 – 39` (**Bajo**): Verde (`#22c55e`)
  * `40 – 69` (**Moderado**): Ámbar (`#eab308`)
  * `70 – 84` (**Alto**): Naranja intenso (`#f97316`)
  * `85 – 100` (**Crítico**): Rojo brillante (`#ef4444`)

### 5.2 Módulo 2: Motor de Riesgo Explicable (Puntaje 0 a 100)
Cada inmueble en zona de amenaza calcula su puntaje $R \in [0, 100]$ combinando datos catastrales con telemetría en vivo:

$$R = w_A \cdot A_{	ext{dinámica}} + w_F \cdot V_{	ext{física}} + w_S \cdot V_{	ext{social}}$$

* **$A_{	ext{dinámica}}$ (Amenaza):** Nivel base del polígono de inundación, deslizamiento o incendio, incrementado en tiempo real cuando los nodos **QVAC** detectan humo, agua desbordada o lluvia intensa en esa geocerca.
* **$V_{	ext{física}}$ (Vulnerabilidad Física):** Tipo de construcción, materialidad del techo/muros y proximidad directa al cauce, talud o lote vegetal.
* **$V_{	ext{social}}$ (Vulnerabilidad Social + Exposición):** Densidad de hogares vulnerables más el **Índice de Exposición Humana y Vehicular** (`pedestrian`, `car`, `motorcycle`, `bus`) medido en vivo por `YOLOv8n + ByteTrack` en vías adyacentes.
* **Explicabilidad con QVAC RAG:** Al seleccionar un predio o zona, explica el desglose exacto del puntaje en lenguaje natural.

### 5.3 Módulo 3: Plan por Zona, Reglas de Decisión y Simulador de Impacto
Agrupa los predios por **Subzona / Barrio + Amenaza dominante** (cruzando `Barrios POT` `qui6-qeux` con los polígonos de amenaza de MiCiudad) y responde directamente en pantalla a las dos preguntas clave del reto:

1. **¿Qué zonas atiendo primero, con qué medida y por qué?**
   * **Orden de intervención (`#1, #2, #3...`):** Calculado por concentración de inmuebles críticos (`score >= 85`), hogares/personas expuestas y ganancia neta de mitigación.
   * **Reglas transparentes de asignación (`Mitigar`, `Reubicar`, `Vigilar`, `Comunicar`):**
     * **Reubicar:** Predios en amenaza crítica (`A >= 80`) sobre ronda directa de arroyo o talud inestable con alta informalidad, donde la obra física no garantiza seguridad habitable.
     * **Mitigar:** Zonas con amenaza y vulnerabilidad física altas pero intervenibles mediante obra/acción directa (limpieza o canalización de cauce, estabilización de talud, línea cortafuego y despacho de bomberos).
     * **Vigilar:** Zonas con riesgo intermitente o alto flujo expuesto (cruces de arroyos, caños, bordes de ribera) que requieren monitoreo continuo vía CCTV/`/vigia` y cierre preventivo.
     * **Comunicar:** Capa preventiva y de preparación comunitaria (alertas geolocalizadas hacia `/vigia` con puntos de encuentro y rutas de evacuación reales de `9hmq-wa9y`).
   * **Porqué explicable:** Cada zona muestra los factores exactos que dispararon su prioridad (ej. *"42 predios críticos, 118 hogares expuestos, arroyo no canalizado a < 20 m y lluvia acumulada 72h"*).
2. **¿Cuántos inmuebles críticos bajarían de nivel si se ejecuta el plan?**
   * **Simulador Antes vs. Después por componente:** En lugar de restar un número fijo, cada medida reduce de forma auditada los componentes de la fórmula ($A$, $V_{\text{física}}$, $V_{\text{social}}$): **Mitigar** reduce $A$ y $V_{\text{física}}$; **Reubicar** retira la exposición crítica del hogar; **Vigilar** reduce exposición humana/vehicular en vivo; y **Comunicar** reduce $V_{\text{social}}$.
   * **Modos de simulación:** Permite activar **zonas individuales (`#1, #2, #3...`)**, alternar entre **Fase 1 (Respuesta 48h: `Vigilar` + `Comunicar`)** vs. **Fase 2 (Estructural: `Mitigar` + `Reubicar`)**, o ejecutar el **Plan Completo**, mostrando en vivo la transición de edificios 2.5D en el mapa y el conteo exacto de **inmuebles críticos que bajan de nivel** y **hogares protegidos**.
   * **Ejecución en campo:** Al aprobar medidas de **Vigilar** o **Comunicar**, `/alcaldia` despacha las alertas geolocalizadas a `/vigia` y prioriza las recompensas en **USD₮ (Tether WDK)** dentro de esa geocerca.

---

## 6. Arquitectura del Worker de Visión (`vision_worker.py` Actualizado)

El servicio existente en FastAPI (`http://127.0.0.1:8090`) se optimiza eliminando por completo `FastALPR` y detección de placas, enfocando el 100% de la CPU en el reto:

1. **Rama 1 — Exposición Humana y Vehicular (`YOLOv8n + ByteTrack`):**
   * Conteo en tiempo real de `pedestrian`, `bicycle`, `car`, `motorcycle`, `bus`, `truck` dentro de zonas de amenaza para calcular exposición de vidas/vehículos (ej. vehículos circulando frente a un arroyo próximo a desbordarse).
2. **Rama 2 — Detección Ambiental Ligera (`OpenCV + QVAC`):**
   * **Incendio vegetal:** Detección de columnas de humo (baja saturación HSV + movimiento ascendente en horizonte) y focos de llama (alta luminancia `Cr > 150, Cb < 120` con parpadeo).
   * **Inundación / Desbordamiento:** Pérdida de textura del asfalto en la ROI vial (varianza de Laplaciano baja = espejo de agua) combinada con detención de flujo vehicular en ByteTrack.
   * **Deslizamiento:** Variación brusca en taludes o validación local de evidencia fotográfica comunitaria.

---

## 7. Viabilidad Financiera y Flujo de Demo en Vivo (48 Horas)

### 7.1 Comparativa CAPEX / OPEX
* **Hardware nuevo:** **$0 COP** (usa cámaras CCTV existentes de comercios y smartphones de vigías/conductores).
* **Inferencia en nube:** **$0 COP** (ejecución local en QVAC v0.26.0 + `vision_worker.py` y transporte P2P en Pear).
* **Tesorería controlada:** Pagos consolidados por `device_uuid` en ventana horaria mediante **Tether WDK**, evitando fugas por eventos duplicados o no validados.

### 7.2 Guion de Demo en 3 Minutos
1. **Mapa 2.5D Satelital + Riesgo Explicable (0:00 – 0:50):** Mostrar Barranquilla con capa satelital real y edificios 2.5D coloreados por riesgo (`0–100`), alternando entre **Inundación**, **Deslizamiento** e **Incendio**, y haciendo clic en un predio crítico para ver el desglose ($A$, $V_{\text{física}}$, $V_{\text{social}}$).
2. **Plan por Zona y Simulador Antes vs. Después (0:50 – 1:50):** Responder en vivo las dos preguntas del reto: mostrar el ranking `#1, #2, #3` con su medida (**Mitigar / Reubicar / Vigilar / Comunicar**) y su *porqué*, activar el simulador (por zona, Fase 48h o Plan Completo) y mostrar cuántos inmuebles críticos bajan de **Rojo** a **Naranja/Amarillo/Verde** en el mapa 2.5D.
3. **Ejecución en Campo: Visión/Vigía + Retorno + Corte USD₮ WDK (1:50 – 3:00):** Mostrar `/stream/{camera_id}` y `/vigia` detectando humo o crecida de arroyo, enviar la alerta con punto de encuentro y ruta de evacuación real (`9hmq-wa9y`) hacia `/vigia`, y ejecutar **"Simular Corte Horario USD₮"** para liquidar en lote los créditos por `device_uuid` con **Tether WDK**.
