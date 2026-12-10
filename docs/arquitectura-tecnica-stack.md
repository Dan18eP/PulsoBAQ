# Arquitectura Técnica, Stack Definitivo y Cumplimiento Track QVAC (`PulsoBQ`)

**Proyecto:** Pulso Barranquilla Previene (`PulsoBQ`) — Retos *"Territorio Previene"* + *"Sé tu propio Centro de Datos (QVAC by Tether)"*  
**Documentos Relacionados:** [producto-casos-de-uso-y-ux.md](./producto-casos-de-uso-y-ux.md) · [datos-contratos-y-flujo-demo.md](./datos-contratos-y-flujo-demo.md) · [arquitectura-tether-caribe-hack-2026.md](./arquitectura-tether-caribe-hack-2026.md)  
**Última actualización:** 10 de diciembre de 2026

---

## 1. Decisiones de Stack Confirmadas

| Capa | Tecnología Definitiva | Justificación Técnica |
| :--- | :--- | :--- |
| **Base de Datos** | **PostgreSQL** (**Docker Desktop** en local / **Railway PostgreSQL** en despliegue) + **Drizzle ORM** | Soporta ingesta continua, concurrencia real entre `/gestion`, `/campo`, `/consulta` y el Bot de Telegram, además de consultas analíticas y geoespaciales escalables. |
| **Workers / ETL** | **Python 3.14** (`scripts/clean_sample.py`, `scripts/seed_postgres.py`) | Limpieza auditada de los 5 errores intencionales del ZIP oficial, generación de `data/clean/` y carga idempotente hacia PostgreSQL (listo para futuros workers de visión/ingesta). |
| **Backend + Auth** | **Node.js + TypeScript** (`apps/api` con **Hono** + **`better-auth`**) | Arquitectura por capas limpias, RBAC real (`gestor_riesgo`, `funcionario_campo`), motor determinista Ley 1523, simulador, costeo COP y exportación CSV. |
| **Frontend Mobile-First** | **React + Vite + TypeScript + Tailwind CSS + MapLibre GL JS** (`apps/web`) | Diseño *mobile-first* (`>= 360px`), *bottom nav* / *bottom sheet* en móvil, panel dividido en escritorio y `@media print` para la ficha familiar. |
| **IA Local / Delegada** | **QVAC Fabric** (`Qwen3.8-27B-Q4_K_M` con `tool_calls`) + **`qvac-local` (`@qvac/sdk` `:3010`)** + **`vision_worker` (`YOLOv8n :8090`)** | **Regla estricta del Track QVAC:** cero APIs de IA en la nube cerradas. Inferencia remota autorizada en QVAC + workers locales desacoplados para TTS Supertonic, Whisper STT, RAG, LLM fallback y conteo visual YOLO en RAM. |
| **Mensajería & Inclusión** | **Bot Telegram (`grammY`)** + **WhatsApp FZAP (`:8085`, Bot 1-a-1 + Grupo `@g.us`)** + **SMS en vivo** | Atención ciudadana accesible por texto y notas de voz sin exponer PII; alertas en vivo respetando `acepta_notificaciones = True`. |
| **Capa P2P (Track QVAC)** | **Holesail** (tunelización P2P) + **Pear Runtime** (módulo desacoplado) | Exposición directa sin nubes comerciales hacia móviles en `/campo` y sincronización P2P ligera de alertas críticas entre nodos locales. |

| **Despliegue y Open Source** | **Railway** (`railway.toml` + `Dockerfile`) · **Licencia MIT** | Servicio unificado en Railway (Hono sirviendo `/api` + `apps/web/dist` sin CORS) y repositorio código abierto con créditos explícitos a Tether, Territorio Previene y fuentes abiertas. |

---

## 2. Arquitectura Limpia y División de Capas (`apps/api`)

Para mantener código limpio, testeable y sin acoplamiento entre reglas de negocio, base de datos, IA o mensajería:

