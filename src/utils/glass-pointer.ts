/**
 * Lets glass surfaces react to the pointer: a soft light follows it across
 * any element with the `sheen` class, and the wallpaper shifts a few pixels.
 * Styles are set through CSSOM, which the extension CSP allows.
 * Nothing runs when the user asks for reduced motion.
 */
export function installGlassPointer() {
  if (typeof window === 'undefined') return
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return
  const root = document.documentElement
  let frame = 0
  let last: PointerEvent | null = null
  window.addEventListener(
    'pointermove',
    (event) => {
      last = event
      if (frame) return
      frame = window.requestAnimationFrame(() => {
        frame = 0
        const current = last
        if (!current) return
        root.style.setProperty('--px', (current.clientX / window.innerWidth - 0.5).toFixed(3))
        root.style.setProperty('--py', (current.clientY / window.innerHeight - 0.5).toFixed(3))
        const target = current.target instanceof Element ? current.target.closest<HTMLElement>('.sheen') : null
        if (!target) return
        const box = target.getBoundingClientRect()
        target.style.setProperty('--mx', `${Math.round(current.clientX - box.left)}px`)
        target.style.setProperty('--my', `${Math.round(current.clientY - box.top)}px`)
      })
    },
    { passive: true },
  )
}
