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

/** The open dialog (an add or edit sheet) the event is aimed at, if any. */
export function openDialogFor(target: EventTarget | null): HTMLDialogElement | null {
  if (typeof Element === 'undefined' || !(target instanceof Element)) return null
  const dialog = target.closest('dialog')
  return dialog instanceof HTMLDialogElement && dialog.open ? dialog : null
}

/** True when the event is aimed at a dialog this popup opened itself. */
export function eventInOpenDialog(target: EventTarget | null): boolean {
  return openDialogFor(target) !== null
}

export function installFrameGuard(): FrameGuard | null {
  if (!isFramed()) return null

  let visibleSince: number | null = null
  let notice: HTMLElement | null = null
  // The add and edit sheets are modal dialogs. Their backdrop covers the rest of
  // the document, so the document itself reads as covered while one is open.
  // Each open dialog is therefore watched on its own: input aimed at a sheet
  // counts only when that sheet is plainly visible. A page that fades or covers
  // the frame hides the sheet too, so its clicks still stop here.
  const dialogSince = new Map<Element, number | null>()

  const sizeOk = () => window.innerWidth >= MIN_SIDE && window.innerHeight >= MIN_SIDE
  const sinceFor = (event?: Event) => {
    const dialog = event ? openDialogFor(event.target) : null
    return dialog ? (dialogSince.get(dialog) ?? null) : visibleSince
  }
  const accepts = (kind: 'pointer' | 'key', now = performance.now(), event?: Event) => {
    if (!sizeOk()) return false
    const since = sinceFor(event)
    if (since === null) return false
    return kind === 'key' || now - since >= SETTLE_MS
  }

  const supported =
    typeof IntersectionObserver === 'function' &&
    typeof IntersectionObserverEntry === 'function' &&
    'isVisible' in IntersectionObserverEntry.prototype
  if (supported) {
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries as VisibilityEntry[]) {
          const shown = entry.isVisible === true && entry.isIntersecting && entry.intersectionRatio >= 0.98
          if (entry.target !== document.documentElement) {
            dialogSince.set(entry.target, shown ? (dialogSince.get(entry.target) ?? entry.time) : null)
            continue
          }
          if (!shown) {
            visibleSince = null
            continue
          }
          visibleSince ??= entry.time
          if (notice) notice.hidden = true
        }
      },
      { threshold: [0, 0.98, 1], trackVisibility: true, delay: 100 } as IntersectionObserverInit,
    )
    observer.observe(document.documentElement)
    // Sheets are added by React when they open; watch each one as it appears.
    const watchDialogs = () => {
      for (const dialog of document.querySelectorAll('dialog')) {
        if (dialogSince.has(dialog)) continue
        dialogSince.set(dialog, null)
        observer.observe(dialog)
      }
      for (const dialog of dialogSince.keys()) {
        if (dialog.isConnected) continue
        observer.unobserve(dialog)
        dialogSince.delete(dialog)
      }
    }
    new MutationObserver(watchDialogs).observe(document.documentElement, { childList: true, subtree: true })
    watchDialogs()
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
    }
    // Inside an open sheet the note must sit in the sheet, or the sheet hides it.
    const host = document.querySelector('dialog[open]') ?? document.body
    if (notice.parentElement !== host) host.append(notice)
    notice.hidden = false
  }

  const onNotice = (event: Event) => notice !== null && event.target instanceof Node && notice.contains(event.target)

  const stop = (event: Event, kind: 'pointer' | 'key') => {
    if (onNotice(event) || accepts(kind, event.timeStamp, event)) return
    event.preventDefault()
    event.stopImmediatePropagation()
    // A click in the first moment after opening is just ignored. A click while the
    // page hides or covers the popup gets the note, if any part of it can be seen.
    if ((event.type === 'pointerdown' || event.type === 'keydown') && (sinceFor(event) === null || !sizeOk())) showNotice()
  }

  for (const type of POINTER_EVENTS) window.addEventListener(type, (event) => stop(event, 'pointer'), { capture: true })
  for (const type of KEY_EVENTS) window.addEventListener(type, (event) => stop(event, 'key'), { capture: true })

  return { accepts }
}
