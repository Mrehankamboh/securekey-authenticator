import { useCountdown } from '@/hooks/useCountdown'

/**
 * Seconds left in the current code period. The ring empties as time runs out
 * and turns orange for the last five seconds.
 */
export function CountdownRing({ period, orb = false, small = false }: { period: number; orb?: boolean; small?: boolean }) {
  const { remaining, progress } = useCountdown(period)
  const low = remaining <= 5

  if (orb) {
    const box = small ? 26 : 32
    const radius = small ? 10.5 : 13.5
    const center = box / 2
    const ring = 2 * Math.PI * radius
    return (
      <span
        className="relative grid shrink-0 place-items-center"
        style={{ width: box, height: box }}
        aria-label={`${remaining} seconds remaining in this period`}
        title={`${remaining} seconds left`}
      >
        <svg width={box} height={box} viewBox={`0 0 ${box} ${box}`} className="absolute" aria-hidden="true">
          <circle cx={center} cy={center} r={radius} fill="none" className="ring-track" strokeWidth="2.25" />
          <circle
            cx={center}
            cy={center}
            r={radius}
            fill="none"
            className={low ? 'ring-low' : 'ring-good'}
            strokeWidth="2.25"
            strokeLinecap="round"
            strokeDasharray={`${ring * progress} ${ring}`}
            transform={`rotate(-90 ${center} ${center})`}
            style={{ transition: 'stroke-dasharray 900ms linear' }}
          />
        </svg>
        <span className={low ? 'text-[10px] font-semibold tabular-nums text-warn' : 'text-[10px] font-semibold tabular-nums text-muted'}>
          {remaining}
        </span>
      </span>
    )
  }

  const radius = 7
  const circumference = 2 * Math.PI * radius
  return (
    <span
      className={low ? 'capsule capsule-warn tabular-nums' : 'capsule tabular-nums'}
      aria-label={`${remaining} seconds remaining in this period`}
    >
      <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
        <circle cx="8" cy="8" r={radius} fill="none" className="ring-track" strokeWidth="2" />
        <circle
          cx="8"
          cy="8"
          r={radius}
          fill="none"
          className={low ? 'ring-low' : 'ring-good'}
          strokeWidth="2"
          strokeLinecap="round"
          strokeDasharray={`${circumference * progress} ${circumference}`}
          transform="rotate(-90 8 8)"
        />
      </svg>
      {remaining}s
    </span>
  )
}

export function PeriodBar({ period }: { period: number }) {
  const { remaining, progress } = useCountdown(period)
  const low = remaining <= 5
  return (
    <div className="mt-2 h-[3px] w-full overflow-hidden rounded-full bg-[var(--ring-track)]" aria-hidden="true">
      <div
        className={low ? 'h-full rounded-full bg-warn' : 'h-full rounded-full bg-good'}
        style={{ width: `${Math.max(4, Math.round(progress * 100))}%`, transition: 'width 900ms linear' }}
      />
    </div>
  )
}
