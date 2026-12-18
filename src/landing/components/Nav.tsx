import { useEffect, useState } from 'react'
import { motion, useReducedMotion } from 'framer-motion'
import { cn } from '@/utils/cn'
import { Button } from '@/landing/components/Button'

export type NavItem = { label: string; href: string; external?: boolean }

const NAV_QUERY = '(min-width: 60rem)'

export function Nav({ items, action }: { items: NavItem[]; action: NavItem }) {
  const [open, setOpen] = useState(false)
  const [wide, setWide] = useState(false)
  const [stuck, setStuck] = useState(false)
  const reduce = useReducedMotion()
  const shown = open || wide

  useEffect(() => {
    const query = window.matchMedia(NAV_QUERY)
    const sync = () => setWide(query.matches)
    sync()
    query.addEventListener('change', sync)
    return () => query.removeEventListener('change', sync)
  }, [])

  useEffect(() => {
    if (wide) setOpen(false)
  }, [wide])

  useEffect(() => {
    const hero = document.getElementById('hero')
    if (!hero) return
    const observer = new IntersectionObserver(([entry]) => setStuck(!entry.isIntersecting), {
      rootMargin: '-64px 0px 0px 0px',
      threshold: 0,
    })
    observer.observe(hero)
    return () => observer.disconnect()
  }, [])

  function close() {
    setOpen(false)
  }

  return (
    <motion.header
      className="fixed inset-x-0 top-0 z-30 border-b border-line bg-navy/92 backdrop-blur-md"
      initial={false}
      animate={stuck ? { y: 0, opacity: 1 } : { y: reduce ? 0 : -12, opacity: 0 }}
      transition={{ duration: reduce ? 0 : 0.28, ease: [0.22, 1, 0.36, 1] }}
      style={{ pointerEvents: stuck ? 'auto' : 'none' }}
      aria-hidden={stuck ? undefined : true}
      inert={stuck ? undefined : true}
    >
      <div className="px-gutter">
        <div className="mx-auto w-full max-w-page nav:flex nav:h-16 nav:items-center">
        <div className="flex h-16 items-center justify-between nav:contents">
          <a
            href="#top"
            onClick={close}
            className="inline-flex items-center gap-2.5 font-display text-[15px] font-semibold tracking-[-0.03em] text-paper"
          >
            <img src="/icons/icon128.png" alt="" width={32} height={32} className="size-8" />
            SecureKey
          </a>
          <button
            type="button"
            className="inline-flex min-h-11 items-center rounded-control border border-line px-4 text-sm font-semibold text-paper transition-colors duration-[var(--time-fast)] ease-settle hover:border-edge focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent nav:hidden"
            aria-expanded={open}
            aria-controls="site-nav"
            onClick={() => setOpen((value) => !value)}
          >
            {open ? 'Close' : 'Menu'}
          </button>
        </div>
        <div
          className={cn(
            'grid transition-[grid-template-rows,opacity] duration-[var(--time-base)] ease-settle nav:ml-auto nav:grid-rows-[1fr] nav:opacity-100',
            open ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0',
          )}
        >
          <nav
            id="site-nav"
            aria-hidden={shown ? undefined : true}
            className="overflow-hidden nav:overflow-visible"
            onClick={close}
          >
            <div className="mb-3 flex flex-col gap-1 rounded-frame border border-line bg-panel p-2 nav:mb-0 nav:flex-row nav:items-center nav:gap-8 nav:border-0 nav:bg-transparent nav:p-0">
              {items.map((item) => (
                <a
                  key={item.href}
                  href={item.href}
                  tabIndex={shown ? undefined : -1}
                  className="inline-flex min-h-11 items-center rounded-full px-3 text-sm font-medium text-muted transition-[color,background-color] duration-[var(--time-fast)] ease-settle hover:bg-white/8 hover:text-paper focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent nav:min-h-9"
                >
                  {item.label}
                </a>
              ))}
              <Button
                href={action.href}
                external={action.external}
                tabIndex={shown ? undefined : -1}
                className="w-full nav:w-auto"
              >
                {action.label}
              </Button>
            </div>
          </nav>
        </div>
      </div>
      </div>
    </motion.header>
  )
}
