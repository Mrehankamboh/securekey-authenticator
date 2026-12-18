import { Footer } from '@/landing/components/Footer'
import { Nav } from '@/landing/components/Nav'
import { Features } from '@/landing/sections/Features'
import { Hero } from '@/landing/sections/Hero'
import { HowItWorks } from '@/landing/sections/HowItWorks'
import { Security } from '@/landing/sections/Security'
import { Story } from '@/landing/sections/Story'
import { REPO } from '@/landing/links'

const NAV = [
  { label: 'Features', href: '#features' },
  { label: 'Security', href: '#security' },
  { label: 'How It Works', href: '#how-it-works' },
  { label: 'FAQ', href: '#faq' },
]

export function LandingPage() {
  return (
    <div id="top" className="min-h-screen bg-navy text-paper">
      <Nav items={NAV} action={{ label: 'View the project', href: REPO, external: true }} />
      <main>
        <Hero items={NAV} repo={REPO} />
        <Features />
        <Security />
        <HowItWorks />
        <Story />
      </main>
      <Footer repo={REPO} items={NAV} />
    </div>
  )
}
