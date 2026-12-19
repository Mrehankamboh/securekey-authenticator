import { Check, Download, QrCode, Shield } from 'lucide-react'
import { Container } from '@/landing/components/Container'
import { Reveal } from '@/landing/motion'

const steps = [
  {
    icon: Download,
    title: 'Install SecureKey',
    body: 'Download the extension, then load the unzipped folder in Chrome.',
  },
  {
    icon: Shield,
    title: 'Create Your Vault',
    body: 'Set up your master password.',
  },
  {
    icon: QrCode,
    title: 'Add Your Accounts',
    body: 'Scan a TOTP QR code or import from Google Authenticator.',
  },
  {
    icon: Check,
    title: 'Access Your Codes',
    body: 'Unlock the vault and use the current TOTP code.',
  },
]

export function HowItWorks() {
  return (
    <section id="how-it-works" className="page-section border-t border-white/5" aria-labelledby="how-title">
      <Container className="section-pad">
        <Reveal className="text-center">
          <p className="section-kicker">How It Works</p>
          <h2 id="how-title" className="section-title">
            Simple Setup. Smarter Authentication.
          </h2>
        </Reveal>
        <ol className="how-grid mt-12">
          {steps.map((step, index) => {
            const Icon = step.icon
            return (
              <li key={step.title}>
                <Reveal lift className="glow-card how-card h-full">
                  <span className="how-num">{index + 1}</span>
                  <span className="how-icon" aria-hidden="true">
                    <Icon className="size-8" strokeWidth={1.7} />
                  </span>
                  <h3 className="font-display text-[1.05rem] font-semibold tracking-[-0.02em] text-white">{step.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-[#9aa6b8]">{step.body}</p>
                </Reveal>
              </li>
            )
          })}
        </ol>
        <Reveal lift className="migrate-banner">
          <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-full bg-white text-sm font-bold text-[#1a73e8]" aria-hidden="true">
            G
          </span>
          <p className="text-sm leading-relaxed text-[#d5deea]">
            <strong className="font-semibold text-white">Google Authenticator Migration:</strong> Export your accounts
            from Google Authenticator and scan every QR code. Accounts on your phone are not deleted.
          </p>
        </Reveal>
      </Container>
    </section>
  )
}
