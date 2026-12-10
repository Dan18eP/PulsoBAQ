"use strict";

/**
 * Escenario reproducible de réplica P2P entre dos nodos Pear/Bare + Hyperswarm.
 * Emite únicamente un evento sintético marcado como PRUEBA-P2P-SIMULADA;
 * no modifica fechas del sample oficial ni requiere acceso a Internet.
 */

const { once } = require("node:events");
const { randomBytes } = require("node:crypto");
const DHT = require("hyperdht");
const createTestnet = require("hyperdht/testnet");
const { createPeer } = require("./peer.cjs");

async function waitEvent(emitter, event, timeoutMs = 20000) {
  return Promise.race([
    once(emitter, event),
    new Promise((_, reject) => {
      const timer = setTimeout(
        () => reject(new Error(`Timeout esperando evento P2P: ${event}`)),
        timeoutMs,
      );
      timer.unref();
    }),
  ]);
}

async function runTwoPeerScenario() {
  const network = await createTestnet(3);
  const seedA = randomBytes(32);
  const seedB = randomBytes(32);
  const topic = randomBytes(32).toString("hex");
  const keyA = DHT.keyPair(seedA).publicKey.toString("hex");
  const keyB = DHT.keyPair(seedB).publicKey.toString("hex");

  const testAlert = {
    id_alerta: "PRUEBA-P2P-SIMULADA-ZI01",
    id_zona: "ZI-01",
    severidad: "ALERTA_ROJA",
    fecha_hora: "2026-09-16 14:00",
    lluvia_mm: 38.0,
    umbral_lluvia_mm_h: 25,
  };

  let peerA;
  let peerB;
  try {
    peerA = createPeer({
      seed: seedA.toString("hex"),
      topic,
      bootstrap: network.bootstrap,
      allowKeys: [keyB],
    });
    peerB = createPeer({
      seed: seedB.toString("hex"),
      topic,
      bootstrap: network.bootstrap,
      allowKeys: [keyA],
    });

    await Promise.all([waitEvent(peerA, "ready"), waitEvent(peerB, "ready")]);
    const snapshotOnB = waitEvent(peerB, "snapshot");

    peerA.publish([
      {
        ...testAlert,
        telefono_privado: "NO-DEBE-REPLICARSE",
      },
    ]);

    await snapshotOnB;
    const received = peerB.read();
    if (!received || received.alerts.length !== 1) {
      throw new Error("El nodo B no recibió la alerta de prueba replicada.");
    }
    if ("telefono_privado" in received.alerts[0]) {
      throw new Error("Se filtró un campo privado en el snapshot P2P.");
    }
    console.log(
      JSON.stringify({
        ok: true,
        escenario: "p2p_dos_equipos_prueba",
        nota: "Alerta identificada como prueba (id_alerta=PRUEBA-P2P-SIMULADA-ZI01); fechas del sample intactas.",
        emisor: keyA.slice(0, 12) + "...",
        receptor: keyB.slice(0, 12) + "...",
        recibido_en_b: received.alerts,
      }),
    );
  } finally {
    if (peerA) await peerA.close();
    if (peerB) await peerB.close();
    await network.destroy();
  }
}

runTwoPeerScenario().catch((err) => {
  console.error("Fallo escenario P2P de prueba:", err.message);
  process.exitCode = 1;
});
