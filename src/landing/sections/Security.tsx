import { Check } from 'lucide-react'
import { Container } from '@/landing/components/Container'
import { ExtensionIcon } from '@/landing/components/ExtensionIcon'
import { Reveal } from '@/landing/motion'

const checks = [
  'Local-first account handling',
  'Master password protection',
  'AES-256-GCM encryption',
  'Automatic vault locking',
  'PBKDF2-HMAC-SHA256 key derivation',
  'Local QR processing',
]

export function Security() {
  return (
    <section id="security" className="page-section border-t border-white/5" aria-labelledby="security-title">
      <Container className="section-pad">
        <div className="security-match">
          <Reveal className="security-art">
            <ShieldArt />
          </Reveal>
          <Reveal>
            <p className="section-kicker">Security & Privacy</p>
            <h2 id="security-title" className="section-title">
              Your Authentication.
              <br />
              Your Control.
            </h2>
            <p className="mt-4 max-w-[34rem] text-[0.98rem] leading-relaxed text-[#b7c0ce]">
              Security should be built into the way your authenticator works, not added as an afterthought.
            </p>
            <ul className="security-checks">
              {checks.map((item) => (
                <li key={item}>
                  <span className="check-icon" aria-hidden="true">
                    <Check className="size-3" strokeWidth={3} />
                  </span>
                  {item}
                </li>
              ))}
            </ul>
            <p className="mt-5 max-w-[34rem] text-sm leading-relaxed text-[#8d96a8]">
              This is how the vault is built. It is not a claim that every risk is gone.
            </p>
          </Reveal>
        </div>
      </Container>
    </section>
  )
}

function ShieldArt() {
  return (
    <div className="security-icon" role="img" aria-label="SecureKey shield and padlock">
      <ExtensionIcon />
      <svg className="security-lock" viewBox="0 0 84 96" aria-hidden="true">
        <defs>
          <linearGradient id="lock-fill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#dbeafe" />
            <stop offset="100%" stopColor="#2563eb" />
          </linearGradient>
        </defs>
        <rect x="10" y="36" width="64" height="52" rx="12" fill="url(#lock-fill)" stroke="rgba(219,234,254,0.95)" strokeWidth="2" />
        <path d="M24 38V26a18 18 0 0 1 36 0v12" fill="none" stroke="#e0f2fe" strokeWidth="7" strokeLinecap="round" />
        <circle cx="42" cy="58" r="5" fill="#07111f" />
        <rect x="39.5" y="60" width="5" height="12" rx="2" fill="#07111f" />
      </svg>
    </div>
  )
}
