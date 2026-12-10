export interface Incident {
  id: string; zone_id: string; threat_type: string; source: 'vigias-demo' | 'vigias-operacion'; simulation: boolean;
  message: string; area: { latitude: number; longitude: number; radius_m: number };
  published_at: string; expires_at: string;
}
export interface PositionFix { latitude: number; longitude: number; accuracy: number; timestamp: number }
const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
export function validIncident(value: unknown, now = Date.now()): value is Incident {
  if (!value || typeof value !== 'object') return false;
  const v = value as Incident;
  return typeof v.id === 'string' && v.id.length > 0 && v.id.length <= 100 && typeof v.zone_id === 'string' && v.zone_id.length > 0 && v.zone_id.length <= 100
    && typeof v.message === 'string' && v.message.length <= 500 && ['inundacion', 'deslizamiento', 'incendio'].includes(v.threat_type)
    && ['vigias-demo', 'vigias-operacion'].includes(v.source) && v.simulation === (v.source === 'vigias-demo')
    && !!v.area && [v.area.latitude, v.area.longitude, v.area.radius_m].every(finite) && Math.abs(v.area.latitude) <= 90 && Math.abs(v.area.longitude) <= 180
    && v.area.radius_m >= 25 && v.area.radius_m <= 10000 && Date.parse(v.published_at) <= now && Date.parse(v.expires_at) > now
    && Date.parse(v.expires_at) - Date.parse(v.published_at) <= 86400_000;
}
export function proximity(incident: Incident, point: PositionFix, now = Date.now()): 'inside' | 'outside' | 'uncertain' {
  if (!validIncident(incident, now) || ![point.latitude, point.longitude, point.accuracy, point.timestamp].every(finite) || Math.abs(point.latitude) > 90 || Math.abs(point.longitude) > 180 || point.accuracy < 0 || now - point.timestamp > 300_000 || point.timestamp > now + 5000) return 'uncertain';
  const rad = (n: number) => n * Math.PI / 180;
  const h = Math.sin(rad(point.latitude - incident.area.latitude) / 2) ** 2 + Math.cos(rad(point.latitude)) * Math.cos(rad(incident.area.latitude)) * Math.sin(rad(point.longitude - incident.area.longitude) / 2) ** 2;
  const distance = 6371000 * 2 * Math.asin(Math.sqrt(Math.min(1, h)));
  if (distance + point.accuracy <= incident.area.radius_m) return 'inside';
  return distance - point.accuracy > incident.area.radius_m ? 'outside' : 'uncertain';
}
