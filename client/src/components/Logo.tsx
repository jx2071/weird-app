const POINTS = [[20, 20], [50, 20], [80, 20], [20, 50], [50, 50], [20, 80], [50, 80], [80, 80]] as const;

/** The site's mark: eight board points in jade and one odd one out, a tipped vermilion seal. Also in public/logo.svg. */
export function Logo() {
  return (
    <svg className="logo" viewBox="0 0 100 100" aria-hidden="true">
      {POINTS.map(([x, y]) => <circle key={`${x}-${y}`} cx={x} cy={y} r="10" fill="var(--jade)" />)}
      <rect x="68" y="38" width="24" height="24" rx="4" fill="var(--seal)" transform="rotate(-10 80 50)" />
    </svg>
  );
}
