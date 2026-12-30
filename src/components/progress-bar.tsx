/** The 8 px bar of the designs (white 12 % track, primary to accent fill); `value`: 0 to 100. */
export function ProgressBar({ value, label }: { value: number; label: string }) {
  return (
    <span
      role="progressbar"
      aria-label={label}
      aria-valuenow={value}
      aria-valuemin={0}
      aria-valuemax={100}
      className="block h-2 overflow-hidden rounded-full bg-primary-foreground/12"
    >
      <span
        className="block h-full rounded-full bg-linear-to-r from-primary to-accent"
        style={{ width: `${value}%` }}
      />
    </span>
  );
}
