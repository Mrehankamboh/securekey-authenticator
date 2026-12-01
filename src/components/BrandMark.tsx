import { KeyRound } from 'lucide-react'
import { cn } from '@/utils/cn'

export function BrandMark({ size = 'md' }: { size?: 'sm' | 'md' }) {
  const compact = size === 'sm'
  return (
    <span
      className={cn(
        'grid shrink-0 place-items-center rounded-xl bg-accent/15 text-accent',
        compact ? 'size-8' : 'size-9',
      )}
    >
      <KeyRound size={compact ? 16 : 18} strokeWidth={1.75} />
    </span>
  )
}
