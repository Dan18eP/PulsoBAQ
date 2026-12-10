export type BadgeTone = "navy" | "green" | "yellow" | "red" | "sky" | "amber";
export type BadgeVariant = "solid" | "soft";
export type BadgeSize = "sm" | "md" | "lg";

export const BADGE_TONE_CLASSES: Record<BadgeTone, Record<BadgeVariant, string>> = {
  navy: { solid: "bg-navy-600 text-yellow-400", soft: "bg-navy-50 text-navy-600 ring-navy-100" },
  green: { solid: "bg-green-500 text-white", soft: "bg-green-50 text-green-600 ring-green-100" },
  yellow: { solid: "bg-yellow-400 text-navy-600", soft: "bg-yellow-50 text-yellow-700 ring-yellow-100" },
  red: { solid: "bg-red-500 text-white", soft: "bg-red-50 text-red-600 ring-red-100" },
  sky: { solid: "bg-sky-500 text-white", soft: "bg-sky-50 text-sky-600 ring-sky-100" },
  amber: { solid: "bg-amber-500 text-white", soft: "bg-amber-50 text-amber-700 ring-amber-100" },
};

export const BADGE_SIZE_CLASSES: Record<BadgeSize, { box: string; icon: string }> = {
  sm: { box: "h-8 w-8 rounded-lg", icon: "h-4 w-4" },
  md: { box: "h-10 w-10 rounded-xl", icon: "h-5 w-5" },
  lg: { box: "h-12 w-12 rounded-2xl", icon: "h-6 w-6" },
};

export interface ThreatVisual {
  icon: "droplets" | "mountain" | "flame" | "alertTriangle";
  tone: BadgeTone;
  label: string;
}

export function threatVisual(tipo: string): ThreatVisual {
  switch (tipo) {
    case "inundacion":
      return { icon: "droplets", tone: "sky", label: "Inundación" };
    case "deslizamiento":
      return { icon: "mountain", tone: "amber", label: "Deslizamiento" };
    case "incendio_forestal":
      return { icon: "flame", tone: "red", label: "Incendio Vegetal" };
    default:
      return { icon: "alertTriangle", tone: "navy", label: tipo };
  }
}