```text
PulsoBQ/
├── docker-compose.yml          # Servicio PostgreSQL 16 (y volumen persistente local)
├── .env.example                # DATABASE_URL, BETTER_AUTH_SECRET, QVAC_API_URL, QVAC_API_TOKEN, TELEGRAM_BOT_TOKEN, SMS_*
├── challenge/                  # Dataset oficial intacto (solo lectura)
├── data/
│   └── clean/                  # Artefactos limpios generados por scripts/clean_sample.py
├── scripts/                    # Workers Python
│   ├── clean_sample.py         # Auditoría y corrección de las 5 "cascaritas" del ZIP
│   └── seed_postgres.py        # Poblado idempotente de PostgreSQL desde data/clean/
│
└── apps/
    ├── api/                    # Backend Node.js + TypeScript (Arquitectura por Capas)
    │   └── src/
    │       ├── domain/         # Reglas puras (sin dependencias externas ni HTTP)
    │       │   ├── risk/       # Fórmula multiplicativa Ley 1523 (0-100) + factores_explicativos
    │       │   ├── plan/       # Ranking 14 zonas, assignMeasure, simulador Antes/Después, costeo COP
    │       │   └── privacy/    # Reglas Ley 1581 (agregados públicos, filtro acepta_notificaciones)
    │       ├── application/    # Casos de uso (UC-G*, UC-C*, UC-F*) e interfaces/puertos
    │       ├── infrastructure/ # Adaptadores concretos
    │       │   ├── db/         # Drizzle ORM + esquema PostgreSQL (dominio + better-auth)
    │       │   ├── auth/       # Configuración better-auth y middleware RBAC
    │       │   ├── ai/         # Cliente QVAC (v1/chat/completions + tool_calls)
    │       │   ├── messaging/  # Bot Telegram (grammY) + adaptador SMS en vivo
    │       │   └── p2p/        # Sincronización P2P Pear (alertas críticas) y guía Holesail
    │       └── interfaces/     # Rutas HTTP (Hono) separadas: /api/public, /api/gestion, /api/campo
    │
    └── web/                    # Frontend React + Vite + Tailwind (Mobile-First)
        └── src/
            ├── features/
            │   ├── consulta/   # / y /consulta (público agregado + ficha controlada)
            │   ├── gestion/    # /gestion (mapa 2.5D, lista priorizada, plan, simulador, alertas)
            │   └── campo/      # /campo (cola de visitas 2026 + registro persistente)
            ├── components/     # BottomNav, BottomSheet, Semáforo, FichaPrint, LoginModal
            └── lib/            # Cliente API tipado + cliente better-auth
```

### Regla de Dependencia
* `domain/` **no importa nada** de `infrastructure/` ni `interfaces/` (se prueba unitariamente en milisegundos).
* `application/` orquesta casos de uso usando interfaces (repositorios, servicio IA, notificador).
* `infrastructure/` implementa PostgreSQL, `better-auth`, QVAC, SMS, Telegram y Pears sin contaminar la lógica del reto.
* `apps/web/` nunca consulta PostgreSQL ni `QVAC` directamente; todo pasa por `apps/api` con proxy en Vite (`/api`).

---

## 3. Integración QVAC by Tether (`64.226.114.64`) — Cero APIs Cloud

Siguiendo la regla oficial de verificación y juego limpio del reto **"Sé tu propio Centro de Datos"**:

1. **Prohibición absoluta de inferencia externa:** No se instalan ni invocan SDKs de OpenAI, Anthropic, OpenRouter ni nubes cerradas.
2. **Cliente QVAC en `apps/api/src/infrastructure/ai/qvacClient.ts`:**
   * Apunta a `QVAC_API_URL` (por defecto `https://64.226.114.64/v1/chat/completions`) con `Authorization: Bearer ${QVAC_API_TOKEN}`.
   * Usa el formato estándar `messages` + `tools` (`tool_choice: "auto"`).
