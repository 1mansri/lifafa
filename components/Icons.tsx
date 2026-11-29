// The brand mark. Every other icon comes from Lucide (lucide-react), one set throughout.

export function LifafaMark({ size = 22 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <rect x="3" y="5.5" width="18" height="13" rx="2.5" />
      <path d="M3.8 7 12 13l8.2-6" />
    </svg>
  );
}
