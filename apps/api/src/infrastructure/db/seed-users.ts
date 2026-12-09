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

const SEED_ACCOUNTS: SeedAccount[] = [
  {
    email: process.env.SEED_GESTOR_EMAIL ?? "gestor@pulsobq.gov.co",
    password: process.env.SEED_GESTOR_PASSWORD ?? "PulsoGestion2026!",
    name: "Coordinación Gestión del Riesgo",
    role: "gestor_riesgo",
  },
  {
    email: process.env.SEED_CAMPO_EMAIL ?? "campo@pulsobq.gov.co",
    password: process.env.SEED_CAMPO_PASSWORD ?? "PulsoCampo2026!",
    name: "Inspección Técnica en Terreno",
    role: "funcionario_campo",
  },
];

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
  for (const account of SEED_ACCOUNTS) {
    await upsertSeedUser(account);
  }
  await pool.end();
}

main().catch(async (err) => {
  console.error("Error sembrando usuarios:", err);
  await pool.end();
  process.exit(1);
});
