import { useState, type FormEvent, type ReactNode } from "react";
import { PulsoIconBadge } from "../../components/ui/PulsoIconBadge";
import { participationLabels, vigiaApi, type Participation } from "./vigiaApi";

export const button = "btn-pulso btn-pulso-primary";
export const secondary = "btn-pulso btn-pulso-outline";
export const field = "mt-1 block min-h-11 w-full rounded-xl border border-navy-200 bg-white px-3 py-2 text-sm focus:border-green-600";
export const page = "mx-auto max-w-6xl space-y-5 px-4 py-6 sm:px-6";
export const heading = "font-display text-2xl font-bold text-navy-600";
export function Card({ title, children }: { title: string; children: ReactNode }) {
  return <section className="card-alcaldia space-y-3"><h2 className="font-display text-lg font-semibold">{title}</h2>{children}</section>;
}
export function Problem({ message }: { message: string }) {
  return <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-800">{message}</p>;
}
export function useAction() {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  async function run(action: () => Promise<void>) {
    setPending(true);
    setError("");
    try { await action(); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "No se pudo completar la solicitud."); }
    finally { setPending(false); }
  }
  return { pending, error, run };
}

export function JoinVigia({ onNavigate }: { onNavigate: (to: string) => void }) {
  const [sent, setSent] = useState(false);
  const { pending, error, run } = useAction();
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    void run(async () => {
      await vigiaApi.apply(String(data.get("email")).trim(), data.get("participation") as Participation);
      setSent(true);
    });
  }
  return <div className={page}>
    <div className="grid gap-5 md:grid-cols-2">
      <section className="card-alcaldia space-y-4">
        <PulsoIconBadge icon="shield" tone="green" size="md" />
        <h1 className={heading}>Únete como vigía urbano</h1>
        <p>Ayuda a tu barrio a detectar a tiempo arroyos, inundaciones y otras situaciones de riesgo en Barranquilla.</p>
        <p>Envía reportes desde un lugar seguro o vincula una cámara para detectar señales en tu equipo. Las imágenes permanecen en el dispositivo.</p>
        <button className={secondary} onClick={() => onNavigate("/login")}>Ya tengo cuenta</button>
      </section>
      <Card title="Solicita tu ingreso">
        {sent ? <p role="status">Recibimos tu solicitud. Te estaremos contactando.</p> :
          <form className="space-y-4" onSubmit={submit}>
            <label className="block">Correo electrónico<input className={field} name="email" type="email" autoComplete="email" maxLength={254} required /></label>
            <label className="block">¿Cómo quieres participar?
              <select className={field} name="participation">{Object.entries(participationLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select>
            </label>
            <button className={button} disabled={pending}>{pending ? "Enviando…" : "Enviar solicitud"}</button>
          </form>}
        {error && <Problem message={error} />}
      </Card>
    </div>
  </div>;
}

export function EnrollVigia({ onNavigate }: { onNavigate: (to: string, options?: { replace?: boolean }) => void }) {
  const [token] = useState(() => new URLSearchParams(window.location.hash.slice(1)).get("token") ?? "");
  const { pending, error, run } = useAction();
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    void run(async () => {
      await vigiaApi.enroll(token, String(data.get("name")).trim(), String(data.get("password")));
      onNavigate("/login", { replace: true });
    });
  }
  return <div className={page}>
    <div className="mx-auto max-w-lg">
      <Card title="Activa tu cuenta de vigía">
        {token ? <form className="space-y-4" onSubmit={submit}>
          <p>Completa el alta con el enlace de Gestión. Luego inicia sesión con el correo de tu solicitud.</p>
          <label className="block">Nombre<input className={field} name="name" autoComplete="name" maxLength={100} required /></label>
          <label className="block">Contraseña<input className={field} name="password" type="password" autoComplete="new-password" minLength={8} maxLength={128} required /></label>
          <button className={button} disabled={pending}>{pending ? "Activando…" : "Activar cuenta"}</button>
        </form> : <Problem message="Abre el enlace de activación que te compartió Gestión." />}
        {error && <Problem message={error} />}
      </Card>
    </div>
  </div>;
}
