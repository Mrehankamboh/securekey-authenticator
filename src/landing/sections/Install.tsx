import { useMemo, useState } from 'react'
import { Container } from '@/landing/components/Container'
import { Button } from '@/landing/components/Button'
import { Reveal } from '@/landing/motion'
import { EXTENSION_ZIP, EXTENSIONS_PAGE } from '@/landing/links'

const steps = [
  {
    title: 'Download the extension',
    body: 'Download the zip. It contains the built extension, with manifest.json at the top of the archive.',
  },
  {
    title: 'Unzip the folder',
    body: 'Extract the zip. On Windows, right-click it and choose Extract All. Keep the unzipped folder. Chrome cannot load the zip itself.',
  },
  {
    title: 'Open Chrome extensions',
    body: 'In Chrome, open chrome://extensions. A website cannot open that page, so copy the address and paste it into Chrome.',
  },
  {
    title: 'Load unpacked',
    body: 'Turn on Developer mode, choose Load unpacked, and select the unzipped folder. That folder must contain manifest.json. Do not select the zip, and do not select a project folder.',
  },
  {
    title: 'Create your vault',
    body: 'Pin SecureKey, open it, and create your master password. A forgotten master password cannot be recovered.',
  },
]

export function Install() {
  const [copied, setCopied] = useState(false)
  const [downloaded, setDownloaded] = useState(false)
  const inChrome = useMemo(() => /Chrome\//.test(navigator.userAgent) && !/Edg\//.test(navigator.userAgent), [])

  async function copyAddress() {
    try {
      await navigator.clipboard.writeText(EXTENSIONS_PAGE)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2000)
    } catch {
      setCopied(false)
    }
  }

  return (
    <section id="install" className="page-section border-t border-white/5" aria-labelledby="install-title">
      <Container className="section-pad">
        <Reveal>
          <p className="section-kicker">Install</p>
          <h2 id="install-title" className="section-title">
            Load SecureKey in Chrome.
          </h2>
          <p className="mt-4 max-w-[40rem] text-[0.98rem] leading-relaxed text-[#9aa6b8]">
            Chrome loads this extension from a folder. Download the zip, unzip it, then use Load unpacked on the Chrome
            extensions page.
          </p>
          <p className="mt-3 text-sm text-[#c5cedd]">
            {inChrome ? 'This page is open in Chrome.' : 'Open this page in Chrome before the load step.'}
            {downloaded ? ' The zip download has started. Unzip it before Load unpacked.' : ''}
          </p>
          <div className="mt-6 flex flex-wrap items-center gap-3">
            <Button
              href={EXTENSION_ZIP}
              download="securekey-extension.zip"
              compact
              className="bg-[#3b82f6]"
              onClick={() => setDownloaded(true)}
            >
              Download the extension
            </Button>
            <button
              type="button"
              onClick={() => void copyAddress()}
              className="inline-flex min-h-9 items-center rounded-full border border-white/15 px-3.5 text-[13px] font-medium text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            >
              {copied ? 'Address copied' : 'Copy chrome://extensions'}
            </button>
          </div>
        </Reveal>
        <ol className="install-steps mt-10">
          {steps.map((step, index) => (
            <li key={step.title}>
              <Reveal className="glow-card install-step h-full">
                <span className="how-num">{index + 1}</span>
                <h3 className="font-display text-[1.05rem] font-semibold tracking-[-0.02em] text-white">{step.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-[#9aa6b8]">{step.body}</p>
              </Reveal>
            </li>
          ))}
        </ol>
        <Reveal className="mt-6">
          <p className="max-w-[42rem] text-sm leading-relaxed text-[#9aa6b8]">
            If SecureKey is already loaded, do not remove it. After a later download, replace the unzipped folder, then
            use the reload icon on the SecureKey card.
          </p>
        </Reveal>
      </Container>
    </section>
  )
}
