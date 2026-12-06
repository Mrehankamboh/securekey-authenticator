// The toolbar can open the popup inside the current web page. The page owns that
// <iframe> element, so it can fade it, cover it, shrink it or move it. These helpers
// let the popup notice that and send the user to SecureKey's own window instead.

export const OWN_WINDOW_MESSAGE = 'POPUP_TO_WINDOW'

interface PolicyApi {
  allowsFeature?: (feature: string) => boolean
}

export function isFramed(): boolean {
  try {
    return window.parent !== window
  } catch {
    return true
  }
}

/** False only when the page that holds the frame has switched the feature off. */
export function frameAllows(feature: string): boolean {
  if (!isFramed()) return true
  const scope = document as Document & { permissionsPolicy?: PolicyApi; featurePolicy?: PolicyApi }
  const policy = scope.permissionsPolicy ?? scope.featurePolicy
  if (typeof policy?.allowsFeature !== 'function') return true
  try {
    return policy.allowsFeature(feature)
  } catch {
    return true
  }
}

/** Closes the in-page frame and opens SecureKey in a small window of its own. */
export async function openInOwnWindow(): Promise<boolean> {
  try {
    const reply: unknown = await chrome.runtime.sendMessage({ type: OWN_WINDOW_MESSAGE })
    return typeof reply === 'object' && reply !== null && 'ok' in reply && reply.ok === true
  } catch {
    return false
  }
}
