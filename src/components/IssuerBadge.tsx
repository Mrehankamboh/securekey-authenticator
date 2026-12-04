/**
 * Logos are drawn locally. SecureKey never loads an icon from the network,
 * because a remote request would tell that server which sites the user has 2FA on.
 */
export function IssuerBadge({ issuer, domains, size = 'md' }: { issuer: string; domains?: string[]; size?: 'sm' | 'md' }) {
  const box = size === 'sm' ? 'size-8 rounded-[7.5px]' : 'size-10 rounded-[9px]'
  return (
    <span className={`issuer-badge grid ${box} shrink-0 place-items-center overflow-hidden`} aria-hidden="true">
      <IssuerMark issuer={issuer} domains={domains} />
    </span>
  )
}

const LETTER_COLORS = ['#2f6fe0', '#5856d6', '#a548d6', '#d93264', '#d4631a', '#13877f', '#2c9550', '#6d6d75']

function IssuerMark({ issuer, domains }: { issuer: string; domains?: string[] }) {
  const key = `${issuer} ${(domains ?? []).join(' ')}`.trim().toLowerCase()
  if (key.includes('github')) return <GitHubMark />
  if (key.includes('google')) return <GoogleMark />
  if (key.includes('microsoft') || key.includes('outlook') || key.includes('azure')) return <MicrosoftMark />
  if (key.includes('discord')) return <DiscordMark />
  if (key.includes('amazon') || /(^|[^a-z])aws([^a-z]|$)/.test(key)) return <AmazonMark />
  const name = issuer.trim()
  const letter = name.charAt(0).toUpperCase() || '?'
  return (
    <span className="grid size-full place-items-center text-[15px] font-semibold text-white" style={{ backgroundColor: letterColor(name) }}>
      {letter}
    </span>
  )
}

function letterColor(name: string): string {
  let hash = 0
  for (const char of name.toLowerCase()) hash = (hash * 31 + char.charCodeAt(0)) >>> 0
  return LETTER_COLORS[hash % LETTER_COLORS.length] ?? '#2f6fe0'
}

function GitHubMark() {
  return (
    <svg viewBox="0 0 40 40" className="size-full">
      <rect width="40" height="40" rx="9" fill="#161b22" />
      <path
        fill="#fff"
        d="M20 8.5c-6.4 0-11.6 5.2-11.6 11.6 0 5.1 3.3 9.5 7.9 11 .6.1.8-.2.8-.6v-2.1c-3.2.7-3.9-1.4-3.9-1.4-.5-1.3-1.3-1.7-1.3-1.7-1.1-.7.1-.7.1-.7 1.2.1 1.8 1.2 1.8 1.2 1 .1.8 1.7 2.6 1.2.1-.8.4-1.3.8-1.6-2.6-.3-5.3-1.3-5.3-5.7 0-1.3.4-2.3 1.2-3.1-.1-.3-.5-1.5.1-3.1 0 0 1-.3 3.2 1.2a11 11 0 0 1 5.8 0c2.2-1.5 3.2-1.2 3.2-1.2.6 1.6.2 2.8.1 3.1.8.8 1.2 1.8 1.2 3.1 0 4.4-2.7 5.4-5.3 5.7.4.4.8 1.1.8 2.2v3.2c0 .4.2.7.8.6 4.6-1.5 7.9-5.9 7.9-11C31.6 13.7 26.4 8.5 20 8.5Z"
      />
    </svg>
  )
}

function GoogleMark() {
  return (
    <svg viewBox="0 0 40 40" className="size-full">
      <rect width="40" height="40" rx="9" fill="#fff" />
      <path fill="#4285F4" d="M29.6 20.2c0-.7-.1-1.3-.2-1.9H20v3.6h5.4a4.6 4.6 0 0 1-2 3v2.5h3.2c1.9-1.7 3-4.3 3-7.2Z" />
      <path fill="#34A853" d="M20 30c2.7 0 5-.9 6.6-2.4l-3.2-2.5c-.9.6-2 1-3.4 1-2.6 0-4.8-1.8-5.6-4.1H11v2.6A10 10 0 0 0 20 30Z" />
      <path fill="#FBBC05" d="M14.4 22c-.2-.6-.3-1.3-.3-2s.1-1.4.3-2v-2.6H11a10 10 0 0 0 0 9.2L14.4 22Z" />
      <path fill="#EA4335" d="M20 13.9c1.5 0 2.8.5 3.8 1.5l2.8-2.8A10 10 0 0 0 11 15.4l3.4 2.6c.8-2.3 3-4.1 5.6-4.1Z" />
    </svg>
  )
}

function MicrosoftMark() {
  return (
    <svg viewBox="0 0 40 40" className="size-full">
      <rect width="40" height="40" rx="9" fill="#fff" />
      <rect x="9" y="9" width="10" height="10" fill="#F25022" />
      <rect x="21" y="9" width="10" height="10" fill="#7FBA00" />
      <rect x="9" y="21" width="10" height="10" fill="#00A4EF" />
      <rect x="21" y="21" width="10" height="10" fill="#FFB900" />
    </svg>
  )
}

function DiscordMark() {
  return (
    <svg viewBox="0 0 40 40" className="size-full">
      <rect width="40" height="40" rx="9" fill="#5865F2" />
      <path
        fill="#fff"
        d="M26.7 14.2a12 12 0 0 0-3-1l-.4.7a10.6 10.6 0 0 1 2.6.8 11 11 0 0 0-10.8 0 9 9 0 0 1 2.6-.8l-.3-.7a12 12 0 0 0-3 1C11.2 17.6 10.6 20.8 10.8 24a12.4 12.4 0 0 0 3.8 1.9l.8-1.1a8 8 0 0 1-1.3-.6l.3-.2c2.5 1.2 5.2 1.2 7.7 0l.3.2c-.4.3-.8.5-1.3.6l.8 1.1a12.4 12.4 0 0 0 3.8-1.9c.4-3.6-.6-6.8-2-9.8ZM17.2 22.6c-.8 0-1.4-.7-1.4-1.6s.6-1.6 1.4-1.6 1.5.7 1.4 1.6-.6 1.6-1.4 1.6Zm5.6 0c-.8 0-1.4-.7-1.4-1.6s.6-1.6 1.4-1.6 1.5.7 1.4 1.6-.6 1.6-1.4 1.6Z"
      />
    </svg>
  )
}

function AmazonMark() {
  return (
    <svg viewBox="0 0 40 40" className="size-full">
      <rect width="40" height="40" rx="9" fill="#232f3e" />
      <text x="20" y="22" textAnchor="middle" fill="#fff" fontSize="16" fontFamily="Arial, sans-serif" fontWeight="700">
        a
      </text>
      <path d="M11 26c5 3.2 13 3.2 18 0" fill="none" stroke="#ff9900" strokeWidth="1.6" strokeLinecap="round" />
      <path d="M28.2 24.2l1.4 2.2-2.6.2" fill="#ff9900" />
    </svg>
  )
}
