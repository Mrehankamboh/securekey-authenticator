const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]'])

export const INSECURE_PAGE = 'SecureKey fills codes only on secure (https) pages.'

/** Hostname of an http or https page, or null for any other address. */
export function pageHostname(url: string): string | null {
  try {
    const parsed = new URL(url)
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null
    return parsed.hostname.toLowerCase()
  } catch {
    return null
  }
}

/**
 * Hostname of a page that may receive a code: https, or plain http only on this computer.
 * On a plain http site anyone on the same network can fake the page and read the code.
 */
export function fillableHostname(url: string): string | null {
  try {
    const parsed = new URL(url)
    const host = parsed.hostname.toLowerCase()
    if (parsed.protocol === 'https:') return host
    if (parsed.protocol === 'http:' && LOCAL_HOSTS.has(host)) return host
    return null
  } catch {
    return null
  }
}
