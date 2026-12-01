import { useCountdown } from '@/hooks/useCountdown'
import { cn } from '@/utils/cn'

export function CountdownRing({ period }: { period: number }) {
  const { remaining, progress } = useCountdown(period)
  const radius = 9
  const circumference = 2 * Math.PI * radius
  const dash = circumference * progress
  const low = remaining <= 5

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
