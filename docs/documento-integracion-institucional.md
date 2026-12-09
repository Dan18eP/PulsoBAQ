# Documento de Integración Institucional — "Pulso Barranquilla Previene"
**Reto:** Hackatón Territorios Inteligentes — *Territorio Previene*  
**Máximo:** 3 páginas (Especificación técnica y operativa para adopción municipal)

---

## 1. Integración con Sistemas Institucionales Existentes

La plataforma utiliza desacoplamiento por API REST y estándares geoespaciales abiertos para conectarse sin reemplazar los sistemas vigentes de la entidad territorial:

| Sistema Institucional | Información Consumida / Sincronizada | Mecanismo de Integración |
| :--- | :--- | :--- |
| **Catastro Multipropósito / GIS Distrital (`MiCiudad`)** | Geometrías de construcciones (`MapServer/310`), polígonos de informalidad, uso, estrato y avalúo. | Conector REST/GeoJSON (`ArcGIS REST ?f=geojson&outSR=4326` o OGC API Features) mediante llave `codigo_predial` / `id_inmueble`. |
| **SISBÉN IV / Registro Social de Hogares** | Composición del hogar, menores de 5 años, adultos mayores, discapacidad y grupo SISBÉN (`A–D`). | Sincronización batch cifrada o vista anonimizada por `id_inmueble` con token de servicio restringido al rol **Funcionario**. |
| **POT y Gestión del Riesgo (`Amenazas` + `UNGRD`)** | Polígonos de inundación, remoción en masa, cobertura vegetal, cauces oficiales y `9hmq-wa9y` (puntos de encuentro y rutas). | Carga periódica en GeoJSON (`EPSG:4326`) versionada por vigencia del POT y actualización de eventos históricos. |
| **Atención de Emergencias (Bomberos / Gestión del Riesgo / Pluviometría)** | Estaciones de lluvia (`umbral_lluvia_mm_h`), alertas tempranas, visitas técnicas de campo y despacho operativo. | Webhooks JSON y endpoints REST (`/api/alerts/rain`, `/api/visits`) compatibles con tableros 123 / Sala de Crisis. |

---

## 2. Estándares, Formatos y APIs Abiertas

* **Datos espaciales:** GeoJSON (`RFC 7946`) en sistema de referencia **WGS84 (`EPSG:4326`)** para zonas de amenaza, cauces e inmuebles.
* **Intercambio tabular y entregables:** CSV UTF-8 (`id_inmueble, puntaje, nivel, posicion_priorizacion`) y JSON tipado vía **API REST** documentada (OpenAPI/Swagger):
  * `GET /api/zones/plan` — Ranking de zonas (`#1..#N`), medida, justificación y costeo COP.
  * `POST /api/plan/simulate` — Simulación **Antes vs. Después** por zona, fase o plan completo.
  * `GET /api/export/prioritization.csv` — Descarga oficial de priorización de inmuebles.
  * `GET /api/public/summary` — Endpoint público restringido exclusivamente a agregados por zona/barrio.

---

## 3. Ciclo de Actualización y Escalamiento Futuro (Satélite / Drones / Río / Campo)

1. **Actualización de línea base (Mensual / Trimestral):** Catastro (`MiCiudad`, paginando por cuadrantes/códigos vía `ArcGIS REST` + `shapely`), SISBÉN y POT se ingieren mediante pipeline ETL idempotente con auditoría automática de calidad (duplicados, coordenadas invertidas, normalización toponímica y valores faltantes).
2. **Actualización operativa diaria / horaria y modelado del Río Magdalena:**
   * Lecturas pluviométricas (`lluvia_horaria` / estaciones locales o `Open-Meteo` multi-coordenada para **Barranquilla** y puntos aguas arriba en **Calamar/Suán** y **El Banco/Magangué**) evaluadas cada hora contra `umbral_lluvia_mm_h` y estacionalidad/marea en Bocas de Ceniza para estimar efecto remanso.
   * Visitas técnicas desde dispositivos móviles (`/campo`) actualizando `fecha_ultima_visita` y estado estructural en campo (con módulo opcional de visión en borde `YOLOv8n` e incentivos en USD₮ vía Tether WDK).
3. **Crecimiento hacia imágenes satelitales o drones (Roadmap post-hackatón):** El esquema ya identifica construcciones recientes (`anio_construccion_aprox = 2026`, `30` de `41` sin visita técnica). En una segunda fase institucional, un servicio externo de detección de cambios sobre ortofotos de drones o imágenes satelitales emitirá polígonos candidatos vía `POST /api/candidates/new-constructions` para programar visitas de control de ocupación (`Vigilar`).

---

## 4. Canales de Notificación a Familias, SMS y Asistente Conversacional

* **Regla de canal preferido (`hogares.csv`):** El motor enruta el mensaje según `canal_contacto_preferido` (`WhatsApp`, `SMS`, `Llamada` o `Visita presencial`) mediante adaptadores intercambiables (pasarela SMS en tiempo real con números de prueba en el piloto, **Bot Asistente en Telegram** para la demo por rapidez de despliegue y **WhatsApp Business Cloud API** como adaptador institucional de producción).
* **Inclusión de adultos mayores:** El asistente conversacional permite preguntar en lenguaje natural por el estado agregado del barrio/zona, recibir recomendaciones claras de *"qué hacer"* y consultar su ficha controlada sin navegar mapas complejos.
* **Alertas generales por zona:** Ante superación de `umbral_lluvia_mm_h` (ej. *"Lluvia sobre el umbral de 20 mm/h en la zona ZI-04"*), se emiten alertas comunitarias abiertas por zona (web, SMS de prueba y Telegram) sin requerir datos personales.
* **Ficha familiar imprimible:** Generación directa desde el navegador para entrega puerta a puerta en zonas con baja conectividad o preferencia de visita presencial.

---

## 5. Protección de Datos Personales y Cumplimiento Ley 1581 de 2012

1. **Minimización de datos:** El sistema no almacena ni requiere nombres completos, cédulas ni teléfonos sin enmascarar para calcular el riesgo ni priorizar zonas.
2. **Separación estricta de roles:**
   * **Consulta Pública (`/` y `/consulta`):** Expone exclusivamente estadísticas agregadas por zona o barrio. Bloquea a nivel de API cualquier dato de `hogares.csv` o coordenadas individuales de familias.
   * **Funcionarios (`/gestion` y `/campo`):** Acceso autenticado (`better-auth`, RBAC) para gestión del plan, visitas técnicas y fichas familiares.
3. **Consentimiento informado (Habeas Data):** Los envíos de mensajes dirigidos a un hogar específico verifican obligatoriamente `acepta_notificaciones === true` antes de encolar cualquier notificación.
