/**
 * Approved Cairn Option A (Stacked Stones) geometric vector mark.
 * Monochrome via currentColor; renders crisply on #000000 and #FFFFFF at 16px, 24px, and 48px.
 */
export function CairnLogo({ size = 24, className = "" }: { size?: number; className?: string }) {
  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="currentColor"
      aria-label="Cairn"
    >
      <rect x="4" y="22.5" width="24" height="6" rx="3" />
      <rect x="8.5" y="13.25" width="18" height="6" rx="3" />
      <rect x="12.5" y="4" width="11" height="6" rx="3" />
    </svg>
  );
}
