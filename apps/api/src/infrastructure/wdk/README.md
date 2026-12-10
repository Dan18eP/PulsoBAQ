# HU-20 — Ledger opcional de incentivos USD₮ con WDK

Implementa [HU-20 / issue #21](https://github.com/Dan18eP/PulsoBAQ/issues/21).
Contratos: `docs/datos-contratos-y-flujo-demo.md`, §5.1. Se preservan `VigilanteNode`
y `RiskEvent`; los estados adicionales `HELD` y `RETRY` se guardan en el lote.

El núcleo API, PostgreSQL y `/gestion` no importan ni dependen de este módulo.
No se modifican rutas, tablas, contratos compartidos, frontend ni dependencias raíz.
Las dependencias WDK se instalan sólo aquí. Sin configuración o sin red, el núcleo
institucional sigue funcionando. Este módulo no usa QVAC ni lee el `.env` del proyecto.

## Instalación y comprobación sin fondos

Desde la raíz del repositorio, Node >=22:

```powershell
npm ci --prefix apps/api/src/infrastructure/wdk --workspaces=false
npm run typecheck --prefix apps/api/src/infrastructure/wdk --workspaces=false
npm test --prefix apps/api/src/infrastructure/wdk --workspaces=false
npm start --prefix apps/api/src/infrastructure/wdk --workspaces=false -- status
```

Las pruebas de políticas usan WDK, el plugin y la firma EVM reales, con un vector
BIP39 público de pruebas, sin fondos. Las pruebas del gateway usan exclusivamente
un servidor RPC sintético en `127.0.0.1`: simulan difusión/recibos y verifican firmas,
hash, red y log ERC20 `Transfer`. **No prueban una transferencia en una testnet pública.**
En un entorno que bloquee sockets locales, permitir localhost para esa suite.

## Registro y reportes locales

La CLI es para un operador de confianza. No es un endpoint público. Un UUID no
autentica a una persona ni impide identidades múltiples: el adaptador de campo
que la consuma debe autenticar al dispositivo y autorizar el registro/reporte.
Una dirección registrada es inmutable; se rechaza reutilizar la misma wallet
en dos UUID. La wallet receptora debe derivarse/obtenerse por el flujo WDK del
dispositivo; este servicio no debe recibir la semilla de cada participante.

Crear un JSON de registro fuera de carpetas públicas, con la dirección real del
receptor de prueba (el ejemplo sólo ilustra el formato):

```json
{
  "device_uuid": "00000000-0000-4000-8000-000000000001",
  "role": "ciudadano",
  "wallet_address": "0x1111111111111111111111111111111111111111"
}
```

```powershell
npm start --prefix apps/api/src/infrastructure/wdk --workspaces=false -- register C:\ruta\node.json
npm start --prefix apps/api/src/infrastructure/wdk --workspaces=false -- report C:\ruta\report.json
```

El JSON del reporte tiene `event_id`, `device_uuid`, `threat_type` (`inundacion`,
`deslizamiento`, `incendio`), `lat`, `lng`, `zone_id`, `confidence` (0..1),
`exposure_count: {pedestrians, vehicles}`, `sensor_hash` (SHA-256 hex, 64 caracteres)
y `timestamp` (milisegundos Unix). La hora y antigüedad se validan con el reloj del
servidor: reportes de la hora UTC abierta, no futuros y de menos de cinco minutos.
No se aceptan importaciones tardías hacia horas ya cerradas.
`reward_usdt`, `status` y `tx_hash` siempre los determina el ledger.
Se descartan URLs de evidencia, video e imágenes; sólo se guardan metadatos.
Las coordenadas/UUID del ledger son datos operativos: no publicar el archivo.

También se puede usar `Ledger.register`, `Ledger.report` y `Ledger.settle` desde un
adaptador autenticado. Todos serializan operaciones, persisten antes de responder
y devuelven copias. `consensusEvents()` ofrece los eventos corroborados al futuro
consumidor institucional, que deberá filtrar vigencia y mapear su zona; no altera
automáticamente `/gestion` ni sus reglas, fuera de la propiedad de esta HU.

## Integración del circuito Vigía

El consumidor backend toma eventos Edge desde su outbox durable en PostgreSQL.
Después de verificar la firma, la habilitación del equipo, el entorno de demo y
la titularidad de la wallet, llama a `ingestVerifiedDemoReport` en `vigia.ts`.
Conserva el mismo ID, tiempo de captura y contenido en cada intento, y marca la
entrega sólo después de recibir el acuse. Un lock ocupado se puede reintentar.
Los eventos nuevos de cinco minutos o más quedan en la bitácora operativa sin
incentivo WDK. El replay exacto de un evento ya persistido devuelve el mismo
acuse aun después del cierre. Un ID reutilizado con otro contenido es un error
permanente. Los reportes manuales quedan en el circuito operativo y de rachas.

Para adaptar el registro PostgreSQL, mapear `eventId` a `event_id`, convertir
`occurredAt` de UTC a milisegundos en `timestamp` y tomar `zone_id` del
dispositivo validado. WDK requiere coordenadas de la señal registradas por el
backend. Si faltan, el reporte sigue operativo sin calcular cercanía ni pagar.
Si `exposureCount` es nulo, usar conteos cero sólo para el ledger. Usar
`confidence` y `sensorHash` del evento persistido y el UUID, modalidad y wallet
verificada del dispositivo. La versión del modelo permanece en PostgreSQL.
El paquete WDK instala dependencias propias. Se puede ejecutar el consumidor
como proceso dedicado con acceso al mismo ledger que el worker de liquidación.

El worker de liquidación usa `PULSO_WDK_VIGIA_DEMO=1` y opcionalmente
`PULSO_WDK_VIGIA_LEDGER_PATH`. El consumidor, el worker y la consulta deben
resolver la misma ruta. Usar almacenamiento persistente de un solo escritor y
una tesorería Sepolia dedicada. El corte espera cinco minutos después de cada
hora UTC para permitir corroboraciones que crucen el cambio de hora. Sólo
liquida señales originales corroboradas y genera como máximo una transferencia
por dispositivo y hora. Dos dispositivos elegibles pueden generar dos lotes.

`demoIncentives` recibe UUID autorizados por el backend y devuelve los montos
corroborados pendientes, el total liquidado y comprobantes Sepolia. El ledger
de demo está separado del de la CLI histórica y sus archivos no son intercambiables.

## Reglas

- Mismo dispositivo y amenaza a **<50 m y <300000 ms**: `DEDUPLICATED`, referencia
  `duplicate_of`, cero créditos adicionales. Se conserva la confianza máxima del
  original, sin sumar probabilidades ni permitir que repeticiones creen consenso.
- Dos dispositivos distintos, misma zona/amenaza y esa ventana espacial/temporal,
  ambos por encima del umbral: `consensus=true` en los reportes originales.
- Crédito fijo por reporte original elegible: `0.15` USD₮; cap `1.50` USD₮ por
  UUID/hora UTC; confianza mínima `0.80`. Configurables por entorno. Los reportes
  bajo umbral o que excedan el cap se conservan con recompensa cero.
- Aritmética interna entera de seis decimales; un ID repetido no vuelve a acreditar.
- El corte procesa sólo horas completas, una transferencia ERC20 por UUID/hora.
  No junta horas históricas diferentes en una transferencia nueva.
- `PAID` sólo tras recibo exitoso, al menos dos confirmaciones y log `Transfer`
  del token configurado, tesorería, receptor y cantidad exactos.
- Fallo antes de firmar: `HELD`; red incierta o sin confirmaciones: `RETRY`.
  Firma/hash se persisten **antes** de enviar. Cada reintento reenvía los mismos
  bytes y nonce; no crea una transferencia nueva. Un lote pendiente bloquea las
  firmas posteriores hasta resolverse. Reversión o recibo sin transferencia:
  `HELD/REVERTED`, exige revisión del operador y no se vuelve a enviar automáticamente.
- El saldo se mueve de pendiente a pagado sólo al confirmar, una única vez,
  incluso tras reinicio. `tx_hash` se guarda en lote, eventos pagados y nodo.

## Testnet EVM — configuración explícita del operador

Se admite únicamente **Sepolia, chainId 11155111**, comprobado por RPC al iniciar
y en cada operación. Se requiere un contrato ERC20 de prueba, con seis decimales,
cuya dirección/despliegue el operador haya verificado. No hay dirección USD₮
ficticia preconfigurada ni fallback a mainnet. Un token de prueba no es USD₮ real.
La tesorería necesita ETH de testnet para gas y saldo de ese token de prueba.
Usar una tesorería dedicada a este ledger: otro proceso no debe firmar con su nonce.

Guardar una semilla **exclusiva de pruebas** en un archivo privado fuera del repo;
el servicio la lee en memoria, no la imprime ni la guarda en el ledger. Aplicar
permisos del sistema al archivo. No usar wallets con fondos reales.

```powershell
$env:PULSO_WDK_ENABLE_TESTNET = '1'
$env:PULSO_WDK_RPC_URL = 'https://RPC_SEPOLIA_DEL_OPERADOR'
$env:PULSO_WDK_TOKEN_ADDRESS = 'DIRECCION_ERC20_DE_PRUEBA_VERIFICADA'
$env:PULSO_WDK_SEED_FILE = 'C:\ruta-privada\tesoreria-testnet.txt'
$env:PULSO_WDK_MAX_FEE_WEI = '1000000000000000'
$env:PULSO_WDK_CONFIRMATIONS = '2'
$env:PULSO_WDK_REWARD_USDT = '0.15'
$env:PULSO_WDK_HOURLY_CAP_USDT = '1.50'
$env:PULSO_WDK_MIN_CONFIDENCE = '0.80'
# Una pasada (corte de horas cerradas + reintentos):
npm start --prefix apps/api/src/infrastructure/wdk --workspaces=false -- once
# O worker continuo, comprueba cada 30 s; Ctrl+C cierra:
npm start --prefix apps/api/src/infrastructure/wdk --workspaces=false -- run
```

`PULSO_WDK_LEDGER_PATH` permite cambiar el archivo local; por defecto se usa
`.state/ledger.json` dentro de este módulo, ignorado por Git. El worker toma un lock
por pasada, por lo que los comandos de registro/reporte pueden operar entre cortes.
Si una CLI encuentra el lock ocupado, falla sin cambiar estado; reintentar después.

No se ha ejecutado un pago público como parte de esta entrega. Para verificarlo:
registrar un receptor controlado, aportar reporte elegible en la hora abierta,
esperar su cierre, ejecutar `once` y repetir hasta confirmar. Consultar el hash en
`https://sepolia.etherscan.io/tx/<tx_hash>` y comprobar receptor, contrato y cantidad.
Sin saldo/gas/RPC/token válidos no se debe declarar `PAID`. No compartir semillas
ni enviar archivos privados al repositorio para realizar esta prueba.

## Persistencia y operación

El archivo usa escritura temporal, `fsync` y reemplazo atómico antes de publicar
estado en memoria. Lock de directorio excluye dos escritores sobre la misma ruta.
Tras un crash puede quedar `<ledger>.lock`: verificar que no haya escritor vivo,
respaldar ledger y archivo temporal y retirar **sólo ese lock** para recuperar.
No borrar el ledger ni firmas pendientes: se perdería la idempotencia de pagos.
Guardar/copiar ledger como unidad; nunca restaurar un backup anterior a una difusión
sin reconciliar primero los hashes en cadena. Permisos 0600 donde el SO los soporte;
en Windows aplicar ACL al directorio privado. No es un ledger multiinstancia.

Las políticas WDK se adjuntan antes de recuperar la cuenta. Sólo permiten firmar
el calldata ERC20 exacto del lote autorizado, con cap y confianza vigentes, chainId
Sepolia, sin valor nativo y con máximo de gas/fee. `sendTransaction`, firmas de
mensajes y otras operaciones no tienen regla ALLOW. La difusión sólo acepta la
transacción firmada que corresponde al lote persistido. El plugin es una defensa
local; no sustituye autenticación, custodia o permisos del proceso.

## Fuentes y versiones fijadas

- [`@tetherto/wdk` 1.0.0-beta.24](https://github.com/tetherto/wdk).
- [`@tetherto/wdk-wallet-evm` 1.0.0-beta.29](https://docs.wdk.tether.io/sdk/wallet-modules/wallet-evm/api-reference/).
- [`@tetherto/wdk-policies` 1.0.0-beta.3](https://docs.wdk.tether.io/sdk/core-module/guides/transaction-policies/).
- `ethers` 6.17.0, alineado con el wallet EVM. Lockfile propio, sin cambiar pnpm raíz.

Registro de entrega y resultados: [completion.md](./completion.md).
