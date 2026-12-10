import { and, asc, eq, lte } from "drizzle-orm";
import { db, pool } from "../../infrastructure/db/index.js";
import { vigiaApplications, vigiaDevices, vigiaReports } from "../../infrastructure/db/schema.js";
import { pathToFileURL } from "node:url";

const WINDOW_MS = 300_000;
type Participation = "ciudadano" | "conductor" | "comercio_cctv";

function demoWallets(): Map<string, string> {
  const raw: unknown = JSON.parse(process.env.VIGIA_DEMO_WALLETS ?? "{}");
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) throw Error("INVALID_DEMO_WALLET_CONFIG");
  const wallets = new Map<string, string>();
  for (const [device, address] of Object.entries(raw)) {
    if (!/^[a-f0-9-]{36}$/.test(device) || typeof address !== "string" || !/^0x[a-f0-9]{40}$/i.test(address) || /^0x0{40}$/i.test(address)) {
      throw Error("INVALID_DEMO_WALLET_CONFIG");
    }
    wallets.set(device, address);
  }
  if (new Set([...wallets.values()].map((address) => address.toLowerCase())).size !== wallets.size) {
    throw Error("DEMO_WALLET_REUSED");
  }
  return wallets;
}

/** Solo el operador configura UUIDs y direcciones de prueba bajo su control. */
export function demoLedgerAvailable() {
  return process.env.VIGIA_ENVIRONMENT === "demo" && process.env.PULSO_WDK_VIGIA_DEMO === "1";
}

export async function drainVigiaWdk() {
  if (!demoLedgerAvailable()) throw Error("DEMO_LEDGER_DISABLED");
  const wallets = demoWallets();
  if (!wallets.size) throw Error("DEMO_WALLETS_REQUIRED");
  const { ingestVerifiedDemoReport } = await import("../../infrastructure/wdk/vigia.js");
  const { policyFromEnv } = await import("../../infrastructure/wdk/worker.js");
  const policy = policyFromEnv(process.env);
  let delivered = 0;
  for (let index = 0; index < 30; index++) {
    const result = await db.transaction(async (tx) => {
      const [report] = await tx.select().from(vigiaReports).where(and(
        eq(vigiaReports.environment, "demo"), eq(vigiaReports.origin, "edge"),
        eq(vigiaReports.ledgerState, "queued"), lte(vigiaReports.ledgerRetryAt, new Date()),
      )).orderBy(asc(vigiaReports.createdAt)).limit(1).for("update", { skipLocked: true });
      if (!report) return "empty";

      const update = (ledgerState: "delivered" | "ineligible" | "queued", ledgerRetryAt = new Date()) =>
        tx.update(vigiaReports).set({ ledgerState, ledgerRetryAt }).where(eq(vigiaReports.id, report.id));
      const timestamp = report.occurredAt.getTime();
      if (!report.deviceId || report.status === "dismissed" || Date.now() - timestamp >= WINDOW_MS ||
          report.latitude === null || report.longitude === null || report.confidence === null || !report.sensorHash ||
          report.confidence < policy.min_confidence) {
        await update("ineligible");
        return "skipped";
      }

      const [device] = await tx.select({ status: vigiaDevices.status, participation: vigiaApplications.participation })
        .from(vigiaDevices).innerJoin(vigiaApplications, eq(vigiaApplications.userId, vigiaDevices.ownerId))
        .where(and(eq(vigiaDevices.id, report.deviceId), eq(vigiaDevices.environment, "demo"))).for("update", { of: vigiaDevices });
      const address = wallets.get(report.deviceId);
      if (!address || timestamp > Date.now() || device?.status === "paused" || device?.status === "pending") {
        await update("queued", new Date(Date.now() + 5_000));
        return "deferred";
      }
      if (device?.status !== "active") {
        await update("ineligible");
        return "skipped";
      }
      try {
        await ingestVerifiedDemoReport({
          origin: "edge", environment: "demo",
          node: { device_uuid: report.deviceId, role: device.participation as Participation, wallet_address: address },
          report: {
            event_id: report.id, device_uuid: report.deviceId, threat_type: report.threatType as "inundacion" | "deslizamiento" | "incendio",
            lat: report.latitude, lng: report.longitude, zone_id: report.zoneId, confidence: report.confidence,
            exposure_count: report.exposureCount ?? { pedestrians: 0, vehicles: 0 },
            sensor_hash: report.sensorHash, timestamp,
          },
        }, policy);
      } catch (error) {
        console.warn("[vigia] WDK no aceptó la entrega:", (error as Error).name);
        await update("queued", new Date(Date.now() + 5_000));
        return "deferred";
      }
      await update("delivered");
      return "delivered";
    });
    if (result === "empty") break;
    if (result === "delivered") delivered++;
  }
  return delivered;
}

async function main() {
  const watch = process.argv.includes("--watch");
  const stop = new AbortController();
  process.once("SIGINT", () => stop.abort());
  process.once("SIGTERM", () => stop.abort());
  try {
    do {
      const delivered = await drainVigiaWdk();
      if (delivered || !watch) console.log(`[vigia] Eventos enviados al ledger: ${delivered}`);
      if (watch && !stop.signal.aborted) {
        const { setTimeout } = await import("node:timers/promises");
        await setTimeout(2_000, undefined, { signal: stop.signal }).catch((error: Error) => {
          if (error.name !== "AbortError") throw error;
        });
      }
    } while (watch && !stop.signal.aborted);
  } finally {
    await pool.end();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error: Error) => {
    console.error("[vigia] Consumidor WDK no completado:", error.name);
    process.exitCode = 1;
  });
}
