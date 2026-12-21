import { createPortal } from 'react-dom';
import { PulsoIcon } from './ui/PulsoIcon';
import { familyGuidance, THREAT_LABELS } from '../features/campo/familyGuidance';
import type { CampoInmueble } from '../features/campo/types';

interface Props {
  inmueble: CampoInmueble;
  visitedAt?: string;
}

const LEVELS = {
  BAJO: { text: 'Verde · Riesgo bajo', color: '#166534', bg: '#ecfdf5' },
  MODERADO: { text: 'Amarillo · Riesgo moderado', color: '#854d0e', bg: '#fefce8' },
  ALTO: { text: 'Naranja · Riesgo alto', color: '#9a3412', bg: '#fff7ed' },
  CRITICO: { text: 'Rojo · Riesgo crítico', color: '#991b1b', bg: '#fef2f2' },
};

function SheetContent({ inmueble, visitedAt }: Props) {
  const level = LEVELS[inmueble.nivel_riesgo];
  return (
    <article className="family-sheet" aria-label="Ficha familiar de prevención">
      <div className="family-tricolor" aria-hidden="true">
        <span style={{ background: '#ef4444' }} />
        <span style={{ background: '#ffea00' }} />
        <span style={{ background: '#279b48' }} />
      </div>

      <header className="family-header">
        <div className="family-brands">
          <img
            src="/brand/alcaldia-barranquilla.png"
            alt="Alcaldía de Barranquilla"
            className="family-brand-img"
          />
          <span className="family-divider" aria-hidden="true" />
          <img src="/brand/pulsobq-logo.png" alt="PulsoBQ" className="family-brand-img" />
        </div>
        <div className="family-dependency">
          <strong>ALCALDÍA DE BARRANQUILLA</strong>
          <span>OFICINA DE GESTIÓN DEL RIESGO</span>
        </div>
      </header>

      <h2>Una familia preparada</h2>
      <p className="family-lead">Tu ficha de prevención · {inmueble.barrio}</p>
      <p className="family-date">
        {visitedAt
          ? `Visita registrada: ${new Intl.DateTimeFormat('es-CO', {
              dateStyle: 'long',
              timeZone: 'America/Bogota',
            }).format(new Date(visitedAt))}`
          : 'Visita pendiente. Información previa al registro.'}
      </p>

      <div
        className="family-risk"
        style={{ borderColor: level.color, backgroundColor: level.bg }}
      >
        <div className="family-risk-badge" style={{ color: level.color }}>
          <span className="family-dot" style={{ backgroundColor: level.color }} />
          <strong>{level.text}</strong>
        </div>
        <p>
          {THREAT_LABELS[inmueble.tipo_amenaza] ?? 'Amenaza territorial'} · Puntaje{' '}
          <strong>{inmueble.puntaje_riesgo}/100</strong>
        </p>
        <p>
          Medida preventiva propuesta: <strong>{inmueble.medida_recomendada}</strong>
        </p>
      </div>

      <h3>Qué podemos hacer en familia</h3>
      <ol>
        {familyGuidance(inmueble).map((step) => (
          <li key={step}>{step}</li>
        ))}
      </ol>

      <div className="family-plan">
        <h3>Completemos nuestro plan</h3>
        <p>Punto de encuentro acordado con las autoridades del barrio:</p>
        <div className="family-line" />
        <p>Persona de apoyo y forma de contacto:</p>
        <div className="family-line" />
      </div>

      <div className="family-contacts">
        <span>Línea de Emergencias: <strong>123</strong></span>
        <span>Bomberos Barranquilla: <strong>119</strong></span>
      </div>

      <p className="family-footnote">
        El puntaje describe el riesgo estimado con los datos disponibles; no es una alerta en
        tiempo real ni una orden de evacuación. Sigue siempre las indicaciones de las autoridades.
      </p>
      <p className="family-footnote">
        Conserva esta ficha para tu familia. No incluye nombres, teléfonos, datos de hogares ni
        identificadores de viviendas.
      </p>
    </article>
  );
}

