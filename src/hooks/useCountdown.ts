import { useSyncExternalStore } from 'react'
import { getUnixSeconds, subscribeTotpClock } from '@/hooks/totpClock'

export interface CountdownState {
  remaining: number
  progress: number
}

export function getCountdown(period: number, now = Date.now()): CountdownState {
  const safePeriod = period > 0 ? Math.floor(period) : 30
  const elapsed = Math.floor(now / 1000) % safePeriod
  const remaining = safePeriod - elapsed
  return { remaining, progress: remaining / safePeriod }
}

export function useCountdown(period: number): CountdownState {
  const seconds = useSyncExternalStore(subscribeTotpClock, getUnixSeconds, getUnixSeconds)
  return getCountdown(period, seconds * 1000)
}
