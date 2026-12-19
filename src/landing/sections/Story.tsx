import { Container } from '@/landing/components/Container'
import { Reveal } from '@/landing/motion'
import faqMark from '@/landing/faq-mark.png'

const questions = [
  {
    q: 'How do I install SecureKey in Chrome?',
    a: 'Download the extension from this page and unzip it. Open chrome://extensions, turn on Developer mode, choose Load unpacked, and select the unzipped folder that contains manifest.json. Chrome does not install this extension from the website by itself.',
  },
  {
    q: 'What is SecureKey Authenticator?',
    a: 'SecureKey is a local-first Chrome extension. It creates time-based verification codes on this computer and keeps the accounts in an encrypted vault. It does not sync those accounts to a server.',
  },
  {
    q: 'How does two-factor authentication work?',
    a: 'After you add an account, SecureKey generates a TOTP code on this device. A code can use SHA-1, SHA-256, or SHA-512, with 6, 7, or 8 digits, and a 30 or 60 second period. A countdown shows how long the current code remains.',
  },
  {
    q: 'Does SecureKey store my accounts locally?',
    a: 'Yes. The encrypted vault stays on this computer. There is no cloud sync. The vault key and the saved secret are not sent to a server. Filling a code types the digits into that page after a click, and it does not submit the form.',
  },
  {
    q: 'How is my vault encrypted?',
    a: 'A master password derives an AES-256-GCM key with PBKDF2-HMAC-SHA256, a 16-byte salt, and 600,000 iterations. The password itself is not stored. Each save uses a new 12-byte initialization vector.',
  },
  {
    q: 'What happens if I forget my master password?',
    a: 'It cannot be recovered. SecureKey does not store the master password, so there is no reset.',
  },
  {
    q: 'Can I import Google Authenticator accounts?',
    a: 'Yes. Import Accounts reads a Google Authenticator export, including one that is split across several QR codes. You review every account before anything is saved. HOTP rows are skipped, and imported accounts use a 30 second period.',
  },
  {
    q: 'Will importing accounts delete them from my phone?',
    a: 'No. The import is a copy. Accounts already on the phone stay there.',
  },
  {
    q: 'Does SecureKey support Authy or Microsoft Authenticator?',
    a: 'No. Those apps are not imported. You can still add an account by hand, or scan a standard TOTP QR from a site.',
  },
  {
    q: 'Does SecureKey support HOTP?',
    a: 'No. HOTP accounts are not accepted. HOTP rows in a Google Authenticator export are skipped.',
  },
  {
    q: 'What happens when my vault is locked?',
    a: 'The accounts stay hidden until you unlock them with the master password. Locking removes the session key, and the encrypted vault stays on this computer. A new install locks after 1 minute without use. You can choose 1, 5, 15, or 30 minutes. Touch ID or Windows Hello can unlock this device. It is optional, and the master password still works.',
  },
]

export function Story() {
  return (
    <section id="faq" className="page-section border-t border-white/5" aria-labelledby="faq-title">
      <Container className="section-pad">
        <div className="faq-split">
          <Reveal>
            <h2 id="faq-title" className="section-title mt-0">
              Frequently Asked Questions
            </h2>
            <div className="mt-8">
              {questions.map((item) => (
                <details key={item.q} name="faq" className="faq-item">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-6 py-4 text-[0.98rem] font-medium text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accent [&::-webkit-details-marker]:hidden">
                    {item.q}
                    <span className="faq-plus" aria-hidden="true">
                      +
                    </span>
                  </summary>
                  <div className="faq-panel">
                    <div>
                      <p className="max-w-[40rem] pb-4 text-sm leading-relaxed text-[#9aa6b8]">{item.a}</p>
                    </div>
                  </div>
                  <span className="faq-rule" aria-hidden="true" />
                </details>
              ))}
            </div>
          </Reveal>
          <div className="faq-mark">
            <FaqMark />
          </div>
        </div>
      </Container>
    </section>
  )
}

function FaqMark() {
  return <img className="faq-orb" src={faqMark} alt="" width={1024} height={1024} />
}
