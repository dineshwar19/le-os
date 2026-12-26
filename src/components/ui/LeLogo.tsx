/** The LE OS mark: an "LE" monogram drawn as strokes, so it renders the same without a font. */
export function LeLogo({ className = "h-7 w-7" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 32 32"
      className={className}
      role="img"
      aria-label="LE OS logo"
      xmlns="http://www.w3.org/2000/svg"
    >
      <rect width="32" height="32" rx="7" fill="var(--accent-primary)" />
      <g fill="none" stroke="#ffffff" strokeWidth="3.2" strokeLinecap="square">
        <path d="M10 8V24H19" />
        <path d="M23 8V24M23 8H28M23 16H27M23 24H28" />
      </g>
    </svg>
  );
}
