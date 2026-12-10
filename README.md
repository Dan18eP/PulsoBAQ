# Pulso Barranquilla Previene (`PulsoBQ`)

Plataforma web **open-source (MIT)**, *responsive mobile-first*, para la prevención del riesgo territorial y planeación preventiva basada en datos abiertos y sintéticos oficiales. Construida para los retos **"Territorio Previene"** (*Hackatón Territorios Inteligentes*) y **"Sé tu propio Centro de Datos" (QVAC by Tether)** en el **Tether Caribe Hack 2026**.

---

## Roles de la Plataforma y Privacidad (Ley 1581 de 2012)

1. **Familia / Consulta Ciudadana (`/` y `/consulta`):** Portal público sin login obligatorio. Muestra exclusivamente **indicadores agregados por zona o barrio**, alertas abiertas activas, guía práctica de *"qué hacer"* y consulta controlada de ficha familiar.
2. **Equipo de Gestión del Riesgo (`/gestion`):** Protegido con `better-auth` (rol `gestor_riesgo`). Auditoría de limpieza de datos, mapa 2.5D (`MapLibre`), lista priorizada filtrable (`910` inmuebles), explicabilidad por predio bajo la fórmula multiplicativa **Ley 1523 de 2012**, plan de prevención de las `14` zonas, simulador **Antes vs. Después** (`Reubicar` lleva Exposición a `0`), costeo COP, alertas y descarga oficial CSV.
3. **Funcionario de Campo (`/campo`):** Protegido con `better-auth` (rol `funcionario_campo`). Vista móvil para registrar visitas reales en terreno (priorizando las `30` construcciones `2026` sin inspección previa) recalculando en vivo el riesgo en `/gestion`.

---

## Arquitectura y Stack

* **Base de Datos:** PostgreSQL 16 (Docker Desktop en local / PostgreSQL gestionado en **Railway**) + **Drizzle ORM**
* **Backend + Auth:** **Node.js + TypeScript** (`Hono` + `better-auth` RBAC) con arquitectura por capas limpias (`domain/`, `application/`, `infrastructure/`, `interfaces/`)
* **Frontend:** **React + Vite + TypeScript + Tailwind CSS + MapLibre GL JS** (*mobile-first*)
* **Workers / ETL:** **Python 3.14** (`scripts/clean_sample.py`, `scripts/seed_postgres.py`)
* **IA Local / Delegada (Track Tether):** **QVAC Fabric** (`Qwen3.8-27B-Q4_K_M` con `tool_calls`, cero APIs cloud cerradas) + **Bot de Telegram** (`grammY`) + **Holesail / Pear** (módulo P2P desacoplado)

Consulta la documentación completa en [docs/](docs/):
* [producto-casos-de-uso-y-ux.md](docs/producto-casos-de-uso-y-ux.md)
* [arquitectura-tecnica-stack.md](docs/arquitectura-tecnica-stack.md)
* [datos-contratos-y-flujo-demo.md](docs/datos-contratos-y-flujo-demo.md)
* [historias-de-usuario.md](docs/historias-de-usuario.md)
* [documento-integracion-institucional.md](docs/documento-integracion-institucional.md)

---

## Arranque Local (Docker Desktop + pnpm)

```powershell
# 1. Configurar variables de entorno
Copy-Item .env.example .env

# 2. Levantar PostgreSQL local
docker compose up -d

# 3. Instalar dependencias del monorepo
pnpm install

# 4. Ejecutar ETL de saneamiento (genera data/clean/* y data_quality_report.json)
python3 scripts/clean_sample.py

# 5. Aplicar esquema, cargar datos limpios y crear usuarios semilla (better-auth)
pnpm db:push
python3 scripts/seed_postgres.py
pnpm db:seed-users

# 6. Ejecutar backend + frontend en desarrollo
pnpm dev
```

* Frontend Vite: `http://localhost:5173` (con proxy `/api` → `http://localhost:3001`)
* Salud API: `http://localhost:3001/api/health`

### Verificación y Pruebas (QA)

```bash
pnpm --filter @pulsobq/api typecheck
pnpm --filter @pulsobq/api test
pnpm --filter @pulsobq/web typecheck
pnpm --filter @pulsobq/web build
node --test apps/web/tests/*.test.ts
```

