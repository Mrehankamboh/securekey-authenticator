import { cn } from '@/utils/cn'

export function BrandMark({ size = 'md' }: { size?: 'sm' | 'md' | 'lg' }) {
  return (
    <span className={cn('brand-mark', size === 'lg' ? 'brand-mark-lg' : size === 'sm' ? 'brand-mark-sm' : 'brand-mark-md')} aria-hidden="true">
      <img src="/icons/icon128.png" alt="" />
    </span>
  )
}
