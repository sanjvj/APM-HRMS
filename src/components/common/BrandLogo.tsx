import { cn } from "@/lib/utils";

interface Props {
  /** Size in px for the mark (square). Defaults to 36. */
  size?: number;
  /** Show the wordmark "Annapoorna Mithai" next to the mark. */
  withWordmark?: boolean;
  /** Show the short form "APM" instead of full name. */
  short?: boolean;
  /** Tagline under the wordmark. */
  tagline?: string;
  className?: string;
}

/**
 * APM brand mark — a stylized "A" inside a rounded-sm square using the brand
 * gradient. Built as inline SVG so it scales cleanly and inherits theme
 * tokens. No external image dependency.
 */
export function BrandLogo({ size = 36, withWordmark = true, short = false, tagline, className }: Props) {
  const label = short ? "APM" : "Annapoorna Mithai";
  return (
    <div className={cn("flex items-center gap-3", className)}>
      <svg
        width={size}
        height={size}
        viewBox="0 0 48 48"
        role="img"
        aria-label={`${label} logo`}
        className="shrink-0"
      >
        <defs>
          <linearGradient id="apm-grad" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="hsl(var(--primary))" />
            <stop offset="100%" stopColor="hsl(var(--primary-glow))" />
          </linearGradient>
        </defs>
        <rect x="0" y="0" width="48" height="48" rx="12" fill="url(#apm-grad)" />
        {/* Stylized A */}
        <path
          d="M14 35 L22.5 13 H25.5 L34 35 H30 L27.7 29 H20.3 L18 35 Z M21.6 25.6 H26.4 L24 19.2 Z"
          fill="hsl(var(--primary-foreground))"
        />
        {/* Sweet-shop dot accent */}
        <circle cx="36" cy="13" r="2.5" fill="hsl(var(--accent))" />
      </svg>
      {withWordmark && (
        <div className="flex flex-col leading-tight">
          <span className="text-base font-semibold tracking-tight text-foreground">{label}</span>
          {tagline && <span className="text-xs text-muted-foreground">{tagline}</span>}
        </div>
      )}
    </div>
  );
}
