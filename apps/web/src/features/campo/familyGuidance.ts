import type { CampoInmueble } from './types';

export const THREAT_LABELS: Record<string, string> = {
  inundacion: 'Inundación', deslizamiento: 'Deslizamiento', incendio_forestal: 'Incendio de vegetación',
};
const guidance: Record<string, string[]> = {
  inundacion: ['No cruces arroyos, calles inundadas ni corrientes de agua.', 'Acuerda con tu familia cómo seguir las indicaciones de evacuación de las autoridades.'],
  deslizamiento: ['Reporta grietas nuevas, inclinación de postes o cambios en el terreno.', 'Aléjate de la zona inestable y sigue las indicaciones de las autoridades.'],
  incendio_forestal: ['Evita las quemas de residuos y vegetación.', 'Si observas humo o fuego, aléjate y avisa a los organismos de emergencia. No intentes combatirlo.'],
};
export function familyGuidance(item: Pick<CampoInmueble, 'tipo_amenaza' | 'nivel_riesgo'>) {
  return [
    ...(guidance[item.tipo_amenaza] ?? ['Sigue las recomendaciones preventivas y los canales oficiales de tu barrio.']),
    'Prepara documentos y medicamentos esenciales en tu mochila de emergencia.',
    'Acuerda apoyo para niños, personas mayores y personas con movilidad reducida.',
  ];
}
