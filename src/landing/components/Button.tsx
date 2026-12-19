import { motion, useReducedMotion } from 'framer-motion'
import type { ReactNode } from 'react'
import { cn } from '@/utils/cn'

const variants = {
  solid: 'btn-solid border border-transparent bg-accent text-paper',
  ghost: 'btn-ghost border border-line bg-transparent text-paper',
}

export function Button({
  variant = 'solid',
  href,
  external = false,
  download,
  tabIndex,
  compact = false,
  children,
  className,
  onClick,
}: {
  variant?: keyof typeof variants
  href?: string
  external?: boolean
  download?: string
  tabIndex?: number
  compact?: boolean
  children: ReactNode
  className?: string
  onClick?: () => void
}) {
  const reduce = useReducedMotion()
  const motionProps = reduce ? {} : { whileHover: { y: -2 }, whileTap: { scale: 0.98 } }
  const classes = cn(
    'btn relative isolate inline-flex items-center justify-center overflow-hidden rounded-control focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent',
    compact ? 'min-h-9 px-3.5 text-[13px] font-medium' : 'min-h-11 px-4 text-sm font-semibold',
    variants[variant],
    className,
  )
  const content = (
    <>
      <span className="btn-slide" aria-hidden="true" />
      <span className="btn-label">{children}</span>
    </>
  )

  if (href) {
    return (
      <motion.a
        href={href}
        className={classes}
        tabIndex={tabIndex}
        download={download}
        onClick={onClick}
        {...motionProps}
        {...(external ? { target: '_blank', rel: 'noreferrer' } : undefined)}
      >
        {content}
      </motion.a>
    )
  }

  return (
    <motion.button type="button" className={classes} onClick={onClick} {...motionProps}>
      {content}
    </motion.button>
  )
}
