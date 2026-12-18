import type { ReactNode } from 'react'
import { cn } from '@/utils/cn'
import { Reveal } from '@/landing/motion'

export function FeatureLayout({
  children,
  media,
  className,
  reverse = false,
  wide = false,
}: {
  children: ReactNode
  media?: ReactNode
  className?: string
  reverse?: boolean
  wide?: boolean
}) {
  return (
    <Reveal
      className={cn(
        'grid items-center gap-10 tablet:gap-12 layout:gap-14',
        wide
          ? reverse
            ? 'layout:grid-cols-[minmax(0,1.22fr)_minmax(0,0.78fr)]'
            : 'layout:grid-cols-[minmax(0,0.78fr)_minmax(0,1.22fr)]'
          : 'layout:grid-cols-[minmax(0,1fr)_minmax(300px,0.92fr)]',
        reverse && 'layout:[&>*:first-child]:order-2',
        className,
      )}
    >
      <div>{children}</div>
      {media ? <div>{media}</div> : null}
    </Reveal>
  )
}
