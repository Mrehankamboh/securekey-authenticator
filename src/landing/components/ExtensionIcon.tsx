import { useId } from 'react'

export function ExtensionIcon({ className }: { className?: string }) {
  const id = useId().replace(/:/g, '')
  const bg = `${id}-bg`
  const orbit = `${id}-orbit`

  return (
    <svg viewBox="0 0 128 128" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={bg} x1="18" y1="8" x2="112" y2="122" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#7aa2ff" />
          <stop offset="46%" stopColor="#3b6dff" />
          <stop offset="100%" stopColor="#1d4ed8" />
        </linearGradient>
        <linearGradient id={orbit} x1="20" y1="78" x2="112" y2="48" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#7dd3fc" />
          <stop offset="55%" stopColor="#38bdf8" />
          <stop offset="100%" stopColor="#2563eb" />
        </linearGradient>
      </defs>
      <rect width="128" height="128" rx="28" fill={`url(#${bg})`} />
      <rect x="1.5" y="1.5" width="125" height="125" rx="26.5" fill="none" stroke="rgba(255,255,255,0.28)" strokeWidth="1.5" />
      <path
        d="M64 30c12 7 26 10 34 12v24c0 20-14 34-34 44-20-10-34-24-34-44V42c8-2 22-5 34-12z"
        fill="#f8fbff"
      />
      <circle cx="64" cy="60" r="7.4" fill="#1e4ed8" />
      <path d="M59.1 65.4h9.8l2.1 16.4h-14z" fill="#1e4ed8" />
      <ellipse
        cx="68"
        cy="82"
        rx="50"
        ry="15"
        fill="none"
        stroke={`url(#${orbit})`}
        strokeWidth="5.5"
        strokeLinecap="round"
        transform="rotate(-32 68 82)"
      />
    </svg>
  )
}
