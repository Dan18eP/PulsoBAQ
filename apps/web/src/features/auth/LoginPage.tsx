import { useEffect, useState, type FormEvent } from "react";
import { getHealth, type HealthResponse } from "../../lib/api";
import { authClient, signIn, useSession } from "../../lib/auth-client";
import { extractUserRole, getPostLoginRoute } from "./authHelpers";

interface LoginPageProps {
  onNavigate: (to: string, options?: { replace?: boolean }) => void;
}

const DEMO_SEED_ACCOUNTS = [
  {
    label: "Gestor del Riesgo (/gestion)",
    email: "gestor@pulsobq.gov.co",
    password: "PulsoGestion2026!",
    roleBadge: "gestor_riesgo",
    description: "Centro de mando, Mapa 2.5D, Plan 14 zonas, simulador y CSV.",
  },
  {
    label: "Funcionario de Campo (/campo)",
    email: "campo@pulsobq.gov.co",
    password: "PulsoCampo2026!",
    roleBadge: "funcionario_campo",
    description: "Cola priorizada de 30 obras 2026 sin visita y ficha familiar.",
  },
] as const;

export function LoginPage({ onNavigate }: LoginPageProps) {
  const { data: sessionData } = useSession();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [apiOffline, setApiOffline] = useState(false);

  useEffect(() => {
    getHealth()
      .then((res) => {
        setHealth(res);
        setApiOffline(false);
      })
      .catch(() => {
        setApiOffline(true);
      });
  }, []);

  useEffect(() => {
    const activeRole = extractUserRole(sessionData?.user);
    if (sessionData?.user && activeRole) {
      onNavigate(getPostLoginRoute(activeRole), { replace: true });
    }
  }, [sessionData, onNavigate]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSubmitting(true);

    try {
      const result = await signIn.email({
        email: email.trim(),
        password,
      });

      if (result.error) {
        setErrorMsg(
          result.error.message ||
            "Credenciales inválidas o usuario no registrado en PostgreSQL.",
        );
        return;
      }

      let resolvedRole = extractUserRole(result.data?.user);
      if (!resolvedRole) {
        const freshSession = await authClient.getSession();
        resolvedRole = extractUserRole(freshSession.data?.user);
      }

      onNavigate(getPostLoginRoute(resolvedRole), { replace: true });
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? `No fue posible conectar con /api/auth: ${err.message}`
          : "Error de red al autenticar con better-auth.",
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto flex max-w-md flex-col gap-5 px-4 py-6 sm:py-10">
      <div className="rounded-2xl border border-slate-800 bg-slate-900/90 p-5 shadow-xl sm:p-6">
        <div className="flex items-center justify-between gap-2">
          <span className="rounded-full border border-sky-500/30 bg-sky-500/10 px-2.5 py-0.5 text-[11px] font-semibold text-sky-300">
            RBAC · better-auth
          </span>
          <span
            className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
              health?.db === "connected"
                ? "bg-emerald-500/15 text-emerald-300"
                : apiOffline
                  ? "bg-amber-500/15 text-amber-300"
                  : "bg-slate-800 text-slate-300"
            }`}
          >
            {health?.db === "connected"
              ? "API + PostgreSQL activos"
              : apiOffline
                ? "API local apagada"
                : "Verificando API..."}
          </span>
        </div>

        <h1 className="mt-3 text-xl font-bold text-white sm:text-2xl">
          Acceso Institucional
        </h1>
        <p className="mt-1.5 text-xs leading-relaxed text-slate-300">
          Protección estricta <strong>Ley 1581 de 2012</strong>: el detalle por
          predio y las visitas técnicas requieren sesión autenticada según rol
          oficial. La ciudadanía puede consultar el riesgo zonal sin login.
        </p>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <label
              htmlFor="login-email"
              className="block text-xs font-semibold text-slate-200"
            >
              Correo institucional
            </label>
            <input
              id="login-email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="gestor@pulsobq.gov.co"
              className="mt-1.5 min-h-[46px] w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 transition focus:border-sky-400"
            />
          </div>

          <div>
            <label
              htmlFor="login-password"
              className="block text-xs font-semibold text-slate-200"
            >
              Contraseña
            </label>
            <input
              id="login-password"
              type="password"
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••••••"
              className="mt-1.5 min-h-[46px] w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 transition focus:border-sky-400"
            />
          </div>

          {errorMsg && (
            <div
              role="alert"
              className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-200"
            >
              {errorMsg}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="min-h-[48px] w-full rounded-xl bg-sky-500 px-4 py-3 text-sm font-bold text-slate-950 shadow-lg transition hover:bg-sky-400 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {submitting ? "Verificando sesión..." : "Iniciar sesión y redirigir"}
          </button>
        </form>

        <div className="mt-4 border-t border-slate-800 pt-4">
          <button
            type="button"
            onClick={() => onNavigate("/consulta")}
            className="min-h-[44px] w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs font-semibold text-slate-200 transition hover:bg-slate-800"
          >
            Volver al Portal Ciudadano Público (sin login)
          </button>
        </div>
      </div>

      {/* Autocompletado de cuentas semilla reales (seed-users.ts) para jurados */}
      <section
        aria-label="Cuentas semilla de evaluación"
        className="rounded-2xl border border-slate-800/80 bg-slate-900/60 p-4"
      >
        <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
          Cuentas Semilla Oficiales (Autocompletar 1 toque)
        </p>
        <div className="mt-2.5 space-y-2">
          {DEMO_SEED_ACCOUNTS.map((acc) => (
            <button
              key={acc.email}
              type="button"
              onClick={() => {
                setEmail(acc.email);
                setPassword(acc.password);
                setErrorMsg(null);
              }}
              className="flex min-h-[48px] w-full flex-col items-start rounded-xl border border-slate-800 bg-slate-950/90 px-3.5 py-2.5 text-left transition hover:border-sky-500/40 hover:bg-slate-900"
            >
              <div className="flex w-full items-center justify-between gap-2">
                <span className="text-xs font-bold text-slate-100">
                  {acc.label}
                </span>
                <span className="rounded bg-slate-800 px-2 py-0.5 font-mono text-[10px] text-emerald-300">
                  {acc.roleBadge}
                </span>
              </div>
              <span className="mt-0.5 text-[11px] text-slate-400">
                {acc.description}
              </span>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}
