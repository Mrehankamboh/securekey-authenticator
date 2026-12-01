import { useCountdown } from '@/hooks/useCountdown'
import { cn } from '@/utils/cn'

export function CountdownRing({ period }: { period: number }) {
  const { remaining, progress } = useCountdown(period)
  const radius = 8
  const circumference = 2 * Math.PI * radius
  const dash = circumference * progress
  const low = remaining <= 5

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 text-[11px] font-medium tabular-nums',
        low ? 'text-warn' : 'text-muted',
      )}
      aria-label={`${remaining} seconds remaining in this period`}
    >
      <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true">
        <circle cx="10" cy="10" r={radius} fill="none" stroke="currentColor" strokeOpacity="0.25" strokeWidth="2" />
        <circle
          cx="10"
          cy="10"
          r={radius}
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeDasharray={`${dash} ${circumference}`}
          transform="rotate(-90 10 10)"
        />
      </svg>
      {remaining}s
    </span>
  )
}
