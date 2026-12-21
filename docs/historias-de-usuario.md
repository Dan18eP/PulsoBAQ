# Historias de Usuario (HUs), Asignación por Colaborador y Matriz Anti-Colisión (`PulsoBQ`)

**Proyecto:** Pulso Barranquilla Previene (`PulsoBQ`) — Retos *"Territorio Previene"* + *"Sé tu propio Centro de Datos (QVAC by Tether)"*  
**GitHub Project #4:** https://github.com/users/Dan18eP/projects/4  
**Repositorio:** https://github.com/Dan18eP/PulsoBAQ  
**Última actualización:** 09 de diciembre de 2026

---

## 1. Reparto de Áreas y Propiedad Exclusiva de Archivos ("Cero Colisiones")

Para avanzar en paralelo sin conflictos de *merge*, cada colaborador es dueño exclusivo de sus carpetas/archivos y sus Historias de Usuario:

| Colaborador (`GitHub`) | Perfil / Especialidad | Áreas Exclusivas de Archivos | HUs Asignadas |
| :--- | :--- | :--- | :--- |
| **`Dan18eP`** | Backend + IA + Integración / Revisión | `package.json`, `pnpm-workspace.yaml`, `docker-compose.yml`, `.env.example`, `apps/api/**`, `docs/guia-holesail-pears.md` | `HU-01`, `HU-05`, `HU-06`, `HU-07`, `HU-12`, `HU-16`, `HU-17` |
| **`Yisus0708`** | Datos + Python Workers + IA | `scripts/**`, `data/clean/**`, `data/open_data/**`, `docs/qvac-prompts-y-evaluacion.md` | `HU-02`, `HU-03`, `HU-04`, `HU-13`, `HU-17` |
| **`xclipsy`** | UX/UI Mobile-First + Frontend + IA | `apps/web/src/index.css`, `apps/web/src/App.tsx`, `apps/web/src/components/**`, `apps/web/src/features/auth/**`, `apps/web/src/features/consulta/**`, `apps/web/src/features/campo/**` | `HU-08`, `HU-11`, `HU-14`, `HU-17` |
| **`ddamago0`** | UX/UI Mobile-First + Frontend + IA | `apps/web/src/features/gestion/**` | `HU-09`, `HU-10`, `HU-15`, `HU-17` |

---

## 2. Orden de Ejecución en Paralelo (Olas del Sprint 48h)

* **Ola 1 (Arranque inmediato en paralelo — Sin bloqueos):**
  * `Dan18eP`: **HU-01** (Monorepo + PostgreSQL Docker + Drizzle + `better-auth`)
  * `Yisus0708`: **HU-02** (`scripts/clean_sample.py` → `data/clean/`) + **HU-04** (`scripts/fetch_open_data.py` → `data/open_data/`)
* **Ola 2 (Core obligatorio 100 % — Paralelo una vez listo HU-01/HU-02):**
  * `Yisus0708`: **HU-03** (`seed_postgres.py` + calibración estadística) + **HU-13** (conocimiento y eval QVAC)
  * `Dan18eP`: **HU-05** (Motor Ley 1523 + lista + CSV) → **HU-06** (Plan 14 zonas + simulador + costeo + Ley 1581)
  * `xclipsy`: **HU-08** (Shell mobile-first + login `better-auth` + `/` y `/consulta`)
  * `ddamago0`: **HU-09** (`/gestion`: Mapa 2.5D + lista priorizada + explicabilidad + auditoría ETL)
* **Ola 3 (Operación en campo, Bonus SMS/Telegram y Track QVAC/Pears):**
  * `Dan18eP`: **HU-07** (`/campo` + lluvia + SMS vivo) → **HU-12** (QVAC `tool_calls` + Bot Telegram) → **HU-16** (Holesail/Pears)
  * `ddamago0`: **HU-10** (`/gestion`: Plan 14 zonas + simulador + costeo + consola lluvia/SMS) → **HU-15** (Panel resumen QVAC)
  * `xclipsy`: **HU-11** (`/campo` mobile-first + Ficha Familiar imprimible) → **HU-14** (Widget asistente ciudadano IA)
* **Ola 4 (Cierre Día 2 — Todo el equipo):**
  * Todos: **HU-17** (QA E2E en PC y móvil, Documento de Integración máx. 3 págs., `README.md` y Pitch 5 min).

---

## 3. Tabla Resumen de Historias de Usuario y GitHub Issues