### Usuarios semilla de evaluación (`better-auth`)
Antes de ejecutar `pnpm db:seed-users`, configura `SEED_GESTOR_PASSWORD` y `SEED_CAMPO_PASSWORD` en tu `.env` privado. Usa contraseñas distintas y de al menos 20 caracteres. Los correos pueden configurarse con `SEED_GESTOR_EMAIL` y `SEED_CAMPO_EMAIL`.

El seed no cambia contraseñas de cuentas existentes. Si un entorno se sembró anteriormente con credenciales públicas, rótalas antes de exponerlo.

### Worker Local Opcional `@qvac/sdk` (`qvac-local`, TTS / Whisper / RAG / LLM Offline)
Para activar voz local en `/consulta`, transcripción de notas de voz en Telegram/`/campo` y búsqueda semántica sobre guías sin usar nubes externas (dimensionado para 20 GB RAM y GPU integrada):

```powershell
npm install --prefix apps/api/src/infrastructure/qvac-local --workspaces=false
npm start --prefix apps/api/src/infrastructure/qvac-local --workspaces=false
```

Luego define `QVAC_LOCAL_ENABLED=true` en `.env` (ver [apps/api/src/infrastructure/qvac-local/README.md](apps/api/src/infrastructure/qvac-local/README.md)). Para mostrar el enlace directo al bot en `/consulta`, configura `VITE_TELEGRAM_BOT_URL=https://t.me/<tu_bot>`.

---

## Despliegue en Railway

El repositorio incluye [railway.toml](railway.toml) y [Dockerfile](Dockerfile) listos para desplegar un servicio unificado (API Hono + Frontend estático compilado) conectado al plugin de **PostgreSQL en Railway**:

1. Crear proyecto en **Railway** desde `Dan18eP/PulsoBAQ` y añadir el servicio **PostgreSQL**.
2. Configurar variables de entorno en el servicio web:
   * `DATABASE_URL` (referencia al PostgreSQL de Railway)
   * `BETTER_AUTH_SECRET` (secreto aleatorio >= 32 caracteres)
   * `BETTER_AUTH_URL` y `TRUSTED_ORIGINS` con la URL pública asignada por Railway (`https://<tu-app>.up.railway.app`)
   * `SEED_GESTOR_PASSWORD` y `SEED_CAMPO_PASSWORD` como secretos del servicio, sin prefijo `VITE_`.
   * Opcionales: `QVAC_API_URL`, `QVAC_API_TOKEN`, `TELEGRAM_BOT_TOKEN`, `TWILIO_*`
3. Ejecutar `pnpm db:push` y `pnpm db:seed-users` tras el primer despliegue.

---

## Créditos, Atribuciones y Fuentes de Datos

Este proyecto es **software libre bajo licencia [MIT](LICENSE)** y reconoce expresamente a las organizaciones, herramientas y conjuntos de datos que lo hacen posible:

* **Tether / Tether Caribe Hack 2026:** Tecnología y soporte de **QVAC by Tether** (servidor de inferencia QVAC Fabric `Qwen3.8-27B-Q4_K_M`), **Pear Runtime** y tunelización P2P **Holesail**.
* **Hackatón Territorios Inteligentes — Reto "Territorio Previene":** Especificación oficial del reto, marco normativo (**Ley 1523 de 2012** y **Ley 1581 de 2012**) y dataset sintético oficial (`challenge/sample_datos_reto_prevencion (1).zip`).
* **Fuentes Abiertas Territoriales (Contexto separado del sample):**
  * **MiCiudad — Alcaldía de Barranquilla** (`miciudad.barranquilla.gov.co/gis/rest/services/`): capas GIS de catastro, amenazas, arroyos y estaciones de bomberos.
  * **Datos Abiertos Colombia (`datos.gov.co`) y UNGRD:** Barrios POT (`qui6-qeux`), Planes Comunitarios de Gestión del Riesgo (`9hmq-wa9y`) e historial UNGRD (`2343-nuqp`).
  * **Open-Meteo:** Referencia meteorológica abierta.
* **Librerías Open-Source:** `Hono`, `better-auth`, `Drizzle ORM`, `PostgreSQL`, `React`, `Vite`, `Tailwind CSS`, `MapLibre GL JS`, `OpenFreeMap` y `grammY`.
