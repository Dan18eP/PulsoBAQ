import { useEffect, useState, type FormEvent } from "react";
import { PulsoBrand } from "../../components/ui/PulsoBrand";
import { PulsoIcon } from "../../components/ui/PulsoIcon";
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
    description: "Mapa 2.5D completo, Plan 14 zonas, simulador y exportación CSV.",
  },
  {
    label: "Funcionario de Campo (/campo)",
    email: "campo@pulsobq.gov.co",
    password: "PulsoCampo2026!",
    roleBadge: "funcionario_campo",
    description: "Cola priorizada de 30 obras 2026 sin visita y ficha familiar.",
  },
] as const;

const INSTITUTIONAL_PILLARS = [
  {
    icon: "layers" as const,
    title: "Gemelo Digital 2.5D",
    desc: "910 inmuebles y 14 zonas de amenaza con simulación Antes vs. Después.",
  },
  {
    icon: "shield" as const,
    title: "Cumplimiento Ley 1523 y 1581",
    desc: "Priorización explicable 0–100 y protección estricta de datos personales.",
  },
  {
    icon: "building" as const,
    title: "Operación en Terreno (/campo)",
    desc: "Inspección de construcciones 2026 sin visita y entrega de ficha familiar.",
  },
];

export function LoginPage({ onNavigate }: LoginPageProps) {
  const { data: sessionData } = useSession();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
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
    <div className="animate-gentle-enter mx-auto max-w-6xl px-4 py-6 sm:px-6 lg:py-10">
      <div className="grid overflow-hidden rounded-3xl border border-navy-100 bg-white shadow-xl lg:grid-cols-2">
        {/* Panel Institucional Alcaldía de Barranquilla (color plano #142334, patrón NexoEdu) */}
        <aside className="hidden flex-col justify-between bg-navy-600 p-10 text-white lg:flex">
          <div>
            <img
              src="/brand/alcaldia-barranquilla-blanco.png"
              alt="Alcaldía de Barranquilla"
              className="h-12 w-auto object-contain"
            />
            <div className="mt-6 mb-5 flex h-1.5 w-24 overflow-hidden rounded-full" aria-hidden="true">
              <span className="flex-1 bg-red-500" />
              <span className="flex-1 bg-yellow-400" />
              <span className="flex-1 bg-green-500" />
            </div>
            <h1 className="font-display text-3xl font-bold leading-tight">
              Sistema Distrital de Prevención del Riesgo Territorial
            </h1>
            <p className="mt-3 max-w-md text-sm leading-relaxed text-navy-100">
              Acceso exclusivo para el equipo de Gestión del Riesgo y
              funcionarios de campo de la Alcaldía Distrital de Barranquilla.
            </p>
          </div>

          <div className="mt-8 space-y-3">
            {INSTITUTIONAL_PILLARS.map((item) => (
              <div
                key={item.title}
                className="flex items-start gap-3.5 rounded-2xl border border-white/10 bg-navy-700/70 p-3.5"
              >
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-green-500/20 text-yellow-400">
                  <PulsoIcon name={item.icon} className="h-5 w-5" />
                </span>
                <div>
                  <p className="font-display text-sm font-semibold text-white">
                    {item.title}
                  </p>
                  <p className="mt-0.5 text-xs text-navy-100">{item.desc}</p>
                </div>
              </div>
            ))}
          </div>
        </aside>

        {/* Panel de Autenticación better-auth */}
        <section className="flex flex-col justify-center p-6 sm:p-10">
          <div className="mx-auto w-full max-w-sm">
            <div className="flex items-center justify-between gap-2">
              <PulsoBrand variant="full" />
              <span
                className={`badge-clean ${
                  health?.db === "connected"
                    ? "bg-green-100 text-green-700"
                    : apiOffline
                      ? "bg-yellow-100 text-yellow-700"
                      : "bg-navy-50 text-ink-soft"
                }`}
              >
                {health?.db === "connected"
                  ? "API + BD activos"
                  : apiOffline
                    ? "API apagada"
                    : "Verificando..."}
              </span>
            </div>

            <div className="mt-5">
              <h2 className="font-display text-2xl font-bold text-navy-600">
                Acceso Funcionarios
              </h2>
              <p className="mt-1 text-xs text-ink-soft">
                Autenticación real RBAC con <code>better-auth</code>.
              </p>
            </div>

            <form onSubmit={handleSubmit} className="mt-5 space-y-4">
              <div>
                <label
                  htmlFor="login-email"
                  className="mb-1.5 block text-xs font-semibold text-navy-600"
                >
                  Correo institucional
                </label>
                <div className="relative">
                  <span className="pointer-events-none absolute inset-y-0 left-3.5 flex items-center text-navy-400">
                    <PulsoIcon name="mail" className="h-4 w-4" />
                  </span>
                  <input
                    id="login-email"
                    type="email"
                    required
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="gestor@pulsobq.gov.co"
                    className="min-h-[46px] w-full rounded-xl border border-navy-200 bg-[#f8f9fa] py-2.5 pl-10 pr-3.5 text-sm text-navy-600 placeholder-ink-muted transition focus:border-green-500 focus:bg-white focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="login-password"
                  className="mb-1.5 block text-xs font-semibold text-navy-600"
                >
                  Contraseña
                </label>
                <div className="relative">
                  <span className="pointer-events-none absolute inset-y-0 left-3.5 flex items-center text-navy-400">
                    <PulsoIcon name="lock" className="h-4 w-4" />
                  </span>
                  <input
                    id="login-password"
                    type={showPassword ? "text" : "password"}
                    required
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••••••"
                    className="min-h-[46px] w-full rounded-xl border border-navy-200 bg-[#f8f9fa] py-2.5 pl-10 pr-11 text-sm text-navy-600 placeholder-ink-muted transition focus:border-green-500 focus:bg-white focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={
                      showPassword ? "Ocultar contraseña" : "Mostrar contraseña"
                    }
                    className="absolute inset-y-0 right-2.5 flex items-center rounded-lg px-1.5 text-navy-400 hover:text-navy-600"
                  >
                    <PulsoIcon
                      name={showPassword ? "eyeOff" : "eye"}
                      className="h-4 w-4"
                    />
                  </button>
                </div>
              </div>

              {errorMsg && (
                <div
                  role="alert"
                  className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs font-medium text-red-700"
                >
                  {errorMsg}
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="btn-pulso btn-pulso-primary w-full py-3 text-sm"
              >
                <span>
                  {submitting ? "Verificando sesión..." : "Iniciar sesión"}
                </span>
                <PulsoIcon name="chevronRight" className="h-4 w-4" />
              </button>
            </form>

            {/* Cuentas semilla de 1 toque */}
            <div className="mt-5 space-y-2 border-t border-navy-100 pt-4">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                Cuentas Semilla Oficiales (1 toque)
              </p>
              {DEMO_SEED_ACCOUNTS.map((acc) => (
                <button
                  key={acc.email}
                  type="button"
                  onClick={() => {
                    setEmail(acc.email);
                    setPassword(acc.password);
                    setErrorMsg(null);
                  }}
                  className="flex min-h-[46px] w-full flex-col items-start rounded-xl border border-navy-100 bg-[#f8f9fa] px-3 py-2 text-left transition hover:border-green-400 hover:bg-green-50/50"
                >
                  <div className="flex w-full items-center justify-between gap-2">
                    <span className="text-xs font-bold text-navy-600">
                      {acc.label}
                    </span>
                    <span className="rounded-full bg-green-100 px-2 py-0.5 font-mono text-[10px] font-semibold text-green-700">
                      {acc.roleBadge}
                    </span>
                  </div>
                  <span className="mt-0.5 text-[11px] text-ink-soft">
                    {acc.description}
                  </span>
                </button>
              ))}
            </div>

            {/* Co-branding Alcaldía de Barranquilla (estilo Login.js del ZIP) */}
            <div className="mt-6 border-t border-navy-100 pt-5">
              <p className="text-center text-[10px] font-semibold uppercase tracking-wider text-ink-muted">
                Una iniciativa de
              </p>
              <div className="mt-3 flex items-center justify-center gap-5">
                <img
                  src="/brand/pulsobq-symbol.png"
                  alt="PulsoBQ"
                  className="h-8 w-auto object-contain"
                />
                <span className="h-8 w-px bg-navy-100" />
                <img
                  src="/brand/alcaldia-barranquilla.png"
                  alt="Alcaldía de Barranquilla"
                  className="h-9 w-auto object-contain"
                />
              </div>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
