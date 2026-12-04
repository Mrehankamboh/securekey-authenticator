import { Shield } from 'lucide-react'
import { cn } from '@/utils/cn'

export function BrandMark({ size = 'md' }: { size?: 'sm' | 'md' | 'lg' }) {
  const icon = size === 'lg' ? 32 : size === 'sm' ? 15 : 18
  return (
    <span className={cn('brand-mark', size === 'lg' ? 'brand-mark-lg' : size === 'sm' ? 'brand-mark-sm' : 'brand-mark-md')} aria-hidden="true">
      <Shield size={icon} strokeWidth={size === 'lg' ? 2 : 2.3} />
    </span>
  )
}
