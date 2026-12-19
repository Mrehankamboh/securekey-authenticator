import { Lock, QrCode, RefreshCw, Settings, Shield, Zap } from 'lucide-react'
import { Container } from '@/landing/components/Container'
import { Reveal } from '@/landing/motion'

const features = [
  {
    icon: Zap,
    title: 'Two-Factor Authentication',
    body: 'Generate TOTP codes on this device.',
  },
  {
    icon: Lock,
    title: 'Encrypted Local Vault',
    body: 'Your accounts stay on this device, encrypted.',
  },
  {
    icon: RefreshCw,
    title: 'Google Authenticator Migration',
    body: 'Import your accounts with ease.',
  },
  {
    icon: QrCode,
    title: 'QR Code Setup',
    body: 'Add an account from a TOTP QR code.',
  },
  {
    icon: Shield,
    title: 'Master Password Protection',
    body: 'Keep the vault locked until you unlock it.',
  },
  {
    icon: Settings,
    title: 'Account Management',
    body: 'Organize and manage your accounts.',
  },
]

export function Features() {
  return (
    <section id="features" className="page-section border-t border-white/5" aria-labelledby="features-title">
      <Container className="section-pad">
        <Reveal className="mx-auto max-w-[36rem] text-center">
          <p className="section-kicker">Powerful Features</p>
          <h2 id="features-title" className="section-title">
            Everything You Need for
            <br />
            Secure Authentication
          </h2>
        </Reveal>
        <Reveal className="feature-grid mt-10">
          {features.map((feature) => {
            const Icon = feature.icon
            return (
              <article key={feature.title} className="glow-card feature-card">
                <span className="feature-icon" aria-hidden="true">
                  <Icon className="size-7" strokeWidth={1.7} />
                </span>
                <div>
                  <h3 className="font-display text-[1.02rem] leading-snug font-semibold tracking-[-0.02em] text-white">
                    {feature.title}
                  </h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-[#9aa6b8]">{feature.body}</p>
                </div>
              </article>
            )
          })}
        </Reveal>
      </Container>
    </section>
  )
}
