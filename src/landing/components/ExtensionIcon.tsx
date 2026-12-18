import { useId } from 'react'

export function ExtensionIcon({ className }: { className?: string }) {
  const id = useId().replace(/:/g, '')
  const bg = `${id}-bg`
  const orbit = `${id}-orbit`
  const shine = `${id}-shine`
  const glow = `${id}-glow`

  return (
    <svg viewBox="0 0 128 128" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={bg} x1="18" y1="8" x2="112" y2="122" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#7aa2ff" />
          <stop offset="46%" stopColor="#3b6dff" />
          <stop offset="100%" stopColor="#1d4ed8" />
        </linearGradient>
        <linearGradient id={orbit} x1="18" y1="96" x2="112" y2="40" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#e0f6ff" />
          <stop offset="28%" stopColor="#7dd3fc" />
          <stop offset="68%" stopColor="#38bdf8" />
          <stop offset="100%" stopColor="#2563eb" />
        </linearGradient>
        <linearGradient id={shine} x1="22" y1="90" x2="80" y2="55" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="40%" stopColor="#f0f9ff" />
          <stop offset="100%" stopColor="#7dd3fc" stopOpacity="0" />
        </linearGradient>
        <filter id={glow} x="-30%" y="-40%" width="160%" height="180%">
          <feGaussianBlur stdDeviation="0.45" result="blur" />
          <feMerge>
            <feMergeNode in="blur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>
      <rect width="128" height="128" rx="28" fill={`url(#${bg})`} />
      <rect x="1.5" y="1.5" width="125" height="125" rx="26.5" fill="none" stroke="rgba(255,255,255,0.28)" strokeWidth="1.5" />
      <g transform="rotate(-24 64 68)" fill="none" strokeLinecap="round">
        <path d="M14 68 A50 18 0 0 1 114 68" stroke="#7dd3fc" strokeWidth="4.2" />
      </g>
      <path
        d="M64 30c12 7 26 10 34 12v24c0 20-14 34-34 44-20-10-34-24-34-44V42c8-2 22-5 34-12z"
        fill="#f8fbff"
      />
      <circle cx="64" cy="60" r="7.4" fill="#1e4ed8" />
      <path d="M59.1 65.4h9.8l2.1 16.4h-14z" fill="#1e4ed8" />
      <g transform="rotate(-24 64 68)" fill="none" strokeLinecap="round" filter={`url(#${glow})`}>
        <path d="M14 68 A50 18 0 0 0 114 68" stroke={`url(#${orbit})`} strokeWidth="4.6" />
        <path d="M16 66.4 A48 16.2 0 0 0 110 66.4" stroke={`url(#${shine})`} strokeWidth="1.5" />
      </g>
    </svg>
  )
}
