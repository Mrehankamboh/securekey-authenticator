let cachedSecond = Math.floor(Date.now() / 1000)
let refreshGeneration = 0
let timer: ReturnType<typeof setTimeout> | undefined
const listeners = new Set<() => void>()
const refreshListeners = new Set<() => void>()

function publish() {
  const next = Math.floor(Date.now() / 1000)
  if (next === cachedSecond) return
  cachedSecond = next
  for (const listener of listeners) listener()
}

function arm() {
  if (typeof window === 'undefined') return
  const delay = 1000 - (Date.now() % 1000)
  timer = window.setTimeout(() => {
    publish()
    arm()
  }, delay)
}

export function subscribeTotpClock(listener: () => void) {
  listeners.add(listener)
  if (timer === undefined) arm()
  if (Math.floor(Date.now() / 1000) !== cachedSecond) queueMicrotask(publish)
  return () => {
    listeners.delete(listener)
    if (listeners.size === 0 && timer !== undefined && typeof window !== 'undefined') {
      window.clearTimeout(timer)
      timer = undefined
    }
  }
}

/** Stable until the clock notifies. Do not read Date.now here. */
export function getUnixSeconds() {
  return cachedSecond
}

export function subscribeTotpRefresh(listener: () => void) {
  refreshListeners.add(listener)
  return () => refreshListeners.delete(listener)
}

export function getTotpRefreshGeneration() {
  return refreshGeneration
}

/** Snap codes and countdowns to the current second and recompute them. */
export function refreshTotpClock() {
  cachedSecond = Math.floor(Date.now() / 1000)
  refreshGeneration += 1
  for (const listener of listeners) listener()
  for (const listener of refreshListeners) listener()
  if (typeof window === 'undefined') return
  if (timer !== undefined) {
    window.clearTimeout(timer)
    timer = undefined
  }
  if (listeners.size > 0) arm()
}