| Código | Historia de Usuario | Colaborador | Prioridad | Rama Git | Issue GitHub |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **HU-01** | Infraestructura Monorepo, PostgreSQL en Docker, Drizzle y `better-auth` RBAC | `Dan18eP` | `P0 · Obligatorio` | `feat/infra-monorepo-postgres-auth` | [#1](https://github.com/Dan18eP/PulsoBAQ/issues/1) |
| **HU-02** | ETL Auditado del Sample Oficial: limpieza de las 5 cascaritas (`clean_sample.py`) | `Yisus0708` | `P0 · Obligatorio` | `feat/data-clean-sample` | [#2](https://github.com/Dan18eP/PulsoBAQ/issues/2) |
| **HU-03** | Cargador Idempotente a PostgreSQL y Calibración Estadística del Modelo | `Yisus0708` | `P0 · Obligatorio` | `feat/data-seed-postgres` | [#3](https://github.com/Dan18eP/PulsoBAQ/issues/3) |
| **HU-04** | Ingesta Aislada de Datos Abiertos Reales (`MiCiudad` / `datos.gov.co`) | `Yisus0708` | `P1 · Bonus / Alto Impacto` | `feat/data-open-context` | [#4](https://github.com/Dan18eP/PulsoBAQ/issues/4) |
| **HU-05** | Motor Multiplicativo Ley 1523, Explicabilidad por Predio, Lista y CSV Oficial | `Dan18eP` | `P0 · Obligatorio` | `feat/api-risk-engine-csv` | [#5](https://github.com/Dan18eP/PulsoBAQ/issues/5) |
| **HU-06** | API Plan 14 Zonas, Simulador Antes/Después (`factorE=0`), Costeo COP y Ley 1581 | `Dan18eP` | `P0 · Obligatorio` | `feat/api-plan-simulador-ley1581` | [#6](https://github.com/Dan18eP/PulsoBAQ/issues/6) |
| **HU-07** | Persistencia de Visitas `/campo`, Alertas de Lluvia y SMS en Vivo | `Dan18eP` | `P1 · Bonus / Alto Impacto` | `feat/api-campo-alertas-sms` | [#7](https://github.com/Dan18eP/PulsoBAQ/issues/7) |
| **HU-08** | UX Mobile-First, Login `better-auth` y Portal Ciudadano (`/`, `/consulta`) | `xclipsy` | `P0 · Obligatorio` | `feat/web-consulta-auth-shell` | [#8](https://github.com/Dan18eP/PulsoBAQ/issues/8) |
| **HU-09** | Centro de Gestión (`/gestion`): Mapa 2.5D, Lista Priorizada, Explicabilidad y ETL | `ddamago0` | `P0 · Obligatorio` | `feat/web-gestion-mapa-lista` | [#9](https://github.com/Dan18eP/PulsoBAQ/issues/9) |
| **HU-10** | Centro de Gestión (`/gestion`): Plan 14 Zonas, Simulador, Costeo COP y Alertas SMS | `ddamago0` | `P0 · Obligatorio` | `feat/web-gestion-plan-simulador` | [#10](https://github.com/Dan18eP/PulsoBAQ/issues/10) |
| **HU-11** | Operación en Terreno (`/campo`) Mobile-First y Ficha Familiar Dual | `xclipsy` | `P1 · Bonus / Alto Impacto` | `feat/web-campo-ficha` | [#11](https://github.com/Dan18eP/PulsoBAQ/issues/11) |
| **HU-12** | Cliente QVAC Fabric (`64.226.114.64`, `tool_calls`) + Bot Asistente Telegram | `Dan18eP` | `P1 · Bonus / Alto Impacto` | `feat/ai-qvac-telegram-bot` | [#12](https://github.com/Dan18eP/PulsoBAQ/issues/12) |
| **HU-13** | Base de Conocimiento Ciudadano, Prompts Empáticos y Evaluación QVAC (Python) | `Yisus0708` | `P1 · Bonus / Alto Impacto` | `feat/ai-qvac-prompts-eval` | [#13](https://github.com/Dan18eP/PulsoBAQ/issues/13) |
| **HU-14** | Widget Asistente Ciudadano Web + Accesibilidad Adulto Mayor (`/consulta`) | `xclipsy` | `P2 · Track QVAC` | `feat/web-asistente-ciudadano` | [#14](https://github.com/Dan18eP/PulsoBAQ/issues/14) |
| **HU-15** | Panel Explicativo IA con QVAC en `/gestion` (Resumen Ejecutivo de Zona) | `ddamago0` | `P2 · Track QVAC` | `feat/web-gestion-qvac-brief` | [#15](https://github.com/Dan18eP/PulsoBAQ/issues/15) |
| **HU-16** | Módulo P2P Desacoplado Pear Runtime + Tunelización Holesail (Track QVAC) | `Dan18eP` | `P2 · Track QVAC` | `feat/p2p-pears-holesail` | [#16](https://github.com/Dan18eP/PulsoBAQ/issues/16) |
| **HU-17** | Documento de Integración (<= 3 págs.), QA End-to-End, README y Pitch 5 min | `Equipo` | `P0 · Obligatorio` | `feat/docs-entrega-pitch` | [#17](https://github.com/Dan18eP/PulsoBAQ/issues/17) |

---

## 4. Detalle Completo de Cada Historia de Usuario

### HU-01 · Infraestructura Monorepo, PostgreSQL en Docker, Drizzle y `better-auth` RBAC
* **Responsable:** `Dan18eP` · **Épica:** `0. Infra & Auth` · **Prioridad:** `P0 · Obligatorio` · **Issue:** [#1](https://github.com/Dan18eP/PulsoBAQ/issues/1)
* **Rama:** `feat/infra-monorepo-postgres-auth`
* **Archivos propios:** `package.json`, `pnpm-workspace.yaml`, `docker-compose.yml`, `.env.example`, `apps/api/src/infrastructure/db/**`, `apps/api/src/infrastructure/auth/**`, `apps/api/src/app.ts`, `apps/web/package.json`, `apps/web/vite.config.ts`, `apps/web/src/lib/**`
* **Historia:** Como líder técnico, quiero levantar la base del monorepo con PostgreSQL en Docker Desktop, esquema Drizzle y autenticación real con `better-auth` (roles `gestor_riesgo` y `funcionario_campo`), para que todo el equipo construya sobre contratos estables y RBAC real.
* **Criterios de Aceptación:**
  * [ ] Levantar PostgreSQL 16 con `docker compose up -d` usando `docker-compose.yml`.
  * [ ] Definir `.env.example` con variables de BD, `better-auth`, QVAC (`64.226.114.64`), Telegram y SMS.
  * [ ] Crear esquema Drizzle ORM para zonas, inmuebles, hogares, eventos históricos, estaciones/lluvia, costos, visitas de campo, bitácora de notificaciones y tablas de `better-auth`.
  * [ ] Configurar usuarios semilla reales para `gestor_riesgo` y `funcionario_campo` y middleware RBAC en Hono que retorne `401/403` ante accesos no autorizados.
  * [ ] Configurar `vite.config.ts` con proxy `/api` para que PC y móviles por Holesail/red local operen bajo el mismo origen.

### HU-02 · ETL Auditado del Sample Oficial: limpieza de las 5 cascaritas (`scripts/clean_sample.py`)
* **Responsable:** `Yisus0708` · **Épica:** `1. Datos & ETL` · **Prioridad:** `P0 · Obligatorio` · **Issue:** [#2](https://github.com/Dan18eP/PulsoBAQ/issues/2)
* **Rama:** `feat/data-clean-sample`
* **Archivos propios:** `scripts/clean_sample.py`, `scripts/tests/test_clean_sample.py`, `data/clean/**`
* **Historia:** Como ingeniero de datos, quiero un pipeline Python que lea `challenge/sample_datos_reto_prevencion (1).zip` y corrija de forma auditable las 5 cascaritas intencionales, para garantizar el 25 % de calidad técnica sin modificar `challenge/`.
* **Criterios de Aceptación:**
  * [ ] Leer directamente desde `challenge/sample_datos_reto_prevencion (1).zip` sin alterar archivos originales.
  * [ ] Eliminar los 5 duplicados exactos (`INM-00033`, `INM-00122`, `INM-00210`, `INM-00307`, `INM-00739`) pasando de `915` a `910` inmuebles únicos (`480` inundación, `340` deslizamiento, `90` incendio).
  * [ ] Detectar e invertir las 3 coordenadas lat/lon invertidas (`INM-00067`, `INM-00142`, `INM-00259`) al rango `10.9x, -74.x`.
  * [ ] Normalizar a Title Case los 6 nombres de barrio en MAYÚSCULAS (`LA ESPERANZA` ×2, `VILLA DEL SOL`, `VILLA PARAÍSO`, `ALTO BONITO`, `LOMA VERDE`).
  * [ ] Imputar con trazabilidad los 37 vacíos (`15` `material_predominante` + `22` `estado_estructural`) por moda de zona/ocupación y marcar las 41 construcciones `2026` (`30` sin `fecha_ultima_visita`).
  * [ ] Exportar `data/clean/data_quality_report.json`, datasets limpios en JSON y GeoJSON 2.5D de los `910` inmuebles + `zonas_amenaza.geojson`.

### HU-03 · Cargador Idempotente a PostgreSQL y Calibración Estadística del Modelo
* **Responsable:** `Yisus0708` · **Épica:** `1. Datos & ETL` · **Prioridad:** `P0 · Obligatorio` · **Issue:** [#3](https://github.com/Dan18eP/PulsoBAQ/issues/3)
* **Rama:** `feat/data-seed-postgres`
* **Archivos propios:** `scripts/seed_postgres.py`, `scripts/validate_risk_model.py`, `data/clean/validation_summary.json`
* **Historia:** Como ingeniero de datos, quiero poblar PostgreSQL de forma idempotente desde `data/clean/` y validar estadísticamente la fórmula multiplicativa Ley 1523 sobre los `910` inmuebles y `140` eventos históricos, para asegurar coherencia numérica antes de presentar resultados.
* **Criterios de Aceptación:**
  * [ ] `scripts/seed_postgres.py` inserta/actualiza de forma idempotente zonas, `910` inmuebles, `1.220` hogares, `140` eventos, `4` estaciones, `2.880` registros de lluvia y `8` costos de referencia en PostgreSQL.
  * [ ] `scripts/validate_risk_model.py` verifica distribución de puntajes `0–100` con la fórmula multiplicativa Ley 1523, conteos de `menores_5`, `adultos_mayores` y `personas_discapacidad` en riesgo crítico y coherencia del ranking de las `14` zonas.
  * [ ] Genera `data/clean/validation_summary.json` como evidencia reproducible.

### HU-04 · Ingesta Aislada de Datos Abiertos Reales (`MiCiudad` / `datos.gov.co`) separados del Sample
* **Responsable:** `Yisus0708` · **Épica:** `1. Datos & ETL` · **Prioridad:** `P1 · Bonus / Alto Impacto` · **Issue:** [#4](https://github.com/Dan18eP/PulsoBAQ/issues/4)
* **Rama:** `feat/data-open-context`
* **Archivos propios:** `scripts/fetch_open_data.py`, `data/open_data/**`
* **Historia:** Como ingeniero de datos, quiero descargar y normalizar en una carpeta aislada (`data/open_data/`) las capas reales de `MiCiudad` y `datos.gov.co`, para enriquecer el contexto territorial sin contaminar ni alterar las métricas del sample oficial.
* **Criterios de Aceptación:**
  * [ ] Descargar arroyos (`MapServer/3`, `417` líneas), bomberos (`MapServer/1`, `5` puntos), amenazas (`MapServer/1` y `2`), barrios POT (`qui6-qeux`) y planes comunitarios (`9hmq-wa9y`).
  * [ ] Guardar todo exclusivamente en `data/open_data/` con metadatos de fuente y citación oficial.
  * [ ] Garantizar aislamiento total: nunca modifica `data/clean/` ni altera los `910` inmuebles o `14` zonas del reto.

### HU-05 · Motor Multiplicativo Ley 1523, Explicabilidad por Predio, Lista Filtrable y CSV Oficial
* **Responsable:** `Dan18eP` · **Épica:** `2. Backend & Motor` · **Prioridad:** `P0 · Obligatorio` · **Issue:** [#5](https://github.com/Dan18eP/PulsoBAQ/issues/5)
* **Rama:** `feat/api-risk-engine-csv`
* **Archivos propios:** `apps/api/src/domain/risk/**`, `apps/api/src/application/risk/**`, `apps/api/src/interfaces/routes/gestion-inmuebles.ts`
* **Historia:** Como backend developer, quiero implementar la fórmula multiplicativa Ley 1523 en el dominio puro y exponer la lista priorizada filtrable, el desglose explicable por inmueble y el CSV entregable, para cumplir el núcleo de calificación técnica y de impacto.
* **Criterios de Aceptación:**
  * [ ] Calcular `Amenaza * (0.55 * VulnFisica + 0.45 * VulnSocial) * Exposicion` normalizado `0–100` con niveles `CRITICO` (`85–100`), `ALTO` (`70–84`), `MODERADO` (`40–69`) y `BAJO` (`0–39`).
  * [ ] Retornar `factores_explicativos` por inmueble indicando exactamente qué variables elevaron su puntaje.
  * [ ] Endpoint `GET /api/gestion/inmuebles` con filtros (`localidad`, `barrio`, `id_zona`, `tipo_amenaza`, `solo_2026_sin_visita`) y orden por `posicion_priorizacion`.
  * [ ] Endpoint `GET /api/gestion/export/prioritization.csv` generando UTF-8 con columnas `id_inmueble,puntaje,nivel,posicion_priorizacion`.
  * [ ] Incluir tests unitarios del cálculo en `domain/risk/`.

### HU-06 · API Plan 14 Zonas, Simulador Antes vs. Después (`factorE=0`), Costeo COP y Ley 1581
* **Responsable:** `Dan18eP` · **Épica:** `2. Backend & Motor` · **Prioridad:** `P0 · Obligatorio` · **Issue:** [#6](https://github.com/Dan18eP/PulsoBAQ/issues/6)
* **Rama:** `feat/api-plan-simulador-ley1581`
* **Archivos propios:** `apps/api/src/domain/plan/**`, `apps/api/src/domain/privacy/**`, `apps/api/src/application/plan/**`, `apps/api/src/interfaces/routes/public.ts`, `apps/api/src/interfaces/routes/gestion-plan.ts`
* **Historia:** Como backend developer, quiero exponer el ranking de las `14` zonas con las 4 medidas de ley, el simulador Antes vs. Después, el costeo COP y los endpoints públicos agregados bajo Ley 1581, para responder las dos preguntas centrales del jurado y proteger los datos personales.
* **Criterios de Aceptación:**
  * [ ] `GET /api/gestion/zones/plan` retorna las `14` zonas ordenadas `#1..#14` con medida principal (`MITIGAR`, `REUBICAR`, `VIGILAR`, `COMUNICAR`), justificación (`porque_explicable`), poblaciones vulnerables en crítico y comparativa `costo_mitigar_cop` vs `costo_reubicar_cop`.
  * [ ] `POST /api/gestion/plan/simulate` soporta `plan_completo`, `fase_48h`, `fase_estructural` y `zonas_seleccionadas`, aplicando `factorE = 0` para `REUBICAR` y calculando cuántos inmuebles críticos y personas vulnerables bajan de nivel.
  * [ ] `GET /api/gestion/audit-quality` entrega `data_quality_report.json` desde PostgreSQL.
  * [ ] `GET /api/public/summary` y `GET /api/public/ficha/:codigo` cumplen Ley 1581: `/summary` expone solo agregados por zona/barrio y `/ficha/:codigo` solo semáforo + qué hacer + preferencia de notificación sin PII de terceros.

### HU-07 · Persistencia de Visitas `/campo`, Alertas de Lluvia y SMS en Vivo (`acepta_notificaciones=True`)
* **Responsable:** `Dan18eP` · **Épica:** `2. Backend & Motor` · **Prioridad:** `P1 · Bonus / Alto Impacto` · **Issue:** [#7](https://github.com/Dan18eP/PulsoBAQ/issues/7)
* **Rama:** `feat/api-campo-alertas-sms`
* **Archivos propios:** `apps/api/src/application/campo/**`, `apps/api/src/application/alerts/**`, `apps/api/src/infrastructure/messaging/smsAdapter.ts`, `apps/api/src/interfaces/routes/campo.ts`, `apps/api/src/interfaces/routes/alerts.ts`
* **Historia:** Como backend developer, quiero persistir visitas técnicas reales desde `/campo` recalculando el riesgo en `/gestion`, evaluar lluvia horaria contra umbrales y enviar SMS reales en incidentes a números de prueba respetando Habeas Data.
* **Criterios de Aceptación:**
  * [ ] `GET /api/campo/visitas` lista las construcciones prioritarias (`30` obras `2026` sin `fecha_ultima_visita` primero) protegido para rol `funcionario_campo`.
  * [ ] `POST /api/campo/visitas` guarda la visita en PostgreSQL, actualiza `fecha_ultima_visita` y `estado_estructural` y recalcula el puntaje Ley 1523 y ranking en vivo.
  * [ ] `GET /api/gestion/alerts/rain` cruza `lluvia_horaria_sep2026` contra `umbral_lluvia_mm_h` por zona.
  * [ ] `POST /api/gestion/alerts/dispatch` filtra estrictamente `acepta_notificaciones = True` (`992/1.220`), guarda la bitácora auditable de campaña y dispara SMS en tiempo real hacia el número de prueba del equipo.

### HU-08 · UX Mobile-First, Login `better-auth` y Portal Ciudadano (`/`, `/consulta` y Ficha Controlada)
* **Responsable:** `xclipsy` · **Épica:** `3. Frontend Mobile-First` · **Prioridad:** `P0 · Obligatorio` · **Issue:** [#8](https://github.com/Dan18eP/PulsoBAQ/issues/8)
* **Rama:** `feat/web-consulta-auth-shell`
* **Archivos propios:** `apps/web/src/index.css`, `apps/web/src/components/**`, `apps/web/src/features/auth/**`, `apps/web/src/features/consulta/**`, `apps/web/src/App.tsx`
* **Historia:** Como frontend UX/UI developer, quiero construir la base responsive mobile-first (`>=360px`), la autenticación real con `better-auth` y el portal ciudadano público (`/`, `/consulta`), para ofrecer cero fricción en celular y cumplir estrictamente la Ley 1581.
* **Criterios de Aceptación:**
  * [ ] Shell responsive mobile-first con `BottomNav` táctil (`>=44px`) en móvil y navegación limpia en escritorio.
  * [ ] Flujo de acceso real con `better-auth` redirigiendo según rol (`gestor_riesgo` → `/gestion`, `funcionario_campo` → `/campo`).
  * [ ] Vista pública `/` y `/consulta` sin login obligatorio: mapa/tarjetas agregadas por zona o barrio, alertas activas y guía práctica de qué hacer (cero datos de hogares ni predios individuales).
  * [ ] Consulta controlada de situación familiar por código de ficha con opción de actualizar `acepta_notificaciones` y `canal_contacto_preferido`.

### HU-09 · Centro de Gestión (`/gestion`): Mapa 2.5D, Lista Priorizada, Explicabilidad y Auditoría ETL
* **Responsable:** `ddamago0` · **Épica:** `3. Frontend Mobile-First` · **Prioridad:** `P0 · Obligatorio` · **Issue:** [#9](https://github.com/Dan18eP/PulsoBAQ/issues/9)
* **Rama:** `feat/web-gestion-mapa-lista`
* **Archivos propios:** `apps/web/src/features/gestion/components/Map25D.tsx`, `InmueblesList.tsx`, `InmuebleDetailSheet.tsx`, `QualityAuditModal.tsx`, `OpenDataLayerToggle.tsx`, `apps/web/src/features/gestion/GestionPage.tsx`
* **Historia:** Como frontend UX/UI developer, quiero implementar en `/gestion` el mapa interactivo con zonas e inmuebles coloreados, la lista priorizada filtrable, el detalle explicable por predio y el resumen de limpieza de datos, todo responsive mobile-first.
* **Criterios de Aceptación:**
  * [ ] Mapa MapLibre GL JS con polígonos y cauces de `zonas_amenaza.geojson` y `910` inmuebles extruidos/coloreados por nivel de riesgo.
  * [ ] Lista priorizada adaptativa (tarjetas apilables en móvil, tabla en escritorio) sincronizada con filtros (`localidad`, `barrio`, `id_zona`, `tipo_amenaza`, `obras 2026 sin visita`).
  * [ ] Al hacer clic en un predio se abre *bottom sheet* en móvil / panel lateral en desktop mostrando puntaje `0–100`, `factores_explicativos` exactos que lo elevaron y botón de descarga del CSV oficial.
  * [ ] Modal/panel de Auditoría de Calidad mostrando las 5 cascaritas corregidas (`5` duplicados, `3` lat/lon, `6` barrios, `37` vacíos, `41` obras `2026`).
  * [ ] Interruptor separado y apagado por defecto para capas de Datos Abiertos (`data/open_data/`) claramente etiquetado sin alterar KPIs del sample.

### HU-10 · Centro de Gestión (`/gestion`): Plan 14 Zonas, Simulador Antes/Después, Costeo COP y Alertas SMS
* **Responsable:** `ddamago0` · **Épica:** `3. Frontend Mobile-First` · **Prioridad:** `P0 · Obligatorio` · **Issue:** [#10](https://github.com/Dan18eP/PulsoBAQ/issues/10)
* **Rama:** `feat/web-gestion-plan-simulador`
* **Archivos propios:** `apps/web/src/features/gestion/components/ZonePlanView.tsx`, `RiskSimulatorPanel.tsx`, `CostComparisonCard.tsx`, `RainAlertsConsole.tsx`, `VulnerableKpisBar.tsx`
* **Historia:** Como frontend UX/UI developer, quiero construir la vista de Plan por Zona, los indicadores vulnerables críticos, el simulador Antes vs. Después, la comparativa de costos COP y la consola de lluvia/SMS en `/gestion`.
* **Criterios de Aceptación:**
  * [ ] Barra de KPIs obligatorios: inmuebles y personas por nivel de riesgo + conteo crítico de `menores_5`, `adultos_mayores` y `personas_discapacidad`.
  * [ ] Vista de `14` zonas (`#1..#14`) con medida (`MITIGAR`, `REUBICAR`, `VIGILAR`, `COMUNICAR`), justificación y comparativa COP **Mitigar vs. Reubicar**.
  * [ ] Simulador interactivo (Plan Completo, Fase 48h, Fase Estructural o zonas específicas) que actualiza el mapa, KPIs y meta de reducción (`cuántos críticos bajan de nivel`).
  * [ ] Consola de alertas de lluvia (`lluvia_horaria_sep2026` vs umbral) y disparo de campaña SMS/Telegram con bitácora auditable mostrando solo `acepta_notificaciones = True`.

### HU-11 · Operación en Terreno (`/campo`) Mobile-First y Ficha Familiar Dual (Móvil + Impresión)
* **Responsable:** `xclipsy` · **Épica:** `3. Frontend Mobile-First` · **Prioridad:** `P1 · Bonus / Alto Impacto` · **Issue:** [#11](https://github.com/Dan18eP/PulsoBAQ/issues/11)
* **Rama:** `feat/web-campo-ficha`
* **Archivos propios:** `apps/web/src/features/campo/**`, `apps/web/src/components/FamilyPrintableSheet.tsx`
* **Historia:** Como frontend UX/UI developer, quiero construir la vista móvil `/campo` de una mano para registrar visitas reales y la Ficha Familiar imprimible, para atender las `30` obras `2026` sin visita y apoyar visitas presenciales.
* **Criterios de Aceptación:**
  * [ ] Vista `/campo` protegida por `better-auth` (`funcionario_campo`): cola priorizada mostrando las `30` construcciones `2026` sin `fecha_ultima_visita` al inicio.
  * [ ] Formulario rápido (máx. 3 toques: confirmar visita, estado estructural `Bueno/Regular/Malo`, nota) que guarda en PostgreSQL vía `POST /api/campo/visitas`.
  * [ ] Componente `FamilyPrintableSheet.tsx` legible en móvil y formateado limpiamente con `@media print` para entregar a la familia.

### HU-12 · Cliente QVAC Fabric (`64.226.114.64`, `tool_calls`) + Bot Asistente Telegram (`grammY`)
* **Responsable:** `Dan18eP` · **Épica:** `4. Track QVAC / Bot / P2P` · **Prioridad:** `P1 · Bonus / Alto Impacto` · **Issue:** [#12](https://github.com/Dan18eP/PulsoBAQ/issues/12)
* **Rama:** `feat/ai-qvac-telegram-bot`
* **Archivos propios:** `apps/api/src/infrastructure/ai/qvacClient.ts`, `apps/api/src/infrastructure/ai/tools.ts`, `apps/api/src/infrastructure/messaging/telegramBot.ts`, `apps/api/src/interfaces/routes/assistant.ts`
* **Historia:** Como backend & IA developer, quiero conectar `apps/api` exclusivamente a QVAC Fabric (`64.226.114.64`, `Qwen3.8-27B-Q4_K_M`) con `tool_calls` para potenciar el Bot de Telegram para adultos mayores y las explicaciones en web sin usar APIs cloud cerradas.
* **Criterios de Aceptación:**
  * [ ] Cliente `qvacClient.ts` usando exclusivamente `QVAC_API_URL` (`https://64.226.114.64/v1/chat/completions`) con `Bearer ${QVAC_API_TOKEN}` y cero llamadas a OpenAI/Anthropic/OpenRouter.
  * [ ] Tools conectadas a PostgreSQL cumpliendo Ley 1581: `consultar_riesgo_barrio`, `consultar_alertas_zona`, `guia_que_hacer`, `consultar_ficha_por_codigo` y `resumen_plan_zona`.
  * [ ] Bot de Telegram (`grammY` en *long-polling*) accesible para adultos mayores con lenguaje sencillo, botones rápidos y recepción de alertas en tiempo real.
  * [ ] Endpoints `/api/public/assistant` (agregado) y `/api/gestion/assistant` (resumen ejecutivo).

### HU-13 · Base de Conocimiento Ciudadano, Prompts Empáticos y Evaluación QVAC (Python)
* **Responsable:** `Yisus0708` · **Épica:** `4. Track QVAC / Bot / P2P` · **Prioridad:** `P1 · Bonus / Alto Impacto` · **Issue:** [#13](https://github.com/Dan18eP/PulsoBAQ/issues/13)
* **Rama:** `feat/ai-qvac-prompts-eval`
* **Archivos propios:** `scripts/qvac_knowledge_and_eval.py`, `data/clean/guia_ciudadana_amenazas.json`, `docs/qvac-prompts-y-evaluacion.md`
* **Historia:** Como especialista de datos e IA, quiero estructurar las guías prácticas por amenaza en lenguaje claro para adultos mayores y validar con un script Python que las respuestas de QVAC no alucinen ni filtren datos personales.
* **Criterios de Aceptación:**
  * [ ] Generar `data/clean/guia_ciudadana_amenazas.json` con pasos claros ("qué hacer antes, durante y después") para inundación, deslizamiento e incendio vegetal.
  * [ ] Definir prompts de sistema y batería de pruebas (`scripts/qvac_knowledge_and_eval.py`) verificando: lenguaje accesible, cero fuga de PII (Ley 1581) y fidelidad a los números reales del sample.

### HU-14 · Widget Asistente Ciudadano Web + Accesibilidad Adulto Mayor (`/consulta` + enlace Telegram)
* **Responsable:** `xclipsy` · **Épica:** `4. Track QVAC / Bot / P2P` · **Prioridad:** `P2 · Track QVAC` · **Issue:** [#14](https://github.com/Dan18eP/PulsoBAQ/issues/14)
* **Rama:** `feat/web-asistente-ciudadano`
* **Archivos propios:** `apps/web/src/features/consulta/components/AssistantDrawer.tsx`
* **Historia:** Como frontend UX/UI + IA developer, quiero ofrecer un chat accesible en el portal público conectado a QVAC (`/api/public/assistant`) y enlace directo al Bot de Telegram, para ayudar a ciudadanos y adultos mayores sin obligarlos a interpretar el mapa.
* **Criterios de Aceptación:**
  * [ ] Botón flotante / acceso directo legible en móvil y escritorio dentro de `/` y `/consulta`.
  * [ ] Chips de preguntas rápidas ("¿Qué riesgo tiene mi barrio?", "¿Qué hago si llueve fuerte?") y acceso directo al Bot de Telegram.
  * [ ] Solo consulta información agregada por zona/barrio (Ley 1581).

### HU-15 · Panel Explicativo IA con QVAC en `/gestion` (Resumen Ejecutivo de Zona y Plan)
* **Responsable:** `ddamago0` · **Épica:** `4. Track QVAC / Bot / P2P` · **Prioridad:** `P2 · Track QVAC` · **Issue:** [#15](https://github.com/Dan18eP/PulsoBAQ/issues/15)
* **Rama:** `feat/web-gestion-qvac-brief`
* **Archivos propios:** `apps/web/src/features/gestion/components/QvacZoneBriefCard.tsx`
* **Historia:** Como frontend UX/UI + IA developer, quiero mostrar en `/gestion` un resumen ejecutivo generado localmente vía QVAC (`tool_calls`) sobre el plan de cada zona, para ayudar al funcionario a redactar justificaciones claras sin inventar cifras.
* **Criterios de Aceptación:**
  * [ ] Componente integrado en `/gestion` consultando `/api/gestion/assistant` con los datos calculados de la zona seleccionada.
  * [ ] Botón de copiar resumen/justificación para reporte operativo y fallback limpio si el token QVAC aún no está activo.

### HU-16 · Módulo P2P Desacoplado Pear Runtime + Tunelización Holesail (Track QVAC 10% + 5%)
* **Responsable:** `Dan18eP` · **Épica:** `4. Track QVAC / Bot / P2P` · **Prioridad:** `P2 · Track QVAC` · **Issue:** [#16](https://github.com/Dan18eP/PulsoBAQ/issues/16)
* **Rama:** `feat/p2p-pears-holesail`
* **Archivos propios:** `apps/api/src/infrastructure/p2p/**`, `docs/guia-holesail-pears.md`
* **Historia:** Como backend developer, quiero habilitar tunelización P2P con Holesail para dispositivos en `/campo` y un worker desacoplado en Pear que replique alertas zonales críticas, cumpliendo el 15 % de Pears y topología de red del Track QVAC.
* **Criterios de Aceptación:**
  * [ ] Guía y script funcional para exponer `apps/web` + `/api` mediante **Holesail** hacia móviles sin nubes comerciales.
  * [ ] Módulo `infrastructure/p2p/` en **Pear** replicando alertas críticas de zona entre pares locales de forma totalmente desacoplada (si no hay pares activos, PostgreSQL y la web operan al 100 %).

### HU-17 · Documento de Integración (máx. 3 págs.), QA End-to-End, README Open-Source y Pitch 5 min
* **Responsable:** `Equipo` (`Dan18eP`, `xclipsy`, `ddamago0`, `Yisus0708`) · **Épica:** `5. Entrega & Pitch` · **Prioridad:** `P0 · Obligatorio` · **Issue:** [#17](https://github.com/Dan18eP/PulsoBAQ/issues/17)
* **Rama:** `feat/docs-entrega-pitch`
* **Archivos propios:** `README.md`, `docs/documento-integracion-institucional.md`, `docs/guion-pitch-5min.md`
* **Historia:** Como equipo completo, queremos cerrar la integración en `main`, verificar todo el flujo de extremo a extremo, validar el Documento de Integración (máx. 3 páginas) y ensayar el Pitch de 5 minutos + 5 minutos de preguntas.
* **Criterios de Aceptación:**
  * [ ] `README.md` raíz reproducible en pocos comandos (`docker compose up -d`, `clean_sample.py`, `seed_postgres.py`, `pnpm dev`).
  * [ ] `docs/documento-integracion-institucional.md` validado en <= 3 páginas (catastro, SISBÉN, POT, datos.gov.co, río, satélite/drones, SMS/Telegram→WhatsApp, Ley 1581).
  * [ ] Flujo completo probado en PC y celular: limpieza → mapa + lista → explicación → plan 14 zonas + simulador → CSV → Ley 1581 → visitas `/campo` → SMS/Bot Telegram/QVAC/Holesail.
  * [ ] Guion de Pitch cronometrado en 5 min + respuestas preparadas de Q&A.
