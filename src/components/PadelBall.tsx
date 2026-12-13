export function PadelBall({
  active = false,
  className = "h-5 w-5",
}: {
  active?: boolean;
  className?: string;
}) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={className}>
      <circle
        cx="12"
        cy="12"
        r="10"
        className={active ? "fill-highlight stroke-current" : "fill-none stroke-current"}
        strokeWidth="1.7"
      />
      <path
        d="M5 4.8c6 3.5 6 10.9 0 14.4M19 4.8c-6 3.5-6 10.9 0 14.4"
        fill="none"
        className="stroke-current"
        strokeWidth="1.5"
      />
    </svg>
  );
}
