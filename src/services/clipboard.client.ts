/**
 * Clipboard clearing runs in an offscreen document owned by the service worker.
 * The popup closes as soon as the user clicks the page to paste, so a timer in
 * the popup would never fire.
 */
export const CLIPBOARD_CLEAR_MESSAGE = 'SECUREKEY_CLIPBOARD_CLEAR'
export const CLIPBOARD_DELAYS = [15, 30, 60] as const

export function isClipboardDelay(value: unknown): value is (typeof CLIPBOARD_DELAYS)[number] {
  return value === 15 || value === 30 || value === 60
}

/**
 * Asks Chrome for clipboardWrite. Call it straight from the click or change
 * handler, before any other await, so Chrome sees the user gesture.
 */
export async function allowClipboardClearing(): Promise<boolean> {
  const permissions = globalThis.chrome?.permissions
  if (!permissions?.request) return true
  try {
    return await permissions.request({ permissions: ['clipboardWrite'] })
  } catch {
    return false
  }
}

let localTimer = 0

export function scheduleClipboardClear(seconds: number): void {
  if (!isClipboardDelay(seconds)) return
  const runtime = globalThis.chrome?.runtime
  if (runtime?.sendMessage && runtime.id) {
    void runtime.sendMessage({ type: CLIPBOARD_CLEAR_MESSAGE, seconds }).catch(() => undefined)
    return
  }
  // The Vite dev page has no service worker. Clear from this page instead.
  window.clearTimeout(localTimer)
  localTimer = window.setTimeout(() => {
    clearClipboard(document)
  }, seconds * 1000)
}

/** Replaces the clipboard text with an empty string. */
export function clearClipboard(doc: Document): boolean {
  const onCopy = (event: ClipboardEvent) => {
    event.clipboardData?.setData('text/plain', '')
    event.preventDefault()
  }
  doc.addEventListener('copy', onCopy)
  try {
    return doc.execCommand('copy')
  } catch {
    return false
  } finally {
    doc.removeEventListener('copy', onCopy)
  }
}
