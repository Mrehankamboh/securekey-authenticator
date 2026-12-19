import { motion, useReducedMotion } from 'framer-motion'
import type { ReactNode } from 'react'

const ease = [0.22, 1, 0.36, 1] as const

export function Reveal({
  children,
  className,
  delay = 0,
  lift = false,
}: {
  children: ReactNode
  className?: string
  delay?: number
  lift?: boolean
}) {
  const reduce = useReducedMotion()
  if (reduce) return <div className={className}>{children}</div>
  return (
    <motion.div
      className={className}
      initial={{ opacity: 0, y: 16 }}
      whileInView={{ opacity: 1, y: 0 }}
      whileHover={lift ? { y: -8 } : undefined}
      viewport={{ once: true, margin: '0px 0px -10% 0px', amount: 0.15 }}
      transition={{ duration: 0.55, ease, delay }}
    >
      {children}
    </motion.div>
  )
}

export function HeroGlow() {
  const reduce = useReducedMotion()
  if (reduce) return null
  return (
    <motion.div
      aria-hidden="true"
      className="pointer-events-none absolute top-10 right-[12%] z-0 h-64 w-64 rounded-full bg-white/25 blur-3xl"
      animate={{ y: [0, 16, 0], x: [0, -14, 0] }}
      transition={{ duration: 18, repeat: Infinity, ease: 'easeInOut' }}
    />
  )
}
