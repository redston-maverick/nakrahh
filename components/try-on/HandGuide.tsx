/**
 * A plain line drawing of a hand, showing how to hold it.
 *
 * It does the job the instruction sentence cannot: fingers apart, nails facing
 * the camera. Drawn here rather than loaded so it follows the theme colours.
 */
export function HandGuide({ width = 132 }: { width?: number }) {
  const stroke = {
    fill: "none",
    stroke: "var(--line-strong)",
    strokeWidth: 2.4,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
  };

  return (
    <svg width={width} height={width * 1.2} viewBox="0 0 120 144" fill="none" aria-hidden="true">
      {/* palm */}
      <path d="M30 138V92c0-10 5-17 13-21" {...stroke} />
      <path d="M92 138V88" {...stroke} />
      <path d="M30 138h62" {...stroke} />

      {/* four fingers, splayed a little */}
      <path d="M40 92V50a8 8 0 0 1 16 0v40" {...stroke} />
      <path d="M58 90V38a8 8 0 0 1 16 0v52" {...stroke} />
      <path d="M76 90V46a8 8 0 0 1 16 0v42" {...stroke} />
      <path d="M94 92V62a7.5 7.5 0 0 1 15 0v34" {...stroke} />

      {/* thumb */}
      <path d="M30 104 18 88a8 8 0 0 1 13-9l11 14" {...stroke} />

      {/* the nails, which is the part that has to face the camera */}
      <rect x="42" y="44" width="12" height="15" rx="6" fill="var(--pink)" />
      <rect x="60" y="32" width="12" height="15" rx="6" fill="var(--pink)" />
      <rect x="78" y="40" width="12" height="15" rx="6" fill="var(--pink)" />
      <rect x="96" y="57" width="11" height="14" rx="5.5" fill="var(--pink)" />
      <rect x="18" y="78" width="12" height="14" rx="6" fill="var(--pink)" transform="rotate(-38 24 85)" />
    </svg>
  );
}
