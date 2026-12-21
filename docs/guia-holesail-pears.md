# HU-16: Holesail y réplica de alertas con Pear

La extensión vive en `apps/api/src/infrastructure/p2p/` y se ejecuta en procesos
separados. La API no importa este paquete ni espera a sus pares. Detenerlo,
perder Internet o no tener vecinos no detiene PostgreSQL, web, visitas ni planes.
No modifica datos del sample, no envía SMS y no usa QVAC ni su clave.

## Preparación

Desde la raíz, Node.js >=22 y dependencias principales del proyecto instaladas:

```powershell
npm ci --prefix apps/api/src/infrastructure/p2p --workspaces=false
```

El paquete y su lockfile son independientes del monorepo para respetar la
propiedad de archivos de HU-16. No hay instalación global. Los binarios nativos
de Bare/Hyperswarm necesitan una plataforma compatible y acceso al registro
durante la instalación. Las versiones están fijadas en package.json/lockfile.
La caché `node_modules/` y las identidades `.state/` quedan fuera de Git.

## Compartir web y API por el mismo origen

1. Arrancar PostgreSQL y los servicios normales con la configuración local válida.
2. Ejecutar `pnpm dev`. Vite en 5173 ya enruta `/api` al backend en 3001.
3. En otra terminal del equipo servidor:

```powershell
node apps/api/src/infrastructure/p2p/tunnel.cjs share --port 5173
```

El lanzador usa **Holesail 2.4.4 real**, modo privado y destino loopback. Guarda
la capacidad `hs://s000...` en `p2p/.state/tunnel.json`, no en consola. Compártela
solo con los equipos autorizados; no subirla ni pegarla en documentación pública.
Se puede cambiar ubicación con `--key-file RUTA`. Ese archivo permite conectar
al puerto compartido, pero no reemplaza la autenticación better-auth de la web.

En otro ordenador con el paquete instalado, copiar el archivo privado y ejecutar:

```powershell
node apps/api/src/infrastructure/p2p/tunnel.cjs connect --port 8989 --key-file RUTA_PRIVADA
```

Abrir `http://127.0.0.1:8989/consulta` o `/campo`. Las llamadas `/api` viajan por
el mismo túnel; no se expone PostgreSQL. Para probar desde un móvil sin cliente
Node, usar ese ordenador como puente en una LAN de confianza:

```powershell
node apps/api/src/infrastructure/p2p/tunnel.cjs connect --port 8989 --host 0.0.0.0 --key-file RUTA_PRIVADA
```

El móvil abre `http://IP-LAN-DEL-PUENTE:8989/campo`. Permitir ese puerto en el
firewall solo para la red de prueba. No es un cliente Holesail dentro del
navegador: el puente ejecuta el transporte P2P. Un cliente compatible instalado
en el móvil es una alternativa que debe comprobarse en el dispositivo concreto.

Para login desde otro origen, el operador debe configurar en el backend
`TRUSTED_ORIGINS` con la URL exacta del puente y `BETTER_AUTH_URL` según su
despliegue. Mantener controles RBAC y usar HTTPS para un despliegue real; la LAN
HTTP es únicamente una prueba controlada. No desactivar validaciones de origen.
En producción, servir frontend compilado y `/api` desde el backend unificado y
compartir ese puerto en lugar de Vite. Ctrl+C cierra cliente/servidor Holesail.

Holesail usa descubrimiento y transporte del ecosistema Holepunch, no un proxy
HTTP de una nube comercial. NAT/firewall puede impedir el enlace; no se promete
funcionamiento offline ni ausencia absoluta de nodos de descubrimiento/relay.

## Identidades y pares de alertas

En cada equipo, generar una identidad propia:

```powershell
node apps/api/src/infrastructure/p2p/identity.cjs
```

El comando guarda la semilla privada localmente e imprime **solo la clave
pública**. Intercambiar esas claves por un canal del equipo. Crear un tema de
32 bytes una vez y compartir el mismo valor con ambos equipos:

