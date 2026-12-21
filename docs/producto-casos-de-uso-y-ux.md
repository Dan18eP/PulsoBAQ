# Especificación de Producto, Casos de Uso, RBAC y UX Mobile-First (`PulsoBQ`)

**Proyecto:** Pulso Barranquilla Previene (`PulsoBQ`) — Reto *"Territorio Previene"*  
**Documentos Relacionados:** [arquitectura-tether-caribe-hack-2026.md](./arquitectura-tether-caribe-hack-2026.md) · [datos-contratos-y-flujo-demo.md](./datos-contratos-y-flujo-demo.md) · [documento-integracion-institucional.md](./documento-integracion-institucional.md)  
**Última actualización:** 09 de diciembre de 2026

---

## 1. Principios de Producto (Plataforma Real, Cero Fricción)

1. **Tres roles oficiales y rutas limpias (sin nombres heredados):**
   * **`/` y `/consulta` — Familia / Consulta Ciudadana:** Portal público sin login obligatorio. Muestra únicamente datos agregados por zona o barrio (Ley 1581 de 2012), alertas abiertas y guía práctica de prevención.
   * **`/gestion` — Equipo de Gestión del Riesgo:** Centro de mando para auditar calidad de datos, explorar mapa + lista priorizada, explicar puntajes (Ley 1523), planificar las `14` zonas, simular reducción **Antes vs. Después** y exportar el CSV oficial.
   * **`/campo` — Funcionario de Campo:** Vista operativa enfocada en visitas técnicas en terreno (empezando por las `30` construcciones `2026` sin `fecha_ultima_visita`) y entrega de ficha familiar.
2. **Autenticación y permisos reales (`better-auth` + RBAC en servidor):**
   * Las rutas `/gestion` y `/campo` (y sus endpoints privados en API) validan sesión y rol real (`gestor_riesgo` / `funcionario_campo`) mediante `better-auth`.
   * El rol público jamás puede consultar registros individuales de `hogares.csv`, teléfonos ni coordenadas exactas de predios.
3. **Cero demo irreal (persistencia real de punta a punta):**
   * Cuando un funcionario registra una visita en `/campo`, los cambios (`fecha_ultima_visita`, `estado_estructural`, notas) **persisten en base de datos** y **recalculan en tiempo real** el puntaje multiplicativo Ley 1523 y la prioridad visible en `/gestion`.
   * Las notificaciones que el reto permite enviar o simular incluyen **envío SMS en tiempo real a números de prueba del equipo** (cumpliendo la prohibición de usar teléfonos reales de terceros) y **bitácora auditable**, filtrando estrictamente `acepta_notificaciones = True`.
   * **Accesibilidad e Inclusión (Bot Asistente en Telegram → puente hacia WhatsApp):** Para adultos mayores o personas menos familiarizadas con mapas web, un bot conversacional en **Telegram** responde en lenguaje sencillo dudas sobre el riesgo de su barrio/zona, qué hacer ante emergencias y alertas en vivo (arquitectura pensada para desplegarse sobre WhatsApp Business en producción).
4. **Separación estricta del Sample Oficial vs. Datos Abiertos Reales (`MiCiudad` / `datos.gov.co`):**
   * El **Dataset Oficial del Reto** (`sample_datos_reto_prevencion (1).zip`: `910` inmuebles limpios, `1.220` hogares, `14` zonas) gobierna el 100 % de los KPIs, el mapa obligatorio, la lista priorizada, el CSV entregable y el Plan por Zona.
   * Los **Datos Abiertos Reales** (`MiCiudad` y `datos.gov.co`, ej. arroyos, estaciones de bomberos, planes comunitarios `9hmq-wa9y`, historial UNGRD `2343-nuqp`) se mantienen **completamente separados** como espacio/contexto de referencia externo debidamente citado, **nunca mezclados** con los cálculos sintéticos del reto.

---

## 2. Diagramas de Casos de Uso por Rol

### 2.1 Rol 1: Equipo de Gestión del Riesgo (`/gestion`)

```mermaid
flowchart LR
    Gestor["Equipo de Gestion del Riesgo"]
    Auth["Sesion real better-auth (rol: gestor_riesgo)"]

    subgraph Gestion["Centro de Gestion del Riesgo (/gestion)"]
        UC_G1["UC-G1: Revisar auditoria de limpieza del sample"]
        UC_G2["UC-G2: Explorar mapa de zonas, cauces e inmuebles con filtros"]
        UC_G3["UC-G3: Consultar lista priorizada de inmuebles (1..910)"]
        UC_G4["UC-G4: Abrir inmueble y ver factores que elevaron su puntaje"]
        UC_G5["UC-G5: Revisar Plan por Zona (ranking #1..#14, medida y por que)"]
        UC_G6["UC-G6: Simular Antes vs. Despues y meta de reduccion"]
        UC_G7["UC-G7: Programar visitas de campo (prioridad obras 2026)"]
        UC_G8["UC-G8: Disparar alertas zonales y SMS en vivo a prueba (acepta_notificaciones=True)"]
        UC_G9["UC-G9: Exportar CSV oficial (id_inmueble, puntaje, nivel, posicion_priorizacion)"]
        UC_B1["UC-B1 Bonus: Comparar costos COP (Mitigar vs. Reubicar)"]
        UC_B2["UC-B2 Bonus: Generar ficha familiar imprimible"]
        UC_B3["UC-B3 Bonus: Emitir alertas en vivo al Bot de Telegram"]
    end

    Gestor --> Auth
    Auth --> UC_G1
    Auth --> UC_G2
    Auth --> UC_G3
    Auth --> UC_G4
    Auth --> UC_G5
    Auth --> UC_G6
    Auth --> UC_G7
    Auth --> UC_G8
    Auth --> UC_G9
    UC_G4 -.-> UC_B2
    UC_G5 -.-> UC_B1
    UC_G8 -.-> UC_B3
```

