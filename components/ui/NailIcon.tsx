/** A small nail-polish bottle: green outline, a little pink inside. Scales with `size`; colours follow the theme. */
export function NailIcon({ size = 56 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" fill="none" aria-hidden="true">
      <rect x="25" y="8" width="14" height="15" rx="4" fill="var(--green)" />
      <rect x="29" y="21" width="6" height="7" fill="var(--green)" />
      <rect x="19" y="27" width="26" height="29" rx="8" stroke="var(--green)" strokeWidth="2.5" fill="var(--surface)" />
      <path d="M22 40h20v8a6 6 0 0 1-6 6H28a6 6 0 0 1-6-6v-8z" fill="var(--pink)" />
      <path d="M25 34v10" stroke="var(--line-strong)" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}
