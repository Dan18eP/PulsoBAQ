import { PulsoIcon, type PulsoIconName } from "./PulsoIcon";
import {
  BADGE_SIZE_CLASSES,
  BADGE_TONE_CLASSES,
  type BadgeSize,
  type BadgeTone,
  type BadgeVariant,
} from "./iconBadgeTokens.ts";

interface PulsoIconBadgeProps {
  icon: PulsoIconName;
  tone?: BadgeTone;
  variant?: BadgeVariant;
  size?: BadgeSize;
  className?: string;
  pulse?: boolean;
}

/**
 * "Icono con fondo" inspirado en la señalética de prevención del Manual de
 * Identidad Visual de la Alcaldía de Barranquilla (P.124): pictograma dentro
 * de un contenedor de color sólido o tonal.
 */
export function PulsoIconBadge({
  icon,
  tone = "navy",
  variant = "soft",
  size = "md",
  className = "",
  pulse = false,
}: PulsoIconBadgeProps) {
  const sizes = BADGE_SIZE_CLASSES[size];
  return (
    <span
      className={`icon-badge relative inline-flex shrink-0 items-center justify-center ${sizes.box} ${BADGE_TONE_CLASSES[tone][variant]} ${className}`}
      aria-hidden="true"
    >
      {pulse && (
        <span className="absolute inset-0 animate-ping rounded-[inherit] bg-current opacity-20" />
      )}
      <PulsoIcon name={icon} className={`relative ${sizes.icon}`} />
    </span>
  );
}
