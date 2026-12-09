import { useEffect, useState } from "react";
import { getHealth, type HealthResponse } from "./lib/api";

export default function App() {
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    getHealth()
      .then(setHealth)
      .catch((err: Error) => setError(err.message));
  }, []);

  return (
    <main className="min-h-screen bg-slate-950 px-4 py-8 text-slate-100">
      <section className="mx-auto max-w-xl rounded-2xl border border-slate-800 bg-slate-900 p-6 shadow-xl">
        <p className="text-xs font-semibold uppercase tracking-wider text-emerald-400">
          Territorio Previene · Open Source MIT
        </p>
        <h1 className="mt-2 text-2xl font-bold">
          Pulso Barranquilla Previene
        </h1>
        <p className="mt-2 text-sm text-slate-300">
          Base monorepo mobile-first lista para conectar{" "}
          <code>/consulta</code>, <code>/gestion</code> y <code>/campo</code>.
        </p>
        <div className="mt-4 rounded-xl border border-slate-800 bg-slate-950 p-4 text-xs">
          {health ? (
            <p className="text-emerald-300">
              API: {health.service} · Base de datos: {health.db}
            </p>
          ) : error ? (
            <p className="text-amber-300">API sin conexión local: {error}</p>
          ) : (
            <p className="text-slate-400">Verificando API...</p>
          )}
        </div>
      </section>
    </main>
  );
}
