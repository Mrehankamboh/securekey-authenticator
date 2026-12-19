import { useEffect, useState } from 'react'

export function RefreshVeil() {
  const [phase, setPhase] = useState<'show' | 'leave' | 'gone'>(() =>
    window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'gone' : 'show',
  )

  useEffect(() => {
    const root = document.documentElement
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (reduce) {
      root.classList.add('page-ready')
      setPhase('gone')
      return () => root.classList.remove('page-ready')
    }

    const leave = window.setTimeout(() => {
      setPhase('leave')
      root.classList.add('page-ready')
    }, 700)
    const gone = window.setTimeout(() => setPhase('gone'), 1220)

    return () => {
      window.clearTimeout(leave)
      window.clearTimeout(gone)
      root.classList.remove('page-ready')
    }
  }, [])

  if (phase === 'gone') return null

  return (
    <div className={phase === 'leave' ? 'refresh-veil refresh-veil-leave' : 'refresh-veil'} aria-hidden="true">
      <p className="refresh-veil-mark">SECUREKEY</p>
      <span className="refresh-veil-rule" />
    </div>
  )
}
