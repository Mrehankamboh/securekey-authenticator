import { cn } from '@/utils/cn'

export function ProductMockup({
  id,
  src,
  alt,
  caption,
  wide = false,
}: {
  id?: string
  src: string
  alt: string
  caption: string
  wide?: boolean
}) {
  return (
    <figure id={id} className={cn('mx-auto w-full scroll-mt-24', wide ? 'max-w-[720px]' : 'max-w-[400px]')}>
      <div className="overflow-hidden rounded-frame border border-white/10 bg-panel shadow-frame">
        <img src={src} alt={alt} width={wide ? 1040 : 500} height={wide ? 735 : 700} loading="lazy" decoding="async" className="h-auto w-full" />
      </div>
      <figcaption className="mt-3 text-center text-[13px] leading-relaxed text-muted">{caption}</figcaption>
    </figure>
  )
}