### 2.2 Rol 2: Funcionario de Campo (`/campo`)

```mermaid
flowchart LR
    Campo["Funcionario de Campo"]
    AuthC["Sesion real better-auth (rol: funcionario_campo)"]

    subgraph OpCampo["Operacion en Terreno (/campo)"]
        UC_C1["UC-C1: Ver cola de visitas priorizada (30 obras 2026 sin visita)"]
        UC_C2["UC-C2: Abrir ficha de llegada (direccion, zona, tipo de amenaza)"]
        UC_C3["UC-C3: Registrar visita (estado estructural, obra nueva, notas)"]
        UC_C4["UC-C4: Mostrar ficha familiar de prevencion en visita presencial"]
        UC_C5["UC-C5 Bonus: Reportar novedad geolocalizada en zona"]
    end

    Campo --> AuthC
    AuthC --> UC_C1
    AuthC --> UC_C2
    AuthC --> UC_C3
    AuthC --> UC_C4
    AuthC --> UC_C5
```

### 2.3 Rol 3: Familia / Consulta Ciudadana (`/` , `/consulta` y Bot Asistente en Telegram)

```mermaid
flowchart LR
    Familia["Familia / Ciudadano / Adulto Mayor"]

    subgraph Consulta["Portal Publico (/ y /consulta) - Sin login obligatorio"]
        UC_F1["UC-F1: Consultar riesgo agregado por zona o barrio (sin datos de hogares)"]
        UC_F2["UC-F2: Ver alertas abiertas de la zona (ej. lluvia sobre umbral)"]
        UC_F3["UC-F3: Consultar guia practica de que hacer segun la amenaza"]
    end

    subgraph Telegram["Bot Asistente Telegram (Puente accesible hacia WhatsApp)"]
        UC_F6["UC-F6: Preguntar en lenguaje simple por riesgo del barrio y que hacer"]
        UC_F7["UC-F7: Recibir alertas zonales y consultar ficha por codigo controlado"]
    end

    subgraph FichaPrivada["Acceso Controlado a Situacion Familiar (Ley 1581)"]
        UC_F4["UC-F4: Consultar mi ficha por codigo o enlace de visita"]
        UC_F5["UC-F5: Actualizar preferencia acepta_notificaciones y canal preferido"]
    end

    Familia --> UC_F1
    Familia --> UC_F2
    Familia --> UC_F3
    Familia --> UC_F6
    Familia --> UC_F7
    Familia --> UC_F4
    UC_F4 --> UC_F5
```

---

## 3. Estándar Responsive y Mobile-First (Transversal a toda la plataforma)

Durante emergencias, lluvias intensas o visitas técnicas en territorio, tanto la ciudadanía como los funcionarios de campo y el equipo de gestión operan con el celular a la mano. Por ello **toda la web (`/` / `/consulta`, `/gestion`, `/campo` y la ficha familiar) se diseña Mobile-First (`>= 360px`)** antes de escalar a tablet y escritorio (`>= 1024px`):

1. **Navegación ergonómica de una mano:**
   * En móvil (`< 768px`): barra superior compacta (título + rol/sesión) y **navegación inferior fija (*bottom nav*)** con acceso directo a las vistas clave (`Mapa`, `Lista`, `Plan`, `Alertas` en `/gestion`; `Pendientes`, `Mapa`, `Registrar` en `/campo`).
   * En escritorio (`>= 1024px`): barra lateral o pestañas horizontales con pantalla dividida (mapa + panel de detalle).
2. **Controles táctiles sin fricción:**
   * Todos los botones principales, filtros y tarjetas interactivas tienen altura mínima **`44px`**, espaciado generoso y etiquetas legibles sin zoom manual.
3. **Mapa + Bottom Sheet vs. Split View:**
   * En móvil, el mapa ocupa el área principal y la información de zona/inmueble abre en un **panel inferior deslizable (*bottom sheet*)** para no tapar el mapa ni obligar a hacer scroll largo.
   * En escritorio, el detalle abre en panel lateral fijo junto al mapa.
4. **Listas adaptativas (cero tablas rotas en celular):**
   * Las listas priorizadas de inmuebles (`1..910`) y el ranking de zonas (`#1..#14`) se muestran como **tarjetas apiladas escaneables en móvil** (semáforo + barrio + puntaje + acción) y como **tabla completa en escritorio**, evitando scroll horizontal incómodo.
5. **Ficha Familiar Dual (Pantalla Móvil + Impresión):**
   * Diseñada para leerse con claridad en celular con tipografía grande y colores de alto contraste, y con hoja de estilos `@media print` limpia para imprimir y entregar puerta a puerta.

## Circuito de vigías urbanos

Consulta el [contrato y criterios de entrega del circuito](./circuito-vigias.md). QVAC Edge y Tether WDK son requisitos de esa entrega.