3. **Dos casos de uso reales de QVAC con `tool_calls`:**
   * **Bot Asistente en Telegram (`UC-F6`, `UC-F7`):** El ciudadano o adulto mayor pregunta en lenguaje natural (*"¿Cómo está San Isidro?"*, *"¿Hay alerta en ZI-04?"*). QVAC decide qué herramienta ejecutar (`consultar_riesgo_barrio`, `consultar_alertas_zona`, `guia_que_hacer`, `consultar_ficha_por_codigo`), consulta PostgreSQL respetando la **Ley 1581** y redacta una respuesta clara y cercana.
   * **Asistente de Explicación en `/gestion`:** Resume el plan de intervención de una zona o explica en lenguaje ejecutivo por qué un predio quedó en nivel crítico sin inventar datos (siempre leyendo la salida determinista del motor Ley 1523).
4. **Resiliencia:** Si `QVAC_API_TOKEN` aún no está configurado en local o el servidor tarda, la plataforma core (`0–100`, mapa, plan, simulador, CSV, visitas en `/campo`) sigue funcionando al **100 % sin bloqueos**.

---

## 4. Qué es y cómo entra Pears + Holesail (10 % + 5 % Track QVAC)

Para cumplir con los criterios de **Implementación de Pears (10 %)** y **Arquitectura Técnica / Holesail (5 %)** sin complejizar el núcleo obligatorio:

1. **Holesail (Tunelización P2P sin nubes comerciales):**
   * En lugar de depender de servicios externos como ngrok para abrir la app desde celulares en campo, **Holesail** expone el puerto local de `apps/web` (con su proxy hacia `/api`) mediante un canal punto a punto cifrado (`holesail://...`) directo hacia el dispositivo móvil en `/campo` o hacia el equipo del jurado.
2. **Módulo P2P con Pear (`apps/api/src/infrastructure/p2p/`):**
   * Un *worker* desacoplado publica y replica en un canal P2P local las **alertas zonales críticas** y confirmaciones de **visitas en terreno**, demostrando continuidad operativa descentralizada incluso ante caída de conectividad central, sin interferir con la persistencia transaccional de PostgreSQL.
3. **Evaluación sobre Keet (Tether / Holepunch):**
   * **Por qué no se usa Keet como canal automatizado:** Aunque **Keet** es la app insignia sobre Holepunch/Pear, actualmente **no expone una Bot API pública, webhooks ni un SDK oficial** para inyectar mensajes o bots con `tool_calls` en salas `pear://keet/...` desde `apps/api`. Por ello, la interacción automatizada con ciudadanos y adultos mayores se mantiene sobre **Telegram (`grammY`) + QVAC** y **SMS**, mientras que la capa programable P2P se construye directamente sobre **Pear / Hyperswarm / Holesail**.
   * **Uso opcional de contingencia humana:** Keet puede usarse de forma manual como sala de coordinación P2P directa entre `gestor_riesgo` y `funcionario_campo` ante caídas de red central, sin acoplamiento en código.

---

## 5. Variables de Entorno Previstas (`.env.example`)

```env
# PostgreSQL (Docker Desktop)
DATABASE_URL=postgresql://pulso:pulso_dev@localhost:5432/pulso_bq

# Autenticación real RBAC
BETTER_AUTH_SECRET=change-me-local-secret
BETTER_AUTH_URL=http://localhost:5173

# QVAC by Tether (Cero APIs cloud)
QVAC_API_URL=https://64.226.114.64/v1/chat/completions
QVAC_API_TOKEN=
QVAC_MODEL=Qwen3.8-27B-Q4_K_M

# Canales de notificación y accesibilidad (Opcional / Bonus)
TELEGRAM_BOT_TOKEN=
SMS_PROVIDER=android_gateway
SMS_TEST_RECIPIENT=
QVAC_LOCAL_ENABLED=false
QVAC_LOCAL_URL=http://127.0.0.1:3010
VISION_WORKER_ENABLED=false
VISION_WORKER_URL=http://127.0.0.1:8090
FZAP_API_URL=
FZAP_API_KEY=
FZAP_WEBHOOK_SECRET=
WHATSAPP_TEST_RECIPIENT=
FZAP_COMMUNITY_GROUP_JID=
```

## Circuito de vigías urbanos

Consulta el [contrato y criterios de entrega del circuito](./circuito-vigias.md). QVAC Edge y Tether WDK son requisitos de esa entrega.
