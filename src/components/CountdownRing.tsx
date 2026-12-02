import { useCountdown } from '@/hooks/useCountdown'
import { cn } from '@/utils/cn'

export function CountdownRing({ period, orb = false, small = false }: { period: number; orb?: boolean; small?: boolean }) {
  const { remaining, progress } = useCountdown(period)
  const radius = orb ? 15 : 9
  const size = orb ? 40 : 22
  const circumference = 2 * Math.PI * radius
  const dash = circumference * progress
  const low = remaining <= 5

  if (orb) {
    const box = small ? 28 : size
    const radius = small ? 10 : 15
    const center = box / 2
    const ring = 2 * Math.PI * radius
    const ringDash = ring * progress
    return (
      <span
        className={small ? 'relative grid size-7 shrink-0 place-items-center' : 'relative grid size-10 shrink-0 place-items-center'}
        aria-label={`${remaining} seconds remaining in this period`}
      >
        <svg width={box} height={box} viewBox={`0 0 ${box} ${box}`} className="absolute" aria-hidden="true">
          <circle cx={center} cy={center} r={radius} fill="none" stroke="currentColor" className="text-white/10" strokeWidth="2.5" />
          <circle
            cx={center}
            cy={center}
            r={radius}
            fill="none"
            stroke={low ? '#f59e0b' : '#34d399'}
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeDasharray={`${ringDash} ${ring}`}
            transform={`rotate(-90 ${center} ${center})`}
          />
        </svg>
        <span className={low ? 'text-[10px] font-bold tabular-nums text-warn' : 'text-[10px] font-bold tabular-nums text-[#34d399]'}>{remaining}</span>
      </span>
    )
  }

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border px-1.5 py-1 text-[11px] font-semibold tabular-nums',
        low ? 'border-warn/40 bg-warn/10 text-warn' : 'border-line bg-ink/50 text-muted',
      )}
      aria-label={`${remaining} seconds remaining in this period`}
    >
      <svg width="20" height="20" viewBox="0 0 22 22" aria-hidden="true">
        <circle cx="11" cy="11" r={radius} fill="none" stroke="currentColor" strokeOpacity="0.22" strokeWidth="2" />
        <circle
          cx="11"
          cy="11"
          r={radius}
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeDasharray={`${dash} ${circumference}`}
          transform="rotate(-90 11 11)"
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
    <div className="mt-1.5 h-1 w-full overflow-hidden rounded-full bg-white/10" aria-hidden="true">
      <div
        className={low ? 'h-full rounded-full bg-warn' : 'h-full rounded-full bg-[#34d399]'}
        style={{ width: `${Math.max(6, Math.round(progress * 100))}%` }}
      />
    </div>
  )
}
