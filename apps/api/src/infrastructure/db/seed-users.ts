import { eq } from "drizzle-orm";
import { auth, type AppRole } from "../auth/auth.js";
import { db, pool } from "./index.js";
import { user } from "./schema.js";

interface SeedAccount {
  email: string;
  password: string;
  name: string;
  role: AppRole;
}

function requireSeedPassword(key: "SEED_GESTOR_PASSWORD" | "SEED_CAMPO_PASSWORD") {
  const password = process.env[key];
  if (!password || password.trim().length < 20) {
    throw new Error(`Configura ${key} con una contraseña privada de al menos 20 caracteres.`);
  }
  return password;
}

function getSeedAccounts(): SeedAccount[] {
  return [
    {
      email: process.env.SEED_GESTOR_EMAIL ?? "gestor@pulsobq.gov.co",
      password: requireSeedPassword("SEED_GESTOR_PASSWORD"),
      name: "Coordinación Gestión del Riesgo",
      role: "gestor_riesgo",
    },
    {
      email: process.env.SEED_CAMPO_EMAIL ?? "campo@pulsobq.gov.co",
      password: requireSeedPassword("SEED_CAMPO_PASSWORD"),
      name: "Inspección Técnica en Terreno",
      role: "funcionario_campo",
    },
    {
      email: process.env.SEED_FAMILIA_EMAIL ?? "familia@pulsobq.gov.co",
      password:
        process.env.SEED_FAMILIA_PASSWORD ?? "PulsoBQ_Local_Familia_QA_2026!",
      name: "Familia / Consulta Ciudadana",
      role: "familia" as unknown as AppRole,
    },
  ];
}

async function upsertSeedUser(entry: SeedAccount): Promise<void> {
  const existing = await db
    .select({ id: user.id, role: user.role })
    .from(user)
    .where(eq(user.email, entry.email))
    .limit(1);

  if (existing.length === 0) {
    await auth.api.signUpEmail({
      body: {
        email: entry.email,
        password: entry.password,
        name: entry.name,
      },
    });
  }

  await db
    .update(user)
    .set({ role: entry.role, name: entry.name, updatedAt: new Date() })
    .where(eq(user.email, entry.email));

  console.log(`Usuario semilla listo: ${entry.email} (${entry.role})`);
}

async function main() {
  for (const account of getSeedAccounts()) {
    await upsertSeedUser(account);
  }
  await pool.end();
}

main().catch(async (err) => {
  console.error("Error sembrando usuarios:", err);
  await pool.end();
  process.exit(1);
});
