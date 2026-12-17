import { isFramed, openInOwnWindow } from '@/utils/popup-frame'

// When the toolbar opens SecureKey inside a web page, that page owns the <iframe>.
// It can fade it, cover it with its own button, shrink it or push part of it off
// screen, then let the user's click land on the real, unlocked popup.
//
// Chrome can tell a frame whether it is really on screen (IntersectionObserver
// with trackVisibility): nothing painted over it, no opacity, no filters, no odd
// transforms on it or on anything that holds it. Clicks count only after the
// whole popup has been plainly visible for a moment; keys count while it is
// visible. Anything else is dropped before the app sees it.

const SETTLE_MS = 500
const MIN_SIDE = 320
const POINTER_EVENTS = [
  'pointerdown',
  'pointerup',
  'mousedown',
  'mouseup',
  'click',
  'dblclick',
  'auxclick',
  'contextmenu',
  'touchstart',
  'touchend',
  'dragstart',
  'drop',
] as const
const KEY_EVENTS = ['keydown', 'keypress', 'keyup', 'beforeinput', 'paste'] as const

type VisibilityEntry = IntersectionObserverEntry & { isVisible?: boolean }

export interface FrameGuard {
  /** True when input at this time would reach the app. */
  accepts(kind: 'pointer' | 'key', now?: number, event?: Event): boolean
}

/** True when the event is aimed at a dialog this popup opened itself. */
export function eventInOpenDialog(target: EventTarget | null): boolean {
  if (typeof Element === 'undefined' || !(target instanceof Element)) return false
  const dialog = target.closest('dialog')
  return dialog instanceof HTMLDialogElement && dialog.open
}

export function installFrameGuard(): FrameGuard | null {
  if (!isFramed()) return null

  let visibleSince: number | null = null
  let notice: HTMLElement | null = null

  const sizeOk = () => window.innerWidth >= MIN_SIDE && window.innerHeight >= MIN_SIDE
  const accepts = (kind: 'pointer' | 'key', now = performance.now(), event?: Event) => {
    if (!sizeOk()) return false
    // The edit and add sheets are modal dialogs. Their backdrop covers this
    // document, so the visibility watcher reports the same "covered" state it
    // uses when a website hides the frame. The click still landed on our own
    // dialog, which a covering page would not do, so Cancel, Save, and Close
    // have to go through.
    if (event && eventInOpenDialog(event.target)) return true
    if (visibleSince === null) return false
    return kind === 'key' || now - visibleSince >= SETTLE_MS
  }

  const supported =
    typeof IntersectionObserver === 'function' &&
    typeof IntersectionObserverEntry === 'function' &&
    'isVisible' in IntersectionObserverEntry.prototype
  if (supported) {
    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[entries.length - 1] as VisibilityEntry | undefined
        if (!entry) return
        const shown = entry.isVisible === true && entry.isIntersecting && entry.intersectionRatio >= 0.98
        if (!shown) {
          visibleSince = null
          return
        }
        visibleSince ??= entry.time
        if (notice) notice.hidden = true
      },
      { threshold: [0, 0.98, 1], trackVisibility: true, delay: 100 } as IntersectionObserverInit,
    )
    observer.observe(document.documentElement)
  }

  const showNotice = () => {
    if (!notice) {
      notice = document.createElement('div')
      notice.className = 'frame-guard'
      notice.setAttribute('role', 'alert')
      const text = document.createElement('p')
      text.textContent = 'This page is covering SecureKey, so clicks are paused.'
      const button = document.createElement('button')
      button.type = 'button'
      button.textContent = 'Open in its own window'
      button.addEventListener('click', () => {
        void openInOwnWindow()
      })
      notice.append(text, button)
      document.body.append(notice)
    }
    notice.hidden = false
  }

  const onNotice = (event: Event) => notice !== null && event.target instanceof Node && notice.contains(event.target)

  const stop = (event: Event, kind: 'pointer' | 'key') => {
    if (onNotice(event) || accepts(kind, event.timeStamp, event)) return
    event.preventDefault()
    event.stopImmediatePropagation()
    // A click in the first moment after opening is just ignored. A click while the
    // page hides or covers the popup gets the note, if any part of it can be seen.
    if ((event.type === 'pointerdown' || event.type === 'keydown') && (visibleSince === null || !sizeOk())) showNotice()
  }

  for (const type of POINTER_EVENTS) window.addEventListener(type, (event) => stop(event, 'pointer'), { capture: true })
  for (const type of KEY_EVENTS) window.addEventListener(type, (event) => stop(event, 'key'), { capture: true })

  return { accepts }
}
