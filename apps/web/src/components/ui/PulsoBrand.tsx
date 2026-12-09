interface PulsoBrandProps {
  variant?: "symbol" | "full";
  livePulse?: boolean;
  className?: string;
}

export function PulsoBrand({
  variant = "symbol",
  livePulse = true,
  className = "",
}: PulsoBrandProps) {
  if (variant === "full") {
    return (
      <div className={`inline-flex items-center gap-2 ${className}`}>
        <img
          src="/brand/pulsobq-logo.png"
          alt="PulsoBQ"
          className="h-9 w-auto object-contain sm:h-10"
        />
      </div>
    );
  }

  return (
    <span className={`relative inline-flex shrink-0 items-center justify-center ${className}`}>
      <img
        src="/brand/pulsobq-symbol.png"
        alt="PulsoBQ"
        className="h-9 w-9 object-contain"
      />
      {livePulse && (
        <span
          className="absolute -right-0.5 -top-0.5 flex h-2.5 w-2.5"
          title="Monitoreo territorial activo"
        >
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-green-400 opacity-75" />
          <span className="relative inline-flex h-2.5 w-2.5 rounded-full border border-white bg-green-500" />
        </span>
      )}
    </span>
  );
}
