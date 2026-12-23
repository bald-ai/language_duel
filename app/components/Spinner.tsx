/** Spinning arc for loading states. `className` sets the size and spacing. */
export function Spinner({ color, className }: { color: string; className: string }) {
  return (
    <div
      className={`animate-spin rounded-full border-b-2 ${className}`}
      style={{ borderColor: color }}
    />
  );
}
