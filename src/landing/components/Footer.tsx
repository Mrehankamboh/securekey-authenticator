import { Container } from '@/landing/components/Container'
import { ExtensionIcon } from '@/landing/components/ExtensionIcon'
import type { NavItem } from '@/landing/components/Nav'
import { EXTENSION_ZIP } from '@/landing/links'
import shieldArt from '@/landing/footer-shield.png'

export function Footer({ repo, items }: { repo: string; items: NavItem[] }) {
  return (
    <footer className="page-section relative border-t border-white/5 bg-[#070b14]">
      <Container className="footer-pad relative">
        <div className="footer-layout">
          <div className="footer-grid">
            <div className="footer-brand">
              <div className="footer-brand-row">
                <ExtensionIcon className="footer-mark" />
                <p className="footer-wordmark">SecureKey</p>
              </div>
              <p className="footer-copy">
                A local, encrypted authenticator for two-factor codes on this computer.
              </p>
            </div>
            <nav aria-label="Product">
              <p className="footer-label">Product</p>
              <div className="footer-links">
                {items.map((item) => (
                  <a key={item.href} href={item.href} className="footer-link">
                    {item.label}
                  </a>
                ))}
              </div>
            </nav>
            <div>
              <p className="footer-label">Project</p>
              <div className="footer-links">
                <a href={EXTENSION_ZIP} className="footer-link">
                  Download the extension
                </a>
                <a href={repo} className="footer-link" target="_blank" rel="noreferrer">
                  GitHub
                </a>
              </div>
            </div>
          </div>
          <img className="footer-art" src={shieldArt} alt="A glowing shield and padlock" width={1024} height={1024} />
        </div>
        <div className="footer-bar">
          <p>© 2026 SecureKey Authenticator. All rights reserved.</p>
          <p>Local only. No cloud sync.</p>
        </div>
      </Container>
    </footer>
  )
}