/** Una única copia en papel: portal directo al body que excluye toda la interfaz. */
export function FamilyPrintableSheet(props: Props) {
  return (
    <>
      <style>{`
        .family-sheet { background:#fff; color:#142334; border:1px solid #d3dae4; border-radius:18px; padding:24px; font:16px/1.55 Inter,system-ui,sans-serif; overflow-wrap:anywhere; box-shadow:0 10px 26px -14px rgb(20 35 52 / 0.2); }
        .family-tricolor { display:flex; height:5px; border-radius:999px; overflow:hidden; margin-bottom:14px; }
        .family-tricolor span { flex:1; }
        .family-header { display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:12px; padding-bottom:12px; border-bottom:1px solid #eef1f5; margin-bottom:12px; }
        .family-brands { display:flex; align-items:center; gap:10px; }
        .family-brand-img { height:28px; width:auto; object-fit:contain; }
        .family-divider { width:1px; height:24px; background:#d3dae4; }
        .family-dependency { display:flex; flex-direction:column; font-size:10px; letter-spacing:.08em; text-transform:uppercase; color:#142334; }
        .family-dependency span { color:#279b48; font-weight:700; }
        .family-sheet h2 { font-size:26px; line-height:1.2; font-weight:800; margin:4px 0 8px; }
        .family-sheet h3 { font-size:18px; font-weight:750; margin:18px 0 8px; }
        .family-sheet p { margin:6px 0; }
        .family-lead { font-size:18px; font-weight:600; color:#23384f; }
        .family-date { font-size:14px; color:#4b5a6e; }
        .family-risk { margin:16px 0; padding:14px 16px; border:2px solid; border-left-width:7px; border-radius:12px; }
        .family-risk-badge { display:flex; align-items:center; gap:8px; margin-bottom:4px; }
        .family-dot { width:10px; height:10px; border-radius:999px; flex-shrink:0; }
        .family-sheet ol { padding-left:24px; list-style:decimal; }
        .family-sheet li { padding-left:6px; margin:8px 0; }
        .family-plan { margin-top:16px; }
        .family-line { border-bottom:1px solid #64748b; min-height:28px; }
        .family-contacts { margin-top:16px; display:flex; flex-wrap:wrap; gap:16px; padding:10px 14px; border-radius:10px; background:#f8fafc; border:1px solid #d3dae4; font-size:13px; }
        .family-sheet .family-footnote { font-size:12px; color:#4b5a6e; margin-top:12px; }
        .family-print-root { display:none; }
        @media print {
          @page { size:A4; margin:12mm; }
          html,body { min-width:0!important; min-height:0!important; background:white!important; color:black!important; }
          body > *:not(.family-print-root) { display:none!important; }
          body > .family-print-root { display:block!important; }
          .family-sheet { padding:0; border:0; border-radius:0; font-size:11pt; line-height:1.35; box-shadow:none!important; }
          .family-sheet h2 { font-size:20pt; }
          .family-sheet h3 { font-size:13pt; break-after:avoid; margin:12px 0 6px; }
          .family-sheet .family-footnote { font-size:8.5pt; margin-top:8px; }
          .family-sheet .family-risk,.family-sheet li,.family-plan,.family-contacts { break-inside:avoid; }
          .family-sheet li { margin:6px 0; }
          .family-print-root * { box-shadow:none!important; text-shadow:none!important; }
        }
      `}</style>
      <div className="no-print space-y-3">
        <button
          type="button"
          className="btn-pulso btn-pulso-primary min-h-12 w-full text-sm font-bold"
          onClick={() => window.print()}
        >
          <PulsoIcon name="idCard" className="h-4 w-4 text-yellow-400" />
          <span>Imprimir o guardar ficha como PDF</span>
        </button>
        <SheetContent {...props} />
      </div>
      {typeof document !== 'undefined' &&
        createPortal(
          <div className="family-print-root">
            <SheetContent {...props} />
          </div>,
          document.body,
        )}
    </>
  );
}
