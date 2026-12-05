// Small motion helpers. Everything animates transform and opacity only, so the
// compositor does the work, and nothing moves when the user asks for less motion.

const EASE_SPRING = 'cubic-bezier(0.3, 1.3, 0.5, 1)'

export function reducedMotion(): boolean {
  return typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true
}

/** The macOS "wrong password" shake. */
export function shake(element: Element | null) {
  if (!element || reducedMotion() || typeof element.animate !== 'function') return
  element.animate(
    [
      { transform: 'translateX(0)' },
      { transform: 'translateX(-9px)' },
      { transform: 'translateX(7px)' },
      { transform: 'translateX(-5px)' },
      { transform: 'translateX(3px)' },
      { transform: 'translateX(0)' },
    ],
    { duration: 380, easing: 'ease-out' },
  )
}

/** Moves an element from where it was to where it is now (FLIP). */
export function slideFrom(element: Element, dx: number, dy: number) {
  if (reducedMotion() || typeof element.animate !== 'function') return
  element.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'none' }], {
    duration: 320,
    easing: EASE_SPRING,
  })
}

const CLOSE_MS = 150

/** Plays the sheet's exit, then closes the dialog. Escape, Cancel and the backdrop all go through here. */
export function closeDialogWithMotion(dialog: HTMLDialogElement | null) {
  if (!dialog?.open || dialog.dataset.closing !== undefined) return
  if (reducedMotion()) {
    dialog.close()
    return
  }
  dialog.dataset.closing = ''
  window.setTimeout(() => {
    delete dialog.dataset.closing
    if (dialog.open) dialog.close()
  }, CLOSE_MS)
}
