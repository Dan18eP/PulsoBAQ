import { createPortal } from 'react-dom';
import { familyGuidance, THREAT_LABELS } from '../features/campo/familyGuidance';
import type { CampoInmueble } from '../features/campo/types';

interface Props { inmueble: CampoInmueble; visitedAt?: string }
const LEVELS = {
  BAJO: { text: 'Verde · Riesgo bajo', color: '#166534' },
  MODERADO: { text: 'Amarillo · Riesgo moderado', color: '#854d0e' },
  ALTO: { text: 'Naranja · Riesgo alto', color: '#9a3412' },
  CRITICO: { text: 'Rojo · Riesgo crítico', color: '#991b1b' },
};

function SheetContent({ inmueble, visitedAt }: Props) {
  const level = LEVELS[inmueble.nivel_riesgo];
  return <article className="family-sheet" aria-label="Ficha familiar de prevención">
    <p className="family-eyebrow">Pulso Barranquilla Previene</p>
    <h2>Una familia preparada</h2>
    <p className="family-lead">Tu ficha de prevención · {inmueble.barrio}</p>
    <p>{visitedAt ? `Visita registrada: ${new Intl.DateTimeFormat('es-CO', { dateStyle: 'long', timeZone: 'America/Bogota' }).format(new Date(visitedAt))}` : 'Visita pendiente. Información previa al registro.'}</p>
    <div className="family-risk" style={{ borderColor: level.color }}>
      <strong style={{ color: level.color }}>{level.text}</strong>
      <p>{THREAT_LABELS[inmueble.tipo_amenaza] ?? 'Amenaza territorial'} · Puntaje {inmueble.puntaje_riesgo}/100</p>
      <p>Medida preventiva propuesta: <strong>{inmueble.medida_recomendada}</strong></p>
    </div>
    <h3>Qué podemos hacer en familia</h3>
    <ol>{familyGuidance(inmueble).map(step => <li key={step}>{step}</li>)}</ol>
    <div className="family-plan">
      <h3>Completemos nuestro plan</h3>
      <p>Punto de encuentro acordado con las autoridades del barrio:</p>
      <div className="family-line" />
      <p>Persona de apoyo y forma de contacto:</p>
      <div className="family-line" />
    </div>
    <p className="family-footnote">El puntaje describe el riesgo estimado con los datos disponibles; no es una alerta en tiempo real ni una orden de evacuación. Sigue siempre las indicaciones de las autoridades.</p>
    <p className="family-footnote">Conserva esta ficha para tu familia. No incluye nombres, teléfonos, datos de hogares ni identificadores de viviendas.</p>
  </article>;
}

/** Una única copia en papel: portal directo al body que excluye toda la interfaz. */
export function FamilyPrintableSheet(props: Props) {
  return <>
    <style>{`
      .family-sheet { background:#fff; color:#172033; border-radius:18px; padding:28px; font:18px/1.6 system-ui,sans-serif; overflow-wrap:anywhere; }
      .family-sheet h2 { font-size:30px; line-height:1.2; font-weight:800; margin:6px 0 12px; }
      .family-sheet h3 { font-size:21px; font-weight:750; margin:22px 0 10px; }
      .family-sheet p { margin:8px 0; }
      .family-sheet .family-eyebrow { color:#166534; font-size:13px; font-weight:800; letter-spacing:.08em; text-transform:uppercase; }
      .family-lead { font-size:21px; }
      .family-risk { margin:24px 0; padding:16px; border:2px solid; border-left-width:7px; border-radius:10px; }
      .family-risk strong { font-weight:800; }
      .family-sheet ol { padding-left:26px; list-style:decimal; }
      .family-sheet li { padding-left:6px; margin:12px 0; }
      .family-plan { margin-top:22px; }
      .family-line { border-bottom:1px solid #64748b; min-height:32px; }
      .family-sheet .family-footnote { font-size:13px; margin-top:20px; }
      .family-print-root { display:none; }
      @media print {
        @page { size:A4; margin:14mm; }
        html,body { min-width:0!important; min-height:0!important; background:white!important; color:black!important; }
        body > *:not(.family-print-root) { display:none!important; }
        body > .family-print-root { display:block!important; }
        .family-sheet { padding:0; border:0; border-radius:0; font-size:12pt; line-height:1.4; }
        .family-sheet h2 { font-size:24pt; }
        .family-sheet h3 { font-size:15pt; break-after:avoid; }
        .family-sheet .family-footnote { font-size:9pt; }
        .family-sheet .family-risk,.family-sheet li,.family-plan { break-inside:avoid; }
        .family-sheet li { margin:10px 0; }
        .family-print-root * { box-shadow:none!important; text-shadow:none!important; }
      }
    `}</style>
    <div className="no-print space-y-3">
      <button type="button" className="min-h-12 w-full rounded-xl bg-white px-5 py-3 font-bold text-slate-950 hover:bg-slate-200" onClick={() => window.print()}>Imprimir o guardar ficha como PDF</button>
      <SheetContent {...props} />
    </div>
    {typeof document !== 'undefined' && createPortal(<div className="family-print-root"><SheetContent {...props} /></div>, document.body)}
  </>;
}
