import { useEffect, useState, useSyncExternalStore } from 'react';
import { PulsiGreeting } from './PulsiGreeting';
import { getPulsiWelcomeVersion, subscribePulsiWelcome } from './pulsiWelcomeStore';

/** Mounted outside route pages so the login redirect cannot swallow the welcome. */
export function PulsiWelcome() {
  const version = useSyncExternalStore(subscribePulsiWelcome, getPulsiWelcomeVersion, () => 0);
  const [dismissedVersion, setDismissedVersion] = useState(0);
  const visible = version > dismissedVersion;
  useEffect(() => {
    if (!visible) return;
    const timer = window.setTimeout(() => setDismissedVersion(version), 7000);
    return () => window.clearTimeout(timer);
  }, [visible, version]);
  if (!visible) return null;
  return <aside
    aria-label="Bienvenida de Pulsi"
    className="no-print fixed right-4 top-24 z-[80] w-80 max-w-[calc(100vw-2rem)] rounded-2xl border border-green-200 bg-white p-4 text-navy-600 shadow-xl"
  >
    <div className="flex items-start justify-between gap-3">
      <div role="status" aria-live="polite">
        <h2 className="text-base font-bold">¡Bienvenido a Pulso BQ!</h2>
        <p className="mt-1 text-sm">Soy Pulsi, qué bueno tenerte aquí 💚</p>
      </div>
      <button type="button" aria-label="Cerrar bienvenida de Pulsi" onClick={() => setDismissedVersion(version)} className="flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-xl border border-navy-100 text-xl hover:bg-navy-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-green-600">×</button>
    </div>
    <PulsiGreeting key={version} variant="welcome" />
  </aside>;
}
