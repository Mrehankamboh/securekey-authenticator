import { useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { Shield } from 'lucide-react'
import { Button } from '@/landing/components/Button'
import type { NavItem } from '@/landing/components/Nav'
import { HeroGlow, Reveal } from '@/landing/motion'
import lockArt from '@/landing/hero-lock.jpg'

const facts = ['AES-256-GCM', 'Local only', 'TOTP codes']

export function Hero({ items, repo }: { items: NavItem[]; repo: string }) {
  const [open, setOpen] = useState(false)

  return (
    <section id="hero" className="hero-stage relative flex min-h-dvh flex-col p-3 tablet:p-4 layout:h-dvh layout:max-h-dvh layout:p-5" aria-label="Introduction">
      <HeroGlow />
      <div className="hero-card mx-auto grid h-full min-h-0 w-full flex-1 overflow-hidden rounded-[28px] border layout:grid-cols-[minmax(0,1.05fr)_minmax(420px,0.95fr)]">
        <div className="hero-panel flex min-h-0 flex-col px-6 pt-5 pb-7 tablet:px-8 layout:px-12 layout:pt-6 layout:pb-8">
          <div className="-mx-6 w-[calc(100%+3rem)] px-6 tablet:-mx-8 tablet:w-[calc(100%+4rem)] tablet:px-8 layout:-mx-12 layout:w-[calc(100%+6rem)] layout:px-10">
            <div className="flex w-full items-center">
              <a href="#top" className="inline-flex items-center gap-3 font-display text-lg font-semibold tracking-[-0.03em] text-white">
                <img src="/icons/icon128.png" alt="" width={32} height={32} className="size-8" />
                SecureKey
              </a>
              <button
                type="button"
                className="ml-auto inline-flex min-h-11 items-center rounded-full border border-white/15 bg-white/5 px-4 text-sm font-medium text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent layout:hidden"
                aria-expanded={open}
                aria-controls="hero-nav"
                onClick={() => setOpen((value) => !value)}
              >
                {open ? 'Close' : 'Menu'}
              </button>
              <nav className="ml-auto hidden items-center gap-1 layout:flex" aria-label="Page">
                {items.map((item) => (
                  <a
                    key={item.href}
                    href={item.href}
                    className="rounded-full px-4 py-2.5 text-[15px] font-medium text-[#c5cedd] transition-[color,background-color] duration-[var(--time-fast)] ease-settle hover:bg-white/10 hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                  >
                    {item.label}
                  </a>
                ))}
              </nav>
            </div>
            <AnimatePresence initial={false}>
              {open ? (
                <motion.nav
                  id="hero-nav"
                  className="layout:hidden overflow-hidden"
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: 'auto', opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
                >
                  <div className="mt-3 flex flex-col rounded-2xl border border-white/10 bg-white/5 p-2">
                    {items.map((item) => (
                      <a
                        key={item.href}
                        href={item.href}
                        onClick={() => setOpen(false)}
                        className="inline-flex min-h-11 items-center rounded-xl px-3 text-sm font-medium text-[#c5cedd] hover:bg-white/8 hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                      >
                        {item.label}
                      </a>
                    ))}
                  </div>
                </motion.nav>
              ) : null}
            </AnimatePresence>
          </div>

          <Reveal className="my-auto max-w-[36rem] pt-10 layout:pt-8">
            <h1 className="hero-title font-display font-semibold tracking-[-0.045em] text-white">
              Your Digital Security.
              <br />
              One Secure Place.
            </h1>
            <p className="mt-4 max-w-[26rem] text-[14px] leading-[1.6] text-[#8d96a8]">
              SecureKey helps you manage your two-factor authentication codes with a private, encrypted authenticator
              built for simplicity and control.
            </p>
            <div className="mt-6">
              <Button href="#features" compact className="bg-[#3b82f6] hover:bg-[#5b9bff]">
                Explore Features
                <span aria-hidden="true" className="ml-1.5">
                  →
                </span>
              </Button>
            </div>
          </Reveal>

          <ul className="mt-auto flex flex-wrap gap-x-6 gap-y-3 pt-12">
            {facts.map((fact) => (
              <li key={fact} className="inline-flex items-center gap-2 text-[10px] font-medium tracking-[0.14em] text-[#9aa3b2] uppercase">
                <span className="inline-flex size-4 items-center justify-center rounded-full border border-white/30">
                  <Shield className="size-2.5 text-[#c5cedd]" aria-hidden="true" strokeWidth={2.25} />
                </span>
                {fact}
              </li>
            ))}
          </ul>
        </div>

        <div className="hero-visual relative min-h-[460px] layout:min-h-full">
          <img src={lockArt} alt="A blue padlock set in a glowing shield" width={1200} height={1400} fetchPriority="high" decoding="async" className="absolute inset-0 h-full w-full object-cover object-center" />
          <Button href={repo} external compact className="absolute top-5 right-5 z-20 bg-[#3b82f6] hover:bg-[#5b9bff] layout:top-6 layout:right-8">
            View the project
            <span aria-hidden="true" className="ml-1">
              →
            </span>
          </Button>
        </div>
      </div>
    </section>
  )
}