```powershell
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

En A:

```powershell
$env:PULSO_P2P_TOPIC='TEMA_HEXADECIMAL_DE_64_CARACTERES'
$env:PULSO_P2P_ALLOW_KEYS='CLAVE_PUBLICA_DE_B'
$env:PULSO_P2P_SOURCE_URL='http://127.0.0.1:3001/api/public/alerts'
node apps/api/src/infrastructure/p2p/peer.cjs
```

En B, configurar el mismo tema y `PULSO_P2P_ALLOW_KEYS` con la clave pública de
A. Omitir `PULSO_P2P_SOURCE_URL` para que sea solo receptor. La lista acepta
varias claves públicas separadas por coma. Las identidades son distintas por
equipo: no copiar la semilla. El proceso lee `.state/identity.json` generado
antes; `PULSO_P2P_SEED` es una alternativa de provisión externa. No lee `.env`.

`peer.cjs` inicia un worker Bare mediante **PearRuntime.run()**, sin el comando
obsoleto `pear run`. El worker lleva Hyperswarm y usa conexiones cifradas Noise;
rechaza claves remotas fuera de la lista. El host consulta cada 30 segundos el
endpoint público ya existente de HU-07, sin cookie ni credenciales de hogares.
No se abren endpoints privados ni se envían las filas originales al swarm.

Solo se replica una instantánea agregada de alertas `ALERTA_ROJA`: identificador
de alerta, zona, fecha, lluvia y umbral. El protocolo limita 128 alertas, tamaño
de tramas, pares y tasa de mensajes; descarta datos adicionales, valores
inválidos, mensajes repetidos/antiguos y snapshots vencidos. La instantánea
vence a los tres minutos. `createPeer().read()` devuelve null al vencer; una
instantánea vacía válida retira las alertas anteriores. Un vecino que llega
tarde recibe la última instantánea aún vigente.

Las claves autorizadas representan confianza en el publicador, no certificación
institucional ni consenso. No se altera el riesgo de la BD desde la red P2P.
El almacenamiento del worker es en memoria: reiniciar un receptor no recupera
histórico sin otro par activo. La consola muestra estado y conteos; el módulo
exporta `createPeer` para consumidores que necesiten leer las alertas públicas.

El endpoint público puede devolver 503 si no hay lecturas actuales. El sample
de septiembre no es lluvia en vivo en diciembre: no se fabrican alertas para
evitar ese 503. La réplica se puede demostrar con el fixture de prueba descrito
abajo, claramente separado de una alerta real. No requiere tener QVAC activo.

## Verificación reproducible

```powershell
npm test --prefix apps/api/src/infrastructure/p2p --workspaces=false
```

Incluye pruebas del contrato, privacidad, caducidad, framing, opciones de túnel,
fallo de fuente y **dos workers Pear/Bare reales** con una DHT local. Verifica
que B recibe la alerta de A y que A continúa cuando B se desconecta. Requiere
permitir sockets UDP locales y procesos Bare; no usa la DHT pública para esa
prueba. La prueba Holesail pública se omite por defecto y se activa así:

```powershell
$env:PULSO_TEST_PUBLIC_DHT='1'
node --test apps/api/src/infrastructure/p2p/tests/holesail.test.cjs
Remove-Item Env:PULSO_TEST_PUBLIC_DHT
```

Esta prueba crea una web y `/api/health` ficticias, las transporta por un túnel
Holesail privado real y cierra todo al finalizar. No expone la web del proyecto,
no usa claves privadas existentes y no envía notificaciones. En la verificación
de esta entrega pasaron 6 pruebas (incluida Pear) y la prueba Holesail optativa.
La prueba dentro del sandbox sin permiso UDP agotó el tiempo; con sockets
locales habilitados pasó. La prueba en un teléfono físico queda como QA de demo.

## Fuentes y atribuciones

- [Pear Runtime: workers y API estática](https://docs.pears.com/pear/reference/pear/runtime/).
- [Arquitectura de workers Bare](https://docs.pears.com/pear/explanation/workers/).
- [Hyperswarm](https://github.com/holepunchto/hyperswarm).
- [Holesail: API del paquete](https://github.com/holesail/holesail).
- [Conexión a Holesail](https://docs.holesail.io/usage-guide/connect-to-holesail-server).

Cada dependencia conserva su licencia; Holesail 2.4.4 declara AGPL-3.0 y Pear
Runtime declara Apache-2.0. Se registran las dependencias originales, sin copiar
su código al dominio del proyecto ni atribuirles la licencia MIT de PulsoBAQ.
