import { useEffect } from 'react'
import { Footer } from '@/landing/components/Footer'
import { Nav } from '@/landing/components/Nav'
import { RefreshVeil } from '@/landing/components/RefreshVeil'
import { Features } from '@/landing/sections/Features'
import { Hero } from '@/landing/sections/Hero'
import { HowItWorks } from '@/landing/sections/HowItWorks'
import { Install } from '@/landing/sections/Install'
import { Security } from '@/landing/sections/Security'
import { Story } from '@/landing/sections/Story'
import { REPO } from '@/landing/links'

const NAV = [
  { label: 'Features', href: '#features' },
  { label: 'Security', href: '#security' },
  { label: 'How It Works', href: '#how-it-works' },
  { label: 'Install', href: '#install' },
  { label: 'FAQ', href: '#faq' },
]

export function LandingPage() {
  useEffect(() => {
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    function onClick(event: MouseEvent) {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
      const link = (event.target as Element | null)?.closest('a[href^="#"]')
      if (!(link instanceof HTMLAnchorElement)) return
      const id = link.getAttribute('href')
      if (!id || id.length < 2) return
      const target = document.querySelector(id)
      if (!(target instanceof HTMLElement)) return
      event.preventDefault()
      target.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' })
      history.pushState(null, '', id)
    }
    document.addEventListener('click', onClick)
    return () => document.removeEventListener('click', onClick)
  }, [])

  return (
    <>
      <RefreshVeil />
      <div id="top" className="min-h-screen bg-navy text-paper">
      <Nav items={NAV} />
      <main>
        <Hero items={NAV} />
        <Features />
        <Security />
        <HowItWorks />
        <Install />
        <Story />
      </main>
      <Footer repo={REPO} items={NAV} />
    </div>
    </>
  )
}
