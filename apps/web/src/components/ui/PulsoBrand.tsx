interface PulsoBrandProps {
  variant?: "symbol" | "full";
  className?: string;
}

export function PulsoBrand({
  variant = "symbol",
  className = "",
}: PulsoBrandProps) {
  if (variant === "full") {
    return (
      <span className={`inline-flex shrink-0 items-center ${className}`}>
        <img
          src="/brand/pulsobq-logo.png"
          alt="PulsoBQ"
          className="h-9 w-auto object-contain sm:h-10"
        />
      </span>
    );
  }

  return (
    <span className={`inline-flex shrink-0 items-center justify-center ${className}`}>
      <img
        src="/brand/pulsobq-symbol.png"
        alt="PulsoBQ"
        className="h-9 w-9 object-contain"
      />
    </span>
  );
}
