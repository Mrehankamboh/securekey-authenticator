import type { ReactNode } from 'react'
import { cn } from '@/utils/cn'

export function SectionHeading({
  eyebrow,
  title,
  lede,
  level = 'h2',
}: {
  eyebrow?: string
  title: ReactNode
  lede?: string
  level?: 'h1' | 'h2'
}) {
  const Title = level

  return (
    <div className="max-w-[40rem]">
      {eyebrow ? (
        <p className="mb-3 text-[13px] font-semibold tracking-[0.08em] text-mist uppercase">{eyebrow}</p>
      ) : null}
      <Title
        className={cn(
          'font-display font-semibold tracking-[-0.035em] text-paper',
          level === 'h1'
            ? 'text-[1.875rem] leading-[1.15] tablet:text-[2.45rem] layout:text-[3.2rem] layout:leading-[1.08]'
            : 'text-[1.65rem] leading-[1.18] layout:text-[2.35rem]',
        )}
      >
        {title}
      </Title>
      {lede ? <p className="mt-4 max-w-[42rem] text-base leading-relaxed text-muted">{lede}</p> : null}
    </div>
  )
}
