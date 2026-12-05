/**
 * Lets glass surfaces react to the pointer: a soft light follows it across
 * any element with the `sheen` class. Only that element's own style changes,
 * so a pointer move never restyles the whole page or re-blurs the glass.
 * Styles are set through CSSOM, which the extension CSP allows.
 * Nothing runs when the user asks for reduced motion.
 */
export function installGlassPointer() {
  if (typeof window === 'undefined') return
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return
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
