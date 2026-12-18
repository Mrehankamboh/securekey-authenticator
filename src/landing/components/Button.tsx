import { motion, useReducedMotion } from 'framer-motion'
import type { ReactNode } from 'react'
import { cn } from '@/utils/cn'

const variants = {
  solid: 'border border-transparent bg-accent text-paper hover:bg-accent-hover',
  ghost: 'border border-line bg-transparent text-paper hover:border-edge',
}

export function Button({
  variant = 'solid',
  href,
  external = false,
  tabIndex,
  compact = false,
  children,
  className,
}: {
  variant?: keyof typeof variants
  href?: string
  external?: boolean
  tabIndex?: number
  compact?: boolean
  children: ReactNode
  className?: string
}) {
  const reduce = useReducedMotion()
  const motionProps = reduce ? {} : { whileHover: { y: -2 }, whileTap: { scale: 0.98 } }
  const classes = cn(
    'inline-flex items-center justify-center rounded-control transition-[color,background-color,border-color] duration-[var(--time-fast)] ease-settle focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent',
    compact ? 'min-h-9 px-3.5 text-[13px] font-medium' : 'min-h-11 px-4 text-sm font-semibold',
    variants[variant],
    className,
  )

  if (href) {
    return (
      <motion.a
        href={href}
        className={classes}
        tabIndex={tabIndex}
        {...motionProps}
        {...(external ? { target: '_blank', rel: 'noreferrer' } : undefined)}
      >
        {children}
      </motion.a>
    )
  }

  return (
    <motion.button type="button" className={classes} {...motionProps}>
      {children}
    </motion.button>
  )
}
