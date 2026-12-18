import { Container } from '@/landing/components/Container'
import { ExtensionIcon } from '@/landing/components/ExtensionIcon'
import type { NavItem } from '@/landing/components/Nav'
import shieldArt from '@/landing/footer-shield.png'

export function Footer({ repo, items }: { repo: string; items: NavItem[] }) {
  return (
    <footer className="page-section relative border-t border-white/5 bg-[#070b14]">
      <Container className="footer-pad relative">
        <div className="footer-layout">
          <div>
            <div className="footer-grid">
              <div className="max-w-md">
                <div className="flex items-center gap-4">
                  <ExtensionIcon className="footer-mark" />
                  <p className="font-display text-3xl font-semibold tracking-[-0.04em] text-white layout:text-4xl">SecureKey</p>
                </div>
                <p className="mt-5 max-w-sm text-base leading-relaxed text-[#b7c0ce]">
                  A local, encrypted authenticator for two-factor codes on this computer.
                </p>
              </div>
              <nav aria-label="Product">
                <p className="text-base font-semibold text-white">Product</p>
                <div className="mt-5 flex flex-col gap-3">
                  {items.map((item) => (
                    <a
                      key={item.href}
                      href={item.href}
                      className="w-fit text-base text-[#c5cedd] transition-colors duration-[var(--time-fast)] ease-settle hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                    >
                      {item.label}
                    </a>
                  ))}
                </div>
              </nav>
              <div>
                <p className="text-base font-semibold text-white">Project</p>
                <a
                  href={repo}
                  className="mt-5 inline-block text-base text-[#c5cedd] underline-offset-4 transition-colors duration-[var(--time-fast)] ease-settle hover:text-white hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                  target="_blank"
                  rel="noreferrer"
                >
                  GitHub
                </a>
              </div>
            </div>
            <p className="mt-16 text-base text-[#9aa6b8]">© 2026 SecureKey Authenticator. All rights reserved.</p>
          </div>
          <img className="footer-art" src={shieldArt} alt="A glowing shield and padlock" width={1024} height={1024} />
        </div>
      </Container>
    </footer>
  )
}
