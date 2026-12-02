import { Shield } from 'lucide-react'
import { cn } from '@/utils/cn'

export function BrandMark({ size = 'md' }: { size?: 'sm' | 'md' }) {
  const compact = size === 'sm'
  return (
    <span className={cn('brand-mark', compact ? 'brand-mark-sm' : 'brand-mark-md')} aria-hidden="true">
      <Shield size={compact ? 15 : 18} strokeWidth={2.2} />
    </span>
  )
}
